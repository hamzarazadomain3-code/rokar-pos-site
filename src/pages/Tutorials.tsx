import { useState } from 'react';
import {
  TUTORIAL_CHAPTERS,
  TUTORIALS_UPDATED,
  tutorialEmbedUrl,
  tutorialVideoSource,
  tutorialWatchUrl,
  type TutorialVoice,
} from '../content/tutorials';

/**
 * The tutorial videos page — /tutorials/
 *
 * The 14 chapter recordings, each with an English and a Roman Urdu voice-over,
 * embedded from YouTube. The page only carries the ids (see
 * `src/content/tutorial-videos.json`); the videos themselves are uploaded by
 * the owner, so an empty id shows a "coming soon" note instead of a broken
 * player.
 *
 * The page text follows the same two-language pattern as /client-guide/, while
 * the voice-over switch is independent: an English reader can still watch the
 * Roman Urdu narration and the other way round.
 */

const PAGE_URL = 'https://rokarpos.co.uk/tutorials/';

const COPY = {
  en: {
    eyebrow: 'Tutorial Videos',
    title: 'Learn Rokar POS, chapter by chapter',
    lead: 'Fourteen short lessons that walk through the whole app, with a voice-over in English or Roman Urdu. Watch one chapter when you need it, or the full course in one sitting.',
    langLabel: 'Page language',
    english: 'English',
    roman: 'Roman English',
    voiceLabel: 'Voice-over',
    voiceEn: 'English voice',
    voiceUr: 'Roman Urdu voice',
    fullTitle: 'The full course',
    fullLead: 'Every chapter in one video — the fastest way to see the whole program.',
    fullEn: 'Full course — English voice',
    fullUr: 'Full course — Roman Urdu voice',
    chaptersTitle: 'Chapters',
    chaptersLead: 'Pick a chapter and a voice-over. Each lesson starts and ends on its own.',
    comingSoon: 'This video is being uploaded to YouTube. It will appear here as soon as it is published.',
    comingSoonShort: 'Coming soon',
    watchOnYouTube: 'Watch on YouTube',
    guideCta: 'Read the written guide (PDF)',
    backHome: 'Back to the home page',
    updated: 'Course updated',
    sampleNote: 'The lessons use a fictional sample shop (Demo Bakery) — no real shop data appears.',
    iframeTitle: 'Rokar POS tutorial',
  },
  ro: {
    eyebrow: 'Tutorial Videos',
    title: 'Rokar POS seekhein, chapter ke baad chapter',
    lead: 'Chaudah chhote lessons jo poore app ke through le jaate hain — English ya Roman Urdu voice-over ke saath. Jab zaroorat ho ek chapter dekhein, ya poora course ek hi baar mein.',
    langLabel: 'Page ki zubaan',
    english: 'English',
    roman: 'Roman English',
    voiceLabel: 'Voice-over',
    voiceEn: 'English voice',
    voiceUr: 'Roman Urdu voice',
    fullTitle: 'Poora course',
    fullLead: 'Saare chapters ek video mein — poore program ko dekhne ka sab se tez tareeqa.',
    fullEn: 'Full course — English voice',
    fullUr: 'Full course — Roman Urdu voice',
    chaptersTitle: 'Chapters',
    chaptersLead: 'Chapter chunein aur voice-over chunein. Har lesson apne aap shuru aur khatam hota hai.',
    comingSoon: 'Yeh video YouTube par upload ho rahi hai. Publish hote hi yahan dikhegi.',
    comingSoonShort: 'Coming soon',
    watchOnYouTube: 'YouTube par dekhein',
    guideCta: 'Likhi hui guide (PDF) parhein',
    backHome: 'Home page par wapas',
    updated: 'Course updated',
    sampleNote: 'Lessons ek sample dukaan (Demo Bakery) par hain — koi asli dukaan ka data nahi.',
    iframeTitle: 'Rokar POS tutorial',
  },
} as const;

function VideoPane({
  source,
  title,
  soonShort,
  soonText,
  watchLabel,
}: {
  source: string;
  title: string;
  soonShort: string;
  soonText: string;
  watchLabel: string;
}) {
  const embed = tutorialEmbedUrl(source);
  const watch = tutorialWatchUrl(source);
  if (!embed) {
    return (
      <div className="tutorial-soon" role="status">
        <span className="tutorial-soon-badge">{soonShort}</span>
        <p>{soonText}</p>
      </div>
    );
  }
  return (
    <>
      <div className="tutorial-embed">
        <iframe
          src={embed}
          title={title}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      </div>
      <p className="tutorial-watch">
        <a href={watch} target="_blank" rel="noreferrer">
          {watchLabel}
        </a>
      </p>
    </>
  );
}

export default function Tutorials() {
  const [lang, setLang] = useState<'en' | 'ro'>('en');
  const [voice, setVoice] = useState<TutorialVoice>('en');
  const copy = COPY[lang];

  const chooseLang = (next: 'en' | 'ro') => {
    setLang(next);
    setVoice(next === 'ro' ? 'ur' : 'en');
  };

  return (
    <>
      <title>Tutorial Videos — Rokar POS</title>
      <meta
        name="description"
        content="Watch the Rokar POS tutorial video course: 14 chapters with an English or Roman Urdu voice-over, covering billing, stock, udhaar, reports and settings."
      />
      <meta property="og:title" content="Rokar POS Tutorial Videos" />
      <meta
        property="og:description"
        content="14 chapter-by-chapter lessons with an English or Roman Urdu voice-over."
      />
      <meta property="og:url" content={PAGE_URL} />
      <meta property="og:type" content="website" />
      <link rel="canonical" href={PAGE_URL} />

      <main id="main" className="guide-page tutorials-page">
        <div className="container">
          <header className="guide-header">
            <span className="eyebrow">{copy.eyebrow}</span>
            <h1>{copy.title}</h1>
            <p className="lead">{copy.lead}</p>
            <p className="guide-meta">
              {copy.updated}: <b>{TUTORIALS_UPDATED}</b> · {copy.sampleNote}
            </p>
            <div className="guide-lang-toggle" role="group" aria-label={copy.langLabel}>
              <button
                type="button"
                className={`guide-lang-btn ${lang === 'en' ? 'active' : ''}`}
                aria-pressed={lang === 'en'}
                onClick={() => chooseLang('en')}
              >
                {copy.english}
              </button>
              <button
                type="button"
                className={`guide-lang-btn ${lang === 'ro' ? 'active' : ''}`}
                aria-pressed={lang === 'ro'}
                onClick={() => chooseLang('ro')}
              >
                {copy.roman}
              </button>
            </div>
          </header>

          <section className="guide-quick" aria-labelledby="tutorials-full-heading">
            <h2 id="tutorials-full-heading">{copy.fullTitle}</h2>
            <p className="muted">{copy.fullLead}</p>
            <div className="tutorial-full-grid">
              <article className="tutorial-full">
                <h3>{copy.fullEn}</h3>
                <VideoPane
                  source={tutorialVideoSource('full', 'en')}
                  title={`${copy.iframeTitle} — ${copy.fullEn}`}
                  soonShort={copy.comingSoonShort}
                  soonText={copy.comingSoon}
                  watchLabel={copy.watchOnYouTube}
                />
              </article>
              <article className="tutorial-full">
                <h3>{copy.fullUr}</h3>
                <VideoPane
                  source={tutorialVideoSource('full', 'ur')}
                  title={`${copy.iframeTitle} — ${copy.fullUr}`}
                  soonShort={copy.comingSoonShort}
                  soonText={copy.comingSoon}
                  watchLabel={copy.watchOnYouTube}
                />
              </article>
            </div>
          </section>

          <section aria-labelledby="tutorials-chapters-heading">
            <div className="tutorial-bar">
              <h2 id="tutorials-chapters-heading">{copy.chaptersTitle}</h2>
              <div className="guide-lang-toggle" role="group" aria-label={copy.voiceLabel}>
                <button
                  type="button"
                  className={`guide-lang-btn ${voice === 'en' ? 'active' : ''}`}
                  aria-pressed={voice === 'en'}
                  onClick={() => setVoice('en')}
                >
                  {copy.voiceEn}
                </button>
                <button
                  type="button"
                  className={`guide-lang-btn ${voice === 'ur' ? 'active' : ''}`}
                  aria-pressed={voice === 'ur'}
                  onClick={() => setVoice('ur')}
                >
                  {copy.voiceUr}
                </button>
              </div>
            </div>
            <p className="muted">{copy.chaptersLead}</p>

            <div className="tutorial-chapters">
              {TUTORIAL_CHAPTERS.map((chapter) => (
                <article className="tutorial-chapter" key={chapter.id}>
                  <h3>
                    <span className="tutorial-no">{String(chapter.no).padStart(2, '0')}</span>
                    {chapter.title[lang]}
                  </h3>
                  <VideoPane
                    source={tutorialVideoSource(chapter.id, voice)}
                    title={`${copy.iframeTitle} — ${chapter.title[lang]}`}
                    soonShort={copy.comingSoonShort}
                    soonText={copy.comingSoon}
                    watchLabel={copy.watchOnYouTube}
                  />
                </article>
              ))}
            </div>
          </section>

          <p className="guide-back">
            <a className="btn btn-ghost-dark" href="/client-guide/">
              {copy.guideCta}
            </a>{' '}
            <a className="btn btn-ghost-dark" href="/">
              {copy.backHome}
            </a>
          </p>
        </div>
      </main>
    </>
  );
}
