#!/usr/bin/env node
/**
 * Rokar POS tutorial uploader — YouTube Data API v3, zero npm dependencies.
 *
 * What it does:
 *   1. Reads metadata.json (titles, descriptions, tags, playlists, visibility).
 *   2. Opens Google's OAuth consent screen once (desktop client, loopback flow).
 *   3. Uploads every pending video (unlisted by default), sets the 1920x1080
 *      thumbnail and adds the video to its language playlist.
 *   4. Writes each returned YouTube id into ids.json immediately, so an
 *      interrupted run simply resumes where it stopped.
 *
 * Usage: node scripts/youtube-upload.mjs [options]     (see --help)
 *
 * Credentials (client_secret.json, token.json) stay in the kit folder
 * (default E:/temp/tutorial/youtube) — outside the repo, never committed.
 * The user signs in to Google in their own browser; this script never sees
 * a password or a 2FA code.
 */
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { resolve, join } from 'node:path';

const SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube',
];
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://www.googleapis.com/youtube/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/youtube/v3';
const KIT_DEFAULT = 'E:/temp/tutorial/youtube';

const VISIBILITIES = new Set(['public', 'private', 'unlisted']);
const ID_RE = /^[A-Za-z0-9_-]{11}$/;
const URL_RE = /(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/;
const QUOTA_REASONS = new Set([
  'quotaExceeded',
  'dailyLimitExceeded',
  'uploadLimitExceeded',
  'rateLimitExceeded',
  'userRequestsExceeded',
]);

const args = parseArgs(process.argv.slice(2));

const auth = {
  clientPath: '',
  tokenPath: '',
  token: null,
  client: null,
};

process.on('SIGINT', () => {
  console.log('\nRuk gaya. Jo videos upload ho chuke hain unki ids ids.json mein save hain —');
  console.log('wahi command dobara chalane par sirf baqi videos upload hongi.');
  process.exit(130);
});

main().catch((err) => {
  console.error(`\nERROR: ${err.message}`);
  if (process.env.DEBUG && err.stack) console.error(err.stack);
  process.exitCode = 1;
});

// ── CLI ─────────────────────────────────────────────────────────────────────

function parseArgs(argv) {
  const valueOptions = new Set([
    'dir',
    'metadata',
    'ids',
    'client',
    'token',
    'only',
    'kind',
    'lang',
    'limit',
    'privacy',
    'playlist-privacy',
    'category',
  ]);
  const flagOptions = new Set([
    'help',
    'dry-run',
    'check',
    'force',
    'skip-thumbnails',
    'skip-playlists',
  ]);
  const parsed = {};

  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    if (!raw.startsWith('--')) {
      throw new Error(`Samajh nahi aaya argument: ${raw}`);
    }
    let key = raw.slice(2);
    let value;
    const eq = key.indexOf('=');
    if (eq !== -1) {
      value = key.slice(eq + 1);
      key = key.slice(0, eq);
    }
    if (flagOptions.has(key)) {
      parsed[key] = true;
    } else if (valueOptions.has(key)) {
      if (value === undefined) {
        value = argv[i + 1];
        if (value === undefined || value.startsWith('--')) {
          throw new Error(`--${key} ke baad value chahiye`);
        }
        i += 1;
      }
      parsed[key] = value;
    } else {
      throw new Error(`Unknown option --${key} (madad ke liye --help)`);
    }
  }
  return parsed;
}

function printHelp() {
  console.log(`Rokar POS tutorial uploader — YouTube Data API v3 (zero npm dependencies)

Usage:
  node scripts/youtube-upload.mjs [options]

Options:
  --dir <path>         Kit folder (default: ${KIT_DEFAULT})
  --metadata <file>    metadata.json (default: <dir>/metadata.json)
  --ids <file>         ids.json (default: <dir>/ids.json)
  --client <file>      OAuth desktop client JSON (default: <dir>/client_secret.json)
  --token <file>       Saved OAuth token (default: <dir>/token.json)
  --only <text>        Filter: file / chapter / title / kind / lang substring
  --kind <full|chapter>   Sirf ek qism
  --lang <en|ur>       Sirf ek zubaan
  --limit <n>          Is run mein max videos
  --privacy <unlisted|private|public>          metadata override
  --playlist-privacy <unlisted|public|private> (default: unlisted)
  --category <id>      YouTube category id (default: 27 = Education)
  --skip-thumbnails    Thumbnails set na karein
  --skip-playlists     Playlists ensure/add na karein
  --force              ids.json wale videos bhi dobara upload karein
  --dry-run            Sirf validate + plan (koi API call nahi)
  --check              Login + channel + playlists check, upload nahi
  --help               Ye madad

Examples:
  node scripts/youtube-upload.mjs --dry-run
  node scripts/youtube-upload.mjs --check
  node scripts/youtube-upload.mjs --only full --limit 1
  node scripts/youtube-upload.mjs`);
}

// ── tiny helpers ────────────────────────────────────────────────────────────

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

function readJson(path, label) {
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
  } catch (err) {
    throw new Error(`${label || path}: JSON parh nahi saka — ${err.message}`);
  }
}

function toId(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  const match = text.match(URL_RE);
  const id = match ? match[1] : text;
  return ID_RE.test(id) ? id : '';
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function truncate(text, max) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function describeEntry(entry) {
  return entry.kind === 'full' ? `full/${entry.lang}` : `${entry.chapter}/${entry.lang}`;
}

// ── metadata / ids ──────────────────────────────────────────────────────────

function buildEntries(meta) {
  if (!meta || typeof meta !== 'object') {
    throw new Error('metadata.json ka structure theek nahi');
  }
  if (!Array.isArray(meta.videos) || meta.videos.length === 0) {
    throw new Error('metadata.json mein "videos" array khali ya missing hai');
  }
  if (!Array.isArray(meta.playlists)) {
    throw new Error('metadata.json mein "playlists" array missing hai');
  }

  const playlistNames = new Set(
    meta.playlists.map((p) => String(p?.name || '').trim()).filter(Boolean),
  );
  const seen = new Set();
  const entries = [];

  for (const [index, video] of meta.videos.entries()) {
    const where = `videos[${index}]`;
    if (!video || typeof video !== 'object') throw new Error(`${where}: object nahi hai`);
    if (video.kind !== 'full' && video.kind !== 'chapter') {
      throw new Error(`${where}: kind "full" ya "chapter" hona chahiye`);
    }
    if (video.lang !== 'en' && video.lang !== 'ur') {
      throw new Error(`${where}: lang "en" ya "ur" hona chahiye`);
    }
    if (video.kind === 'chapter' && !String(video.chapter || '').trim()) {
      throw new Error(`${where}: chapter key missing hai`);
    }

    const key = video.kind === 'full' ? `full:${video.lang}` : `chapter:${video.chapter}:${video.lang}`;
    if (seen.has(key)) throw new Error(`${where}: duplicate entry (${key})`);
    seen.add(key);

    if (!playlistNames.has(String(video.playlist || '').trim())) {
      throw new Error(`${where}: playlist "${video.playlist}" metadata.playlists mein nahi hai`);
    }

    entries.push({
      index,
      key,
      kind: video.kind,
      lang: video.lang,
      chapter: video.kind === 'chapter' ? String(video.chapter).trim() : '',
      no: video.no,
      title: String(video.title || ''),
      description: String(video.description || ''),
      tags: video.tags,
      playlist: String(video.playlist || '').trim(),
      visibility: String(video.visibility || '').trim(),
      file: String(video.file || ''),
      thumbnail: String(video.thumbnail || ''),
      size: 0,
      existingId: '',
      status: 'pending',
    });
  }

  return entries;
}

function selectEntries(entries) {
  let selected = entries;
  if (args.kind) {
    if (args.kind !== 'full' && args.kind !== 'chapter') {
      throw new Error('--kind sirf "full" ya "chapter" ho sakta hai');
    }
    selected = selected.filter((entry) => entry.kind === args.kind);
  }
  if (args.lang) {
    if (args.lang !== 'en' && args.lang !== 'ur') {
      throw new Error('--lang sirf "en" ya "ur" ho sakta hai');
    }
    selected = selected.filter((entry) => entry.lang === args.lang);
  }
  if (args.only) {
    const needle = String(args.only).toLowerCase();
    selected = selected.filter((entry) =>
      `${entry.kind} ${entry.lang} ${entry.chapter} ${entry.file} ${entry.title}`
        .toLowerCase()
        .includes(needle),
    );
  }
  if (args.limit) {
    const limit = Number(args.limit);
    if (!Number.isInteger(limit) || limit <= 0) {
      throw new Error('--limit ek positive number hona chahiye');
    }
    selected = selected.slice(0, limit);
  }
  return selected;
}

function emptyIds() {
  return { full: { en: '', ur: '' }, chapters: {} };
}

function collectKnownIds(meta, rawIds) {
  const ids = emptyIds();
  if (rawIds?.full) {
    ids.full.en = typeof rawIds.full.en === 'string' ? rawIds.full.en.trim() : '';
    ids.full.ur = typeof rawIds.full.ur === 'string' ? rawIds.full.ur.trim() : '';
  }
  for (const video of meta.videos) {
    if (video.kind !== 'chapter' || !video.chapter) continue;
    const chapter = String(video.chapter);
    if (!ids.chapters[chapter]) ids.chapters[chapter] = { en: '', ur: '' };
    const source = rawIds?.chapters?.[chapter] || {};
    const value = source[video.lang];
    ids.chapters[chapter][video.lang] = typeof value === 'string' ? value.trim() : '';
  }
  return ids;
}

function getRawId(rawIds, entry) {
  if (entry.kind === 'full') {
    return typeof rawIds?.full?.[entry.lang] === 'string' ? rawIds.full[entry.lang].trim() : '';
  }
  const value = rawIds?.chapters?.[entry.chapter]?.[entry.lang];
  return typeof value === 'string' ? value.trim() : '';
}

function setEntryId(ids, entry, videoId) {
  if (entry.kind === 'full') {
    ids.full[entry.lang] = videoId;
  } else {
    if (!ids.chapters[entry.chapter]) ids.chapters[entry.chapter] = { en: '', ur: '' };
    ids.chapters[entry.chapter][entry.lang] = videoId;
  }
}

function saveIds(idsPath, ids) {
  writeFileSync(idsPath, JSON.stringify(ids, null, 2) + '\n', 'utf8');
}

function countFilled(rawIds, meta) {
  let filled = 0;
  for (const video of meta.videos) {
    const raw = getRawId(rawIds, video);
    if (raw) filled += 1;
  }
  return filled;
}

// ── validation ──────────────────────────────────────────────────────────────

function validateEntry(entry, problems) {
  const where = describeEntry(entry);

  if (!entry.title.trim()) {
    problems.push(`${where}: title khali hai`);
  } else {
    entry.title = entry.title.trim();
    if (entry.title.length > 100) {
      problems.push(`${where}: title ${entry.title.length} chars — YouTube limit 100`);
    }
    if (/[<>]/.test(entry.title)) {
      problems.push(`${where}: title mein < ya > nahi ho sakta`);
    }
    if (/[\r\n]/.test(entry.title)) {
      problems.push(`${where}: title mein newline nahi ho sakta`);
    }
  }

  if (entry.description.length > 5000) {
    problems.push(`${where}: description ${entry.description.length} chars — YouTube limit 5000`);
  }

  if (!Array.isArray(entry.tags)) {
    problems.push(`${where}: tags array nahi hai`);
  } else {
    const tags = entry.tags
      .filter((tag) => typeof tag === 'string')
      .map((tag) => tag.trim())
      .filter(Boolean);
    for (const tag of tags) {
      if (/[<>]/.test(tag)) problems.push(`${where}: tag mein < ya > nahi ho sakta ("${tag}")`);
    }
    const total = tags.join(',').length;
    if (total > 500) problems.push(`${where}: tags total ${total} chars — limit 500`);
    entry.tags = tags;
  }

  entry.visibility = String(args.privacy || entry.visibility || '').trim();
  if (!VISIBILITIES.has(entry.visibility)) {
    problems.push(`${where}: visibility "${entry.visibility}" invalid (unlisted/public/private)`);
  }

  if (!existsSync(entry.file)) {
    problems.push(`${where}: video file nahi mili — ${entry.file}`);
  } else {
    const stat = statSync(entry.file);
    if (!stat.isFile() || stat.size === 0) {
      problems.push(`${where}: video file khali ya invalid hai — ${entry.file}`);
    } else {
      entry.size = stat.size;
    }
  }

  if (!args['skip-thumbnails']) {
    if (!entry.thumbnail || !existsSync(entry.thumbnail)) {
      problems.push(`${where}: thumbnail nahi mila — ${entry.thumbnail || '(khali)'}`);
    } else {
      const stat = statSync(entry.thumbnail);
      if (stat.size > 2 * 1024 * 1024) {
        problems.push(`${where}: thumbnail ${formatBytes(stat.size)} — YouTube limit 2 MB`);
      }
    }
  }
}

// ── plan output ─────────────────────────────────────────────────────────────

function printPlan({ kitDir, metadataPath, idsPath, entries, selected, pending, rawIds, meta }) {
  const totalSize = pending.reduce((sum, entry) => sum + entry.size, 0);
  const filled = countFilled(rawIds, meta);

  console.log(`Kit       : ${kitDir}`);
  console.log(`metadata  : ${metadataPath}`);
  console.log(`ids.json  : ${idsPath}`);
  console.log(
    `Videos    : ${entries.length} total, ${selected.length} selected, ${pending.length} pending` +
      ` (${filled}/${entries.length} ids already filled)`,
  );
  console.log(`Size      : ${formatBytes(totalSize)} upload hona baqi`);
  console.log('');

  const labelWidth = 34;
  console.log(`  #   ${'kind/lang'.padEnd(labelWidth)}  size        visibility  status    title`);
  selected.forEach((entry, index) => {
    const label = describeEntry(entry).padEnd(labelWidth);
    const size = formatBytes(entry.size).padStart(10);
    const visibility = entry.visibility.padEnd(10);
    let status = 'pending';
    if (entry.existingId) status = args.force ? 'pending *' : 'uploaded';
    console.log(
      `  ${String(index + 1).padStart(2)}  ${label}  ${size}  ${visibility}  ${status.padEnd(9)} ${truncate(entry.title, 56)}`,
    );
  });
  console.log('');

  printQuota(pending);
  printNotes(pending);
}

function printQuota(pending) {
  if (!pending.length) {
    console.log('Quota: kuch pending nahi.');
    return;
  }
  const uploads = pending.length;
  const thumbnails = args['skip-thumbnails'] ? 0 : uploads * 50;
  const playlistAdds = args['skip-playlists'] ? 0 : uploads * 50;
  const other = thumbnails + playlistAdds;

  console.log('Quota estimate (sirf pending):');
  console.log(`  videos.insert     ${uploads} / 100 per day (alag bucket, audit ki zaroorat nahi)`);
  console.log(`  thumbnails.set    ${args['skip-thumbnails'] ? 'skip' : `${uploads} x 50 = ${thumbnails} units`}`);
  console.log(`  playlistItems     ${args['skip-playlists'] ? 'skip' : `${uploads} x 50 = ${playlistAdds} units`}`);
  console.log(`  other quota       ~${other + 10} / 10000 units`);
  console.log('');
}

function printNotes(pending) {
  const notes = [];
  if (pending.some((entry) => entry.kind === 'full')) {
    notes.push(
      'Full videos 45+ minutes hain — YouTube naye channels ko default 15-minute limit deta hai.',
      'Phone verification zaroori hai: https://www.youtube.com/verify (free, 1 minute).',
    );
  }
  notes.push(
    'Pehli dafa browser mein Google login + Allow hoga (apne channel wale account se).',
    'Token Testing mode mein ~7 din chalta hai; uske baad token.json delete karke dobara login.',
  );
  console.log('Notes:');
  for (const note of notes) console.log(`  - ${note}`);
  console.log('');
}

// ── OAuth (desktop / loopback + PKCE) ───────────────────────────────────────

function getClient() {
  if (auth.client) return auth.client;
  if (!existsSync(auth.clientPath)) {
    throw new Error(
      `client_secret.json nahi mila: ${auth.clientPath}\n` +
        'Google Cloud Console se OAuth "Desktop app" client banayein aur JSON wahan rakhein.\n' +
        'Steps: E:/temp/tutorial/youtube/API_UPLOAD_GUIDE.md',
    );
  }
  const raw = readJson(auth.clientPath, 'client_secret.json');
  const client = raw.installed || raw.web;
  if (!client?.client_id || !client?.client_secret) {
    throw new Error('client_secret.json mein client_id/client_secret nahi mile');
  }
  auth.client = { clientId: client.client_id, clientSecret: client.client_secret };
  return auth.client;
}

async function ensureAuth() {
  if (!auth.token && existsSync(auth.tokenPath)) {
    try {
      auth.token = readJson(auth.tokenPath, 'token.json');
    } catch {
      auth.token = null;
    }
  }

  if (auth.token?.refresh_token) {
    await getAccessToken();
    return;
  }

  const client = getClient();
  console.log('YouTube login: browser mein apne channel wale Google account se Allow karein...\n');
  const tokenData = await interactiveAuth(client);
  auth.token = {
    access_token: tokenData.access_token,
    refresh_token: tokenData.refresh_token || '',
    scope: tokenData.scope || SCOPES.join(' '),
    token_type: 'Bearer',
    expiry_date: Date.now() + (Number(tokenData.expires_in) || 3600) * 1000 - 30_000,
  };
  if (!auth.token.refresh_token) {
    console.warn('WARNING: refresh_token nahi mila — agle run par dobara login maanga ja sakta hai.');
  }
  writeToken();
  console.log(`Login complete. Token save ho gaya: ${auth.tokenPath}\n`);
}

function writeToken() {
  const record = {
    access_token: auth.token.access_token || '',
    refresh_token: auth.token.refresh_token || '',
    scope: auth.token.scope || SCOPES.join(' '),
    token_type: 'Bearer',
    expiry_date: auth.token.expiry_date || 0,
  };
  writeFileSync(auth.tokenPath, JSON.stringify(record, null, 2) + '\n', 'utf8');
}

async function getAccessToken(forceRefresh = false) {
  if (!auth.token) throw new Error('YouTube login nahi hua (token.json missing)');
  const valid = auth.token.access_token && Date.now() < (auth.token.expiry_date || 0) - 60_000;
  if (!forceRefresh && valid) return auth.token.access_token;

  if (!auth.token.refresh_token) {
    throw new Error('refresh_token nahi mila — token.json delete karke dobara login karein');
  }

  const client = getClient();
  let data;
  try {
    data = await tokenRequest({
      client_id: client.clientId,
      client_secret: client.clientSecret,
      refresh_token: auth.token.refresh_token,
      grant_type: 'refresh_token',
    });
  } catch (err) {
    if (err.oauthError === 'invalid_grant') {
      throw new Error(
        `YouTube token expire ho gaya (Testing mode ~7 din). ` +
          `${auth.tokenPath} delete karke dobara chalayein.`,
      );
    }
    throw err;
  }

  auth.token.access_token = data.access_token;
  if (data.refresh_token) auth.token.refresh_token = data.refresh_token;
  auth.token.expiry_date = Date.now() + (Number(data.expires_in) || 3600) * 1000 - 30_000;
  writeToken();
  return auth.token.access_token;
}

async function tokenRequest(params) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const reason = data?.error || `HTTP ${res.status}`;
    const description = data?.error_description ? ` — ${data.error_description}` : '';
    const err = new Error(`Google token request fail: ${reason}${description}`);
    err.oauthError = data?.error || '';
    throw err;
  }
  return data;
}

async function interactiveAuth(client) {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const state = randomBytes(16).toString('hex');

  let settled = false;
  let timer = null;
  let server;
  let resolveCode;
  let rejectCode;
  const codePromise = new Promise((resolvePromise, rejectPromise) => {
    resolveCode = resolvePromise;
    rejectCode = rejectPromise;
  });

  const finish = (fn, value) => {
    if (settled) return;
    settled = true;
    if (timer) clearTimeout(timer);
    if (server) server.close();
    fn(value);
  };

  server = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname !== '/') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const error = url.searchParams.get('error');
    if (error) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(htmlPage('Login cancel ho gaya', `Google ne error diya: ${error}`));
      finish(rejectCode, new Error(`Google login cancel/fail: ${error}`));
      return;
    }

    if (url.searchParams.get('state') !== state) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(htmlPage('State mismatch', 'Security check fail hua — script dobara chalayein.'));
      finish(rejectCode, new Error('OAuth state mismatch'));
      return;
    }

    const code = url.searchParams.get('code');
    if (!code) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(htmlPage('Code nahi mila', 'Google ne authorization code nahi bheja.'));
      finish(rejectCode, new Error('OAuth callback mein code nahi mila'));
      return;
    }

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
      htmlPage(
        'Login ho gaya',
        'Rokar POS uploader authorized. Aap is tab ko band kar sakte hain aur terminal par wapas ja sakte hain.',
      ),
    );
    finish(resolveCode, code);
  });

  timer = setTimeout(() => {
    finish(rejectCode, new Error('Login timeout (5 minute) — script dobara chalayein.'));
  }, 5 * 60 * 1000);
  timer.unref?.();

  await new Promise((resolvePromise, rejectPromise) => {
    server.once('error', rejectPromise);
    server.listen(0, '127.0.0.1', resolvePromise);
  });

  const port = server.address().port;
  const redirectUri = `http://127.0.0.1:${port}`;
  const authUrl = new URL(AUTH_URL);
  authUrl.search = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();

  console.log('Agar browser khud na khule to ye link kholain:');
  console.log(authUrl.toString());
  console.log('');
  openBrowser(authUrl.toString());

  const code = await codePromise;
  return tokenRequest({
    code,
    client_id: client.clientId,
    client_secret: client.clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
    code_verifier: verifier,
  });
}

function htmlPage(title, message) {
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1220;color:#e5e7eb;font-family:Segoe UI,Arial,sans-serif">
<main style="text-align:center;padding:32px">
<h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(title)}</h1>
<p style="margin:0;color:#9ca3af;max-width:420px;line-height:1.5">${escapeHtml(message)}</p>
</main></body></html>`;
}

function openBrowser(url) {
  try {
    if (process.platform === 'win32') {
      spawn('rundll32', ['url.dll,FileProtocolHandler', url], {
        stdio: 'ignore',
        windowsHide: true,
        detached: true,
      }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
    } else {
      spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
    }
    return true;
  } catch {
    return false;
  }
}

// ── API helpers ─────────────────────────────────────────────────────────────

async function responseError(res, op) {
  const data = await res.json().catch(() => null);
  const apiError = data?.error;
  const reason = apiError?.errors?.[0]?.reason || '';
  const message = apiError?.message || res.statusText || `HTTP ${res.status}`;
  const err = new Error(`${op}: ${message}${reason ? ` [${reason}]` : ''}`);
  err.status = res.status;
  err.reason = reason;
  return err;
}

async function apiCall(url, options = {}) {
  const { method = 'GET', body, headers = {}, op = 'API request', retries = 4 } = options;
  let forcedRefresh = false;

  for (let attempt = 1; attempt <= retries; attempt += 1) {
    const accessToken = await getAccessToken(forcedRefresh);
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${accessToken}`, ...headers },
        body,
      });
    } catch (err) {
      if (attempt >= retries) throw new Error(`${op}: network error — ${err.message}`);
      await sleep(1500 * attempt);
      continue;
    }

    if (res.ok) return res;

    if (res.status === 401 && !forcedRefresh) {
      forcedRefresh = true;
      attempt -= 1;
      continue;
    }

    if (res.status === 429 || res.status >= 500) {
      if (attempt >= retries) throw await responseError(res, op);
      const retryAfter = Number(res.headers.get('retry-after'));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1500 * attempt);
      continue;
    }

    throw await responseError(res, op);
  }

  throw new Error(`${op}: retries khatam`);
}

async function apiJson(url, options) {
  const res = await apiCall(url, options);
  return res.json();
}

async function getMyChannel() {
  const data = await apiJson(`${API}/channels?part=snippet&mine=true`, { op: 'channel check' });
  return data.items?.[0] || null;
}

async function listMyPlaylists() {
  const items = [];
  let pageToken = '';
  for (let page = 0; page < 5; page += 1) {
    const suffix = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
    const data = await apiJson(
      `${API}/playlists?part=snippet&mine=true&maxResults=50${suffix}`,
      { op: 'playlists list' },
    );
    items.push(...(data.items || []));
    pageToken = data.nextPageToken || '';
    if (!pageToken) break;
  }
  return items;
}

async function ensurePlaylists(wanted, playlistPrivacy) {
  const existing = await listMyPlaylists();
  const byTitle = new Map(existing.map((playlist) => [playlist.snippet.title.trim(), playlist.id]));
  const result = new Map();

  for (const playlist of wanted) {
    const name = String(playlist.name || '').trim();
    if (!name) continue;
    if (byTitle.has(name)) {
      result.set(name, byTitle.get(name));
      console.log(`Playlist mil gayi: ${name}`);
      continue;
    }
    const data = await apiJson(`${API}/playlists?part=snippet,status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({
        snippet: { title: name, description: String(playlist.description || '') },
        status: { privacyStatus: playlistPrivacy },
      }),
      op: `playlist create "${name}"`,
    });
    result.set(name, data.id);
    console.log(`Playlist ban gayi: ${name} (${playlistPrivacy})`);
  }

  return result;
}

async function createUploadSession(entry, category) {
  const body = {
    snippet: {
      title: entry.title,
      description: entry.description,
      tags: entry.tags,
      categoryId: category,
      defaultLanguage: entry.lang,
      defaultAudioLanguage: entry.lang,
    },
    status: {
      privacyStatus: entry.visibility,
      embeddable: true,
      selfDeclaredMadeForKids: false,
    },
  };

  const res = await apiCall(`${UPLOAD_API}/videos?uploadType=resumable&part=snippet,status`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': 'video/mp4',
      'X-Upload-Content-Length': String(entry.size),
    },
    body: JSON.stringify(body),
    op: `upload session "${truncate(entry.title, 40)}"`,
  });

  const location = res.headers.get('location');
  if (!location) throw new Error('YouTube ne resumable upload URL nahi di');
  return location;
}

async function uploadVideoFile(sessionUrl, filePath, total) {
  const buffer = readFileSync(filePath);
  if (buffer.length !== total) {
    throw new Error(`file size badal gaya (${buffer.length} vs ${total})`);
  }

  let offset = 0;
  const maxAttempts = 8;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const remaining = buffer.length - offset;
    const headers = {
      'Content-Type': 'video/mp4',
      'Content-Length': String(remaining),
    };
    if (offset > 0) {
      headers['Content-Range'] = `bytes ${offset}-${buffer.length - 1}/${buffer.length}`;
    }

    let res;
    try {
      const accessToken = await getAccessToken();
      res = await fetch(sessionUrl, {
        method: 'PUT',
        headers: { ...headers, Authorization: `Bearer ${accessToken}` },
        body: buffer.subarray(offset),
      });
    } catch (err) {
      if (attempt >= maxAttempts) throw new Error(`upload network error — ${err.message}`);
      await sleep(1500 * attempt);
      const state = await queryUpload(sessionUrl, buffer.length);
      if (state.done) return state.data;
      offset = state.offset;
      continue;
    }

    if (res.status === 200 || res.status === 201) {
      return res.json();
    }

    if (res.status === 308) {
      const nextOffset = rangeOffset(res.headers.get('range'));
      if (nextOffset <= offset) await sleep(1200);
      offset = nextOffset;
      if (attempt >= maxAttempts) throw new Error('upload adhoora raha (server 308)');
      continue;
    }

    if (res.status === 401) {
      await getAccessToken(true);
      continue;
    }

    if (res.status === 429 || res.status >= 500) {
      if (attempt >= maxAttempts) throw await responseError(res, 'video upload');
      await sleep(2000 * attempt);
      continue;
    }

    throw await responseError(res, 'video upload');
  }

  throw new Error('video upload retries khatam');
}

function rangeOffset(header) {
  if (!header) return 0;
  const match = /bytes=(\d+)-(\d+)/.exec(header);
  return match ? Number(match[2]) + 1 : 0;
}

async function queryUpload(sessionUrl, total) {
  try {
    const accessToken = await getAccessToken();
    const res = await fetch(sessionUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Range': `bytes */${total}`,
        'Content-Length': '0',
      },
    });
    if (res.status === 200 || res.status === 201) {
      return { done: true, data: await res.json() };
    }
    if (res.status === 308) {
      return { done: false, offset: rangeOffset(res.headers.get('range')) };
    }
    return { done: false, offset: 0 };
  } catch {
    return { done: false, offset: 0 };
  }
}

async function setThumbnail(videoId, thumbnailPath) {
  const data = readFileSync(thumbnailPath);
  const ext = thumbnailPath.toLowerCase().endsWith('.jpg') || thumbnailPath.toLowerCase().endsWith('.jpeg')
    ? 'image/jpeg'
    : 'image/png';
  await apiCall(
    `${UPLOAD_API}/thumbnails/set?videoId=${encodeURIComponent(videoId)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': ext, 'Content-Length': String(data.length) },
      body: data,
      op: 'thumbnail set',
    },
  );
}

async function addToPlaylist(playlistId, videoId) {
  await apiJson(`${API}/playlistItems?part=snippet`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify({
      snippet: {
        playlistId,
        resourceId: { kind: 'youtube#video', videoId },
      },
    }),
    op: 'playlist item add',
  });
}

function isQuotaError(err) {
  if (QUOTA_REASONS.has(err.reason)) return true;
  return /quota exceeded|daily limit|upload limit/i.test(err.message);
}

// ── main ────────────────────────────────────────────────────────────────────

async function main() {
  if (args.help) {
    printHelp();
    return;
  }

  const kitDir = resolve(args.dir || KIT_DEFAULT);
  const metadataPath = resolve(args.metadata || join(kitDir, 'metadata.json'));
  const idsPath = resolve(args.ids || join(kitDir, 'ids.json'));
  const clientPath = resolve(args.client || join(kitDir, 'client_secret.json'));
  const tokenFilePath = resolve(args.token || join(kitDir, 'token.json'));
  auth.clientPath = clientPath;
  auth.tokenPath = tokenFilePath;

  const category = String(args.category || '27');
  if (!/^\d{1,3}$/.test(category)) throw new Error('--category numeric YouTube category id honi chahiye');

  if (args.privacy && !VISIBILITIES.has(args.privacy)) {
    throw new Error('--privacy sirf unlisted, private ya public ho sakta hai');
  }
  const playlistPrivacy = String(args['playlist-privacy'] || 'unlisted');
  if (!VISIBILITIES.has(playlistPrivacy)) {
    throw new Error('--playlist-privacy sirf unlisted, private ya public ho sakta hai');
  }

  const meta = readJson(metadataPath, 'metadata.json');
  const entries = buildEntries(meta);
  const selected = selectEntries(entries);
  if (!selected.length) {
    throw new Error('Koi video select nahi hui — --only/--kind/--lang filters check karein.');
  }

  const rawIds = existsSync(idsPath) ? readJson(idsPath, 'ids.json') : null;
  const ids = collectKnownIds(meta, rawIds);

  const problems = [];
  for (const entry of selected) {
    validateEntry(entry, problems);
    const raw = getRawId(rawIds, entry);
    const existing = toId(raw);
    if (raw && !existing) {
      problems.push(`${describeEntry(entry)}: ids.json entry invalid ("${raw}")`);
    }
    entry.existingId = existing;
  }

  if (problems.length) {
    console.error('Validation fail — pehle ye theek karein:\n');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exitCode = 1;
    return;
  }

  const pending = selected.filter((entry) => args.force || !entry.existingId);

  printPlan({
    kitDir,
    metadataPath,
    idsPath,
    entries,
    selected,
    pending,
    rawIds,
    meta,
  });

  if (args['dry-run']) {
    console.log('Dry run — sab theek. Ab bina --dry-run chalayein.');
    return;
  }

  if (args.check) {
    await ensureAuth();
    const channel = await getMyChannel();
    if (!channel) {
      throw new Error(
        'Is Google account par koi YouTube channel nahi mila. ' +
          'Pehle https://www.youtube.com/create_channel se channel banayein.',
      );
    }
    console.log(`Login OK — channel: ${channel.snippet.title} (${channel.id})`);
    const existing = await listMyPlaylists();
    const titles = new Map(existing.map((playlist) => [playlist.snippet.title.trim(), playlist.id]));
    for (const playlist of meta.playlists) {
      const name = String(playlist.name || '').trim();
      console.log(`Playlist "${name}": ${titles.has(name) ? 'mil gayi' : 'nahi mili (upload par ban jayegi)'}`);
    }
    console.log(`IDs filled: ${countFilled(rawIds, meta)}/${entries.length}`);
    console.log('Check complete — koi upload nahi kiya gaya.');
    return;
  }

  if (!pending.length) {
    console.log('Sab selected videos pehle se uploaded hain (ids.json mein ids maujood).');
    console.log(`Progress: ${countFilled(rawIds, meta)}/${entries.length}`);
    return;
  }

  await ensureAuth();
  const channel = await getMyChannel();
  if (!channel) {
    throw new Error(
      'Is Google account par koi YouTube channel nahi mila. ' +
        'Pehle https://www.youtube.com/create_channel se channel banayein.',
    );
  }
  console.log(`Channel: ${channel.snippet.title} (${channel.id})\n`);

  let playlistIds = new Map();
  if (!args['skip-playlists']) {
    const wanted = meta.playlists.filter((playlist) =>
      pending.some((entry) => entry.playlist === String(playlist.name || '').trim()),
    );
    playlistIds = await ensurePlaylists(wanted, playlistPrivacy);
    console.log('');
  }

  const stats = {
    uploaded: 0,
    failed: 0,
    skipped: selected.length - pending.length,
    thumbnails: 0,
    playlistAdds: 0,
    warnings: [],
    quotaStopped: false,
  };

  for (let index = 0; index < pending.length; index += 1) {
    const entry = pending[index];
    console.log(`[${index + 1}/${pending.length}] ${describeEntry(entry)} — ${truncate(entry.title, 72)}`);

    let videoId = '';
    try {
      const sessionUrl = await createUploadSession(entry, category);
      const data = await uploadVideoFile(sessionUrl, entry.file, entry.size);
      videoId = String(data?.id || '');
      if (!ID_RE.test(videoId)) throw new Error(`API ne invalid video id di: "${videoId}"`);

      setEntryId(ids, entry, videoId);
      saveIds(idsPath, ids);
      stats.uploaded += 1;
      console.log(`  video: https://youtu.be/${videoId}  (id ids.json mein save)`);

      const rejection = data?.status?.rejectionReason;
      if (rejection) {
        stats.warnings.push(`${videoId}: rejectionReason=${rejection}`);
        console.error(`  WARNING: YouTube ne video reject kar di (reason: ${rejection}) — channel verification check karein.`);
      }
    } catch (err) {
      if (isQuotaError(err)) {
        stats.quotaStopped = true;
        console.error(`  QUOTA/LIMIT: ${err.message}`);
        console.error('  YouTube ki daily upload limit hit ho gayi. Jo upload ho chuke hain wo save hain.');
        break;
      }
      stats.failed += 1;
      console.error(`  FAIL: ${err.message}`);
      continue;
    }

    if (!args['skip-thumbnails']) {
      try {
        await setThumbnail(videoId, entry.thumbnail);
        stats.thumbnails += 1;
        console.log('  thumbnail: OK');
      } catch (err) {
        stats.warnings.push(`${videoId}: thumbnail — ${err.message}`);
        console.error(`  thumbnail FAIL (video upload hai): ${err.message}`);
      }
    }

    if (!args['skip-playlists']) {
      const playlistId = playlistIds.get(entry.playlist);
      if (playlistId) {
        try {
          await addToPlaylist(playlistId, videoId);
          stats.playlistAdds += 1;
          console.log(`  playlist: ${entry.playlist}`);
        } catch (err) {
          stats.warnings.push(`${videoId}: playlist — ${err.message}`);
          console.error(`  playlist FAIL (video upload hai): ${err.message}`);
        }
      }
    }

    console.log('');
    await sleep(400);
  }

  console.log('──────── Summary ────────');
  console.log(`  uploaded      : ${stats.uploaded}`);
  console.log(`  failed        : ${stats.failed}`);
  console.log(`  skipped       : ${stats.skipped} (pehle se ids.json mein)`);
  console.log(`  thumbnails    : ${stats.thumbnails}`);
  console.log(`  playlist adds : ${stats.playlistAdds}`);
  console.log(`  ids progress  : ${countFilled(ids, meta)}/${entries.length}`);

  if (stats.warnings.length) {
    console.log('\nWarnings:');
    for (const warning of stats.warnings) console.log(`  - ${warning}`);
  }

  if (stats.uploaded > 0) {
    console.log(`\nids.json update ho gaya: ${idsPath}`);
    console.log(`Next (dry run): node scripts/apply-youtube-ids.mjs "${idsPath}" --dry-run`);
    console.log(`Phir (apply)  : node scripts/apply-youtube-ids.mjs "${idsPath}"`);
  }

  if (stats.quotaStopped) {
    console.log(
      '\nLimit reset hone par (aam tours 24 ghante) wahi command dobara chalayein — ' +
        'upload shuda videos skip ho jayengi.',
    );
  }

  if (stats.failed > 0 || stats.quotaStopped) process.exitCode = 1;
}
