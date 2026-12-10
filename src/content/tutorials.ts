import videoConfig from './tutorial-videos.json';

/**
 * The tutorial video course — /tutorials/
 *
 * The lessons are recorded by `scripts/tutorial/` in the app repo and uploaded
 * to YouTube (unlisted or public, the owner's choice). This site only carries
 * the chapter list and the YouTube ids; the video files themselves never live
 * in this repository.
 *
 * To publish the videos, fill `src/content/tutorial-videos.json` with the
 * YouTube id (or any YouTube URL) for each chapter and voice. An empty string
 * means "not uploaded yet" and the page shows a friendly "coming soon" note.
 */

export type TutorialVoice = 'en' | 'ur';

export interface TutorialChapterTitle {
  en: string;
  ro: string;
}

export interface TutorialChapter {
  /** The recording id, matching `scripts/tutorial/chapters/NN-name.json`. */
  id: string;
  no: number;
  title: TutorialChapterTitle;
}

export interface TutorialVideoPair {
  en: string;
  ur: string;
}

interface TutorialVideoConfig {
  updated: string;
  full: TutorialVideoPair;
  chapters: Record<string, TutorialVideoPair>;
}

const CONFIG = videoConfig as TutorialVideoConfig;

/** The 14 recorded chapters, in the order they were recorded. */
export const TUTORIAL_CHAPTERS: TutorialChapter[] = [
  {
    id: '01-intro-login',
    no: 1,
    title: {
      en: 'Introduction, Installation and Login',
      ro: 'Introduction, Installation aur Login',
    },
  },
  {
    id: '02-dashboard',
    no: 2,
    title: {
      en: 'The Dashboard, Your Morning Report',
      ro: 'Dashboard, Aap ki Subah ki Report',
    },
  },
  {
    id: '03-billing-basics',
    no: 3,
    title: {
      en: 'Billing Basics and Keyboard Shortcuts',
      ro: 'Billing ki Buniyadi aur Keyboard Shortcuts',
    },
  },
  {
    id: '04-customer-discount-quicksale',
    no: 4,
    title: {
      en: 'Customer Discounts and the Quick Sale Screen',
      ro: 'Customer Discount aur Quick Sale Screen',
    },
  },
  {
    id: '05-returns-void-history',
    no: 5,
    title: {
      en: 'Returns, Refunds, Voids and Sales History',
      ro: 'Returns, Refunds, Voids aur Sales History',
    },
  },
  {
    id: '06-udhaar-khata',
    no: 6,
    title: {
      en: 'Udhaar and the Customer Khata',
      ro: 'Udhaar aur Gahak ka Khata',
    },
  },
  {
    id: '07-inventory',
    no: 7,
    title: {
      en: 'Inventory and Stock',
      ro: 'Inventory aur Stock',
    },
  },
  {
    id: '08-purchases',
    no: 8,
    title: {
      en: 'Purchases, Suppliers, Purchase Orders and Excel Import',
      ro: 'Purchases, Suppliers, Purchase Orders aur Excel Import',
    },
  },
  {
    id: '09-expenses-shifts-drawer',
    no: 9,
    title: {
      en: 'Expenses, Shifts and the Cash Drawer',
      ro: 'Expenses, Shifts aur Cash Drawer',
    },
  },
  {
    id: '10-reports',
    no: 10,
    title: {
      en: 'Reports and Analytics',
      ro: 'Reports aur Analytics',
    },
  },
  {
    id: '11-labels-designer',
    no: 11,
    title: {
      en: 'Label Studio, Quick Labels and the Receipt / Invoice Designers',
      ro: 'Label Studio, Quick Labels aur Receipt / Invoice Designers',
    },
  },
  {
    id: '12-settings-admin',
    no: 12,
    title: {
      en: 'Settings, the Admin Panel, Users, Shortcuts, Business Day and Time Zone',
      ro: 'Settings, Admin Panel, Users, Shortcuts, Business Day aur Time Zone',
    },
  },
  {
    id: '13-backup-security',
    no: 13,
    title: {
      en: 'Backup and Restore, Security, Licensing, the Web Version and FAQ',
      ro: 'Backup aur Restore, Security, Licensing, Web Version aur FAQ',
    },
  },
  {
    id: '14-extras',
    no: 14,
    title: {
      en: 'Extras: Reorder, Quotations, Custom Reports, Stock Audit, Branches and the Command Palette',
      ro: 'Mazeeda: Reorder, Quotations, Custom Reports, Stock Audit, Branches aur Command Palette',
    },
  },
];

/** The day the video ids in the config were last filled in. */
export const TUTORIALS_UPDATED = CONFIG.updated;

/** The stored value for one chapter (or 'full') and one voice. */
export function tutorialVideoSource(id: string, voice: TutorialVoice): string {
  if (id === 'full') return CONFIG.full[voice] || '';
  const row = CONFIG.chapters[id];
  return row ? row[voice] || '' : '';
}

/**
 * Pull the 11-character video id out of anything the owner is likely to paste:
 * a bare id, a youtu.be link, a watch?v= link, a shorts/embed/live link.
 * Returns '' when the value is empty or not recognisable.
 */
export function youtubeVideoId(value: string): string {
  const raw = (value || '').trim();
  if (!raw) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0] || '';
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const queryId = url.searchParams.get('v') || '';
      if (/^[A-Za-z0-9_-]{11}$/.test(queryId)) return queryId;
      const match = url.pathname.match(/\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/);
      if (match) return match[1];
    }
  } catch {
    // Not a URL — fall through to ''.
  }
  return '';
}

/** The privacy-friendly embed URL, or '' when no video is configured. */
export function tutorialEmbedUrl(value: string): string {
  const id = youtubeVideoId(value);
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : '';
}

/** The public watch URL, or '' when no video is configured. */
export function tutorialWatchUrl(value: string): string {
  const id = youtubeVideoId(value);
  return id ? `https://www.youtube.com/watch?v=${id}` : '';
}
