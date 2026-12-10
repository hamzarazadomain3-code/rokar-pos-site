/**
 * Builds sitemap.xml from the real content sources.
 *
 * Why this is a build step: the sitemap used to be a hand-written file in
 * public/ and quietly went stale — /client-guide/ and /tutorials/ shipped
 * without ever appearing in it, and every lastmod stayed frozen at the day the
 * file was written. This script runs before `vite build` (see package.json),
 * writes public/sitemap.xml so dev, preview and production all serve the same
 * file, and refreshes dist/sitemap.xml when a build already exists.
 *
 * Deliberate choices:
 *   - No `/#features` style URLs. Google treats fragments as the same document,
 *     so those entries only added duplicate URLs to the sitemap.
 *   - `lastmod` comes from real content dates (the newest changelog entry, the
 *     guide manifest, the blog front matter, the tutorial ids file), not from
 *     "today", so a build without content changes does not dirty the file.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = join(fileURLToPath(import.meta.url), '..', '..');
const SITE_URL = 'https://rokarpos.co.uk';

const content = JSON.parse(readFileSync(join(__dirname, 'src', 'content.json'), 'utf8'));
const CONTENT_UPDATED = content.changelog?.[0]?.date || new Date().toISOString().slice(0, 10);

function readJson(relPath) {
  try {
    return JSON.parse(readFileSync(join(__dirname, relPath), 'utf8'));
  } catch {
    return null;
  }
}

function guideUpdated() {
  return readJson('public/downloads/guide.json')?.buildDate || CONTENT_UPDATED;
}

function tutorialsUpdated() {
  return readJson('src/content/tutorial-videos.json')?.updated || CONTENT_UPDATED;
}

function blogPosts() {
  const src = readFileSync(join(__dirname, 'src', 'content', 'blog.ts'), 'utf8');
  const match = src.match(/export const blogPosts: BlogPost\[\] = (\[[\s\S]*?\]);/);
  if (!match) {
    console.warn('sitemap: could not read blogPosts from src/content/blog.ts');
    return [];
  }
  return new Function('return ' + match[1])();
}

const posts = blogPosts();
const newestPost = posts.reduce(
  (latest, post) => (post.updatedAt || post.publishedAt || '') > latest ? (post.updatedAt || post.publishedAt) : latest,
  '',
);

const routes = [
  { path: '/', changefreq: 'weekly', priority: 1.0, lastmod: CONTENT_UPDATED },
  { path: '/client-guide/', changefreq: 'monthly', priority: 0.8, lastmod: guideUpdated() },
  { path: '/tutorials/', changefreq: 'monthly', priority: 0.8, lastmod: tutorialsUpdated() },
  ...(content.industries || []).map((ind) => ({
    path: `/industry/${ind.id}`,
    changefreq: 'monthly',
    priority: 0.7,
    lastmod: CONTENT_UPDATED,
  })),
  { path: '/blog', changefreq: 'weekly', priority: 0.7, lastmod: newestPost || CONTENT_UPDATED },
  ...posts.map((post) => ({
    path: `/blog/${post.slug}`,
    changefreq: 'monthly',
    priority: 0.6,
    lastmod: post.updatedAt || post.publishedAt,
  })),
];

const escapeXml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes
  .map(
    (route) => `  <url>
    <loc>${escapeXml(SITE_URL + route.path)}</loc>
    <lastmod>${route.lastmod}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority.toFixed(1)}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`;

const publicPath = join(__dirname, 'public', 'sitemap.xml');
writeFileSync(publicPath, sitemap, 'utf8');
console.log(`sitemap: ${routes.length} URLs → ${publicPath}`);

const distDir = join(__dirname, 'dist');
if (existsSync(distDir)) {
  if (!existsSync(distDir)) mkdirSync(distDir);
  writeFileSync(join(distDir, 'sitemap.xml'), sitemap, 'utf8');
  console.log('sitemap: refreshed dist/sitemap.xml');
}
