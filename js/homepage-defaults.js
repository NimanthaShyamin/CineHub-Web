/**
 * Cinehub Shared Home Page Layout Configuration Defaults & Normalizer
 * Pure ES6+ module shared cleanly by Express Backend, Public Home Page, and Admin CMS.
 */

import {
  QUICK_FILTER_CATEGORIES,
  collectCatalogFilterPools,
  collectPeoplePools,
  splitLanguageTokens,
  movieMatchesQuickFilter,
  inferMovieTaxonomy,
} from './taxonomy.js';

export const QUICK_FILTER_SLOT_LIMIT = 7;
export const NAV_LANGUAGE_SLOT_LIMIT = 9;
export const PEOPLE_FILTER_SLOT_LIMIT = 7;

export const HERO_SPOTLIGHT_MODES = ['automatic', 'trending', 'category', 'manual'];
export const HERO_SPOTLIGHT_CATEGORY_KEYS = QUICK_FILTER_CATEGORIES.map((c) => c.key);

export const DEFAULT_HERO_SPOTLIGHT = {
  mode: 'automatic',
  maxItems: 5,
  intervalSeconds: 6,
  categoryKey: 'storyGenre',
  categoryValue: '',
  manualIds: [],
};

// 100% DB-driven empty defaults (UI prepends built-in "All" / "All Stars" non-removable pills)
export const DEFAULT_GENRE_PILLS = [];

export const DEFAULT_PEOPLE_PILLS = [];

export const PEOPLE_FILTER_PRESETS = [];

export const AVAILABLE_NAV_LANGUAGES = [];

export const EDITOR_COMMON_LANGUAGES = [
  'English',
  'Hindi',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Kannada',
  'Sinhala',
  'Korean',
  'Japanese',
  'French',
  'Spanish',
  'Chinese',
  'Thai',
  'German',
  'Italian',
  'Arabic',
  'Indonesian',
  'Turkish',
  'Portuguese',
  'Russian',
];

const VALID_QUICK_FILTER_CATS = new Set(QUICK_FILTER_CATEGORIES.map((c) => c.key));

export function normalizeQuickFilterPill(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const clean = raw.trim();
    if (!clean || clean.toLowerCase() === 'all' || clean.toLowerCase() === 'all genres') return null;
    return { category: 'storyGenre', value: clean, label: clean };
  }
  if (typeof raw === 'object') {
    const rawCat = String(raw.category || 'storyGenre').trim();
    const category = VALID_QUICK_FILTER_CATS.has(rawCat) ? rawCat : 'storyGenre';
    const value = String(raw.value || raw.label || '').trim();
    const label = String(raw.label || value).trim();
    if (!value || value.toLowerCase() === 'all' || label.toLowerCase() === 'all genres') return null;
    return { category, value, label };
  }
  return null;
}

export function quickFilterPillKey(pill) {
  if (!pill) return '';
  if (typeof pill === 'string') return `storygenre:${pill.trim().toLowerCase()}`;
  const cat = String(pill.category || 'storyGenre').trim().toLowerCase();
  const val = String(pill.value || pill.label || '').trim().toLowerCase();
  return val ? `${cat}:${val}` : '';
}

export const BUILTIN_HOME_ROWS = [
  {
    id: 'continue-watching',
    type: 'builtin',
    key: 'continue-watching',
    value: 'continue-watching',
    title: 'Continue Watching',
    subtitle: 'Pick up right where you left off',
  },
  {
    id: 'trending',
    type: 'builtin',
    key: 'trending',
    value: 'trending',
    title: 'Trending',
    subtitle: 'Top watched releases this week',
  },
  {
    id: 'all',
    type: 'all',
    key: 'all',
    value: 'all',
    title: 'All',
    subtitle: 'Complete catalog — newest releases first',
  },
  {
    id: 'people',
    type: 'builtin',
    key: 'people',
    value: 'people',
    title: 'Find Your Favorite Person',
    subtitle: 'Actors, directors & creators in Cinehub',
  },
];

export const DEFAULT_HERO_ELEMENTS = [
  { id: 'imdb',     label: '★ IMDB',             group: 'badge',  visible: true },
  { id: 'featured', label: 'FEATURED SPOTLIGHT', group: 'badge',  visible: true },
  { id: 'quality',  label: 'Quality',            group: 'badge',  visible: true },
  { id: 'year',     label: 'Year',               group: 'badge',  visible: true },
  { id: 'duration', label: 'Runtime',            group: 'badge',  visible: true },
  { id: 'title',    label: 'Title',              group: 'block',  visible: true },
  { id: 'synopsis', label: 'Synopsis',           group: 'block',  visible: true },
  { id: 'watch',    label: '▶ Watch Now',        group: 'action', visible: true },
  { id: 'trailer',  label: '▶ Trailer',          group: 'action', visible: true },
  { id: 'info',     label: 'ⓘ More Info',        group: 'action', visible: true },
];

export const DEFAULT_NAVBAR_ELEMENTS = [
  { id: 'logo',      label: 'CINEHUB Logo', kind: 'brand',   visible: true, hoverEnabled: false },
  { id: 'search',    label: 'Search Bar',   kind: 'control', visible: true, hoverEnabled: false },
  { id: 'datamode',  label: 'Data Saver',   kind: 'control', visible: true, hoverEnabled: false },
  { id: 'watchlist', label: 'Watchlist ♥',  kind: 'control', visible: true, hoverEnabled: false },
  { id: 'films',     label: 'Films',        kind: 'link',    visible: true, hoverEnabled: true },
  { id: 'series',    label: 'TV Series',    kind: 'link',    visible: true, hoverEnabled: true },
  { id: 'people',    label: 'People',       kind: 'link',    visible: true, hoverEnabled: true },
];

export const DEFAULT_FOOTER_LINKS = [
  {
    id: 'terms',
    label: 'Terms',
    mode: 'modal',
    url: '#terms',
    visible: true,
    modalTitle: 'Terms of Service',
    modalContent:
      'Welcome to Cinehub.\n\nBy accessing and browsing Cinehub, you agree to use our platform responsibly for personal, non-commercial entertainment discovery and streaming previews.\n\nAll catalog metadata, artwork, and stream routing links are provided on an as-is basis for rapid, low-bandwidth viewing across desktop and mobile devices.',
  },
  {
    id: 'privacy',
    label: 'Privacy',
    mode: 'modal',
    url: '#privacy',
    visible: true,
    modalTitle: 'Privacy Policy',
    modalContent:
      'Cinehub respects your privacy and minimizes data collection.\n\nYour Watchlist, Continue Watching progress, and Data Saver preferences are stored locally in your browser. Optional community review names and email addresses are never sold or displayed publicly when email privacy is selected.',
  },
  {
    id: 'proxy',
    label: 'Proxy Telemetry',
    mode: 'modal',
    url: '#proxy',
    visible: true,
    modalTitle: 'First-Party Stream Proxy Telemetry',
    modalContent:
      'Cinehub operates a lightweight first-party stream proxy to protect playback reliability when third-party CDNs or strict network filters block direct manifest delivery.\n\nNo personal browsing history or device fingerprints are logged by the proxy relay.',
  },
  {
    id: 'faq',
    label: 'FAQ',
    mode: 'modal',
    url: '#faq',
    visible: true,
    modalTitle: 'Frequently Asked Questions',
    modalContent:
      'How does Low-Data Mode work?\nLow-Data Mode switches posters to compact compressed WebP assets and prioritizes data-friendly playback settings.\n\nHow do I filter by Language or IMDb Rating?\nHover over Films, TV Series, or People in the top navbar on desktop to pick a language, or click any ★ IMDB badge to open the IMDb Rating Explorer.',
  },
  {
    id: 'admin',
    label: 'Admin CMS',
    mode: 'link',
    url: 'admin.html',
    visible: true,
    modalTitle: '',
    modalContent: '',
  },
];

export const SOCIAL_PLATFORMS = [
  {
    id: 'telegram',
    label: 'Telegram',
    color: '#229ED9',
    placeholder: 'https://t.me/yourchannel',
    inputType: 'url',
    svgPath: '<path d="M21.9 4.6 18.7 19.8c-.2 1-.9 1.3-1.8.8l-5-3.7-2.4 2.3c-.3.3-.5.5-1 .5l.4-5.1 9.3-8.4c.4-.4-.1-.6-.6-.2L6.1 13.3l-5-1.6c-1.1-.3-1.1-1.1.2-1.6L20.7 2.7c.9-.3 1.7.2 1.2 1.9Z" fill="currentColor"/>',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    color: '#25D366',
    placeholder: 'https://wa.me/1234567890',
    inputType: 'url',
    svgPath: '<path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.6 14.1c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-1.9-.1-.5-.2-1.1-.4-1.8-.7-3.2-1.4-5.2-4.6-5.4-4.8-.1-.2-1.3-1.7-1.3-3.3s.8-2.3 1.1-2.6c.3-.3.6-.4.8-.4h.6c.2 0 .5-.1.7.5.2.6.9 2.1 1 2.2.1.2.1.4 0 .6-.1.2-.2.3-.3.5l-.5.5c-.2.2-.3.4-.1.7.2.3.8 1.4 1.8 2.2 1.2 1.1 2.2 1.4 2.5 1.6.3.1.5.1.7-.1.2-.2.8-1 1-1.3.2-.3.5-.3.8-.2.3.1 2 .9 2.3 1.1.4.2.6.3.7.4.1.2.1.9-.1 1.6Z" fill="currentColor"/>',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    color: '#1877F2',
    placeholder: 'https://facebook.com/yourpage',
    inputType: 'url',
    svgPath: '<path d="M13.5 22v-8.8h3l.4-3.4h-3.4V7.6c0-1 .3-1.7 1.7-1.7h1.8V2.8c-.3 0-1.4-.1-2.6-.1-2.6 0-4.4 1.6-4.4 4.5v2.6H7v3.4h3V22h3.5Z" fill="currentColor"/>',
  },
  {
    id: 'youtube',
    label: 'YouTube',
    color: '#FF0000',
    placeholder: 'https://youtube.com/@yourchannel',
    inputType: 'url',
    svgPath: '<path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.7 12 4.7 12 4.7s-5.9 0-7.6.5a2.8 2.8 0 0 0-2 2C2 8.9 2 12 2 12s0 3.1.4 4.8a2.8 2.8 0 0 0 2 2c1.7.5 7.6.5 7.6.5s5.9 0 7.6-.5a2.8 2.8 0 0 0 2-2c.4-1.7.4-4.8.4-4.8s0-3.1-.4-4.8ZM10 15.2V8.8l5.5 3.2L10 15.2Z" fill="currentColor"/>',
  },
  {
    id: 'email',
    label: 'Email',
    color: '#EA4335',
    placeholder: 'contact@cinehub.com',
    inputType: 'email',
    svgPath: '<path d="M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm0 2v.4l8 5 8-5V7H4Zm0 10h16V9.7l-7.5 4.7a1 1 0 0 1-1 0L4 9.7V17Z" fill="currentColor"/>',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    color: '#E4405F',
    placeholder: 'https://instagram.com/yourhandle',
    inputType: 'url',
    svgPath: '<path d="M7.5 2h9A5.5 5.5 0 0 1 22 7.5v9a5.5 5.5 0 0 1-5.5 5.5h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2Zm0 2A3.5 3.5 0 0 0 4 7.5v9A3.5 3.5 0 0 0 7.5 20h9a3.5 3.5 0 0 0 3.5-3.5v-9A3.5 3.5 0 0 0 16.5 4h-9Zm9.8 1.5a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" fill="currentColor"/>',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    color: '#FE2C55',
    placeholder: 'https://tiktok.com/@yourhandle',
    inputType: 'url',
    svgPath: '<path d="M16.6 5.8A4.8 4.8 0 0 0 20 7.2v3.3a8 8 0 0 1-3.4-.9v6.2a5.8 5.8 0 1 1-5-5.7v3.4a2.5 2.5 0 1 0 1.7 2.4V2h3.3a4.8 4.8 0 0 0 0 3.8Z" fill="currentColor"/>',
  },
  {
    id: 'discord',
    label: 'Discord',
    color: '#5865F2',
    placeholder: 'https://discord.gg/yourserver',
    inputType: 'url',
    svgPath: '<path d="M19.3 5.3A15 15 0 0 0 15.5 4l-.5 1a14 14 0 0 0-6 0l-.5-1a15 15 0 0 0-3.8 1.3C2.3 8.9 1.6 12.4 2 15.9a15.2 15.2 0 0 0 4.6 2.3l1-1.6c-.6-.2-1.1-.5-1.6-.8l.4-.3a10.7 10.7 0 0 0 9.2 0l.4.3c-.5.3-1 .6-1.6.8l1 1.6a15.2 15.2 0 0 0 4.6-2.3c.5-4-.8-7.5-2.7-10.6ZM9.5 13.7c-.8 0-1.5-.8-1.5-1.7s.7-1.7 1.5-1.7 1.5.8 1.5 1.7-.7 1.7-1.5 1.7Zm5 0c-.8 0-1.5-.8-1.5-1.7s.7-1.7 1.5-1.7 1.5.8 1.5 1.7-.7 1.7-1.5 1.7Z" fill="currentColor"/>',
  },
  {
    id: 'x',
    label: 'X',
    color: '#94A3B8',
    placeholder: 'https://x.com/yourhandle',
    inputType: 'url',
    svgPath: '<path d="M18.2 3h3l-6.6 7.5L22.3 21h-6.1l-4.8-6.2L6 21H3l7-8L2.6 3H8.8l4.3 5.7L18.2 3Zm-1 16.2h1.7L7.8 4.7H6l11.2 14.5Z" fill="currentColor"/>',
  },
  {
    id: 'threads',
    label: 'Threads',
    color: '#E2E8F0',
    placeholder: 'https://threads.net/@yourhandle',
    inputType: 'url',
    svgPath: '<path d="M15.4 11.4c-.2-2.4-1.5-3.9-3.8-3.9-1.4 0-2.7.6-3.4 1.7l1.7 1.1c.4-.6 1-.9 1.7-.9 1 0 1.6.5 1.8 1.4-.9-.2-2-.2-3 0-2.1.4-3.4 1.7-3.2 3.5.1 1.8 1.5 3 3.4 2.9 1.6-.1 2.7-.8 3.2-2 .7.4 1.2 1 1.3 1.8.2 2-1.2 3.5-3.8 3.5-3.3 0-5.4-2.3-5.4-6s2.1-6 5.3-6c2.6 0 4.4 1.3 4.8 3.3l2-.5C18.5 6.8 15.9 5 12.2 5 7.8 5 4.8 8.2 4.8 13s3 8 7.5 8c4 0 6.2-2.3 5.9-5.5-.1-1.9-1.2-3.4-2.8-4.1Zm-3.6 4.1c-.9 0-1.6-.4-1.7-1.1-.1-.7.5-1.2 1.6-1.4.8-.1 1.6-.1 2.3.1-.2 1.5-1.1 2.4-2.2 2.4Z" fill="currentColor"/>',
  },
];

export const DEFAULT_SOCIAL_LINKS = [
  { id: 'telegram', platform: 'telegram', label: 'Telegram', url: 'https://t.me/cinehub' },
  { id: 'whatsapp', platform: 'whatsapp', label: 'WhatsApp', url: 'https://wa.me/1234567890' },
  { id: 'facebook', platform: 'facebook', label: 'Facebook', url: 'https://facebook.com/cinehub' },
];

export const CUSTOM_SOCIAL_SVG_PATH = '<path d="M10.6 13.4a5 5 0 0 0 7.07.54l2.83-2.83a5 5 0 0 0-7.07-7.07l-1.62 1.61" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><path d="M13.4 10.6a5 5 0 0 0-7.07-.54L3.5 12.89a5 5 0 0 0 7.07 7.07l1.61-1.61" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>';

export function buildSocialPlatformSvg(platformId, size = 16) {
  const cleanId = String(platformId || '').trim().toLowerCase();
  const def = SOCIAL_PLATFORMS.find((p) => p.id === cleanId);
  const pathMarkup = def ? def.svgPath : CUSTOM_SOCIAL_SVG_PATH;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" aria-hidden="true">${pathMarkup}</svg>`;
}

export const DEFAULT_MOBILE_HEADER_ELEMENTS = [
  { id: 'logo',      label: 'CINEHUB Logo', visible: true },
  { id: 'search',    label: 'Search Bar',   visible: true },
  { id: 'datamode',  label: 'Data Saver',   visible: true },
  { id: 'watchlist', label: 'Watchlist ♥',  visible: true },
];

export const DEFAULT_MOBILE_MOVIE_BLOCKS = [
  { id: 'specs',    label: 'Specs & Audio',         visible: true, offsetX: 0, offsetY: 0 },
  { id: 'cast',     label: 'Cast & Starring',       visible: true, offsetX: 0, offsetY: 0 },
  { id: 'episodes', label: 'Seasons & Episodes',    visible: true, offsetX: 0, offsetY: 0 },
  { id: 'downloads',label: 'Download Links',        visible: true, offsetX: 0, offsetY: 0 },
  { id: 'related',  label: 'You May Also Like',     visible: true, offsetX: 0, offsetY: 0 },
  { id: 'comments', label: 'Community Discussion',  visible: true, offsetX: 0, offsetY: 0 },
];

export const DEFAULT_MOBILE_MOVIE_HERO_ELEMENTS = [
  { id: 'rating',    label: '★ IMDB',     group: 'badge',  visible: true, offsetX: 0, offsetY: 0 },
  { id: 'type',      label: 'FEATURED',   group: 'badge',  visible: true, offsetX: 0, offsetY: 0 },
  { id: 'quality',   label: '4K UHD',     group: 'badge',  visible: true, offsetX: 0, offsetY: 0 },
  { id: 'year',      label: 'Year',       group: 'badge',  visible: true, offsetX: 0, offsetY: 0 },
  { id: 'duration',  label: 'Runtime',    group: 'badge',  visible: true, offsetX: 0, offsetY: 0 },
  { id: 'title',     label: 'Movie Title',group: 'block',  visible: true, offsetX: 0, offsetY: 0 },
  { id: 'genres',    label: 'Genres',     group: 'block',  visible: true, offsetX: 0, offsetY: 0 },
  { id: 'synopsis',  label: 'Synopsis',   group: 'block',  visible: true, offsetX: 0, offsetY: 0 },
  { id: 'watch',     label: '▶ Watch Now',group: 'action', visible: true, offsetX: 0, offsetY: 0 },
  { id: 'trailer',   label: '▶ Trailer',  group: 'action', visible: true, offsetX: 0, offsetY: 0 },
  { id: 'watchlist', label: '♡ Watchlist',group: 'action', visible: true, offsetX: 0, offsetY: 0 },
  { id: 'downloads', label: '💾 Downloads',group: 'action', visible: true, offsetX: 0, offsetY: 0 },
];

function clampOffset(val, limit = 160) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.max(-limit, Math.min(limit, Math.round(num)));
}

export function cloneDefaultMobileLayout() {
  return {
    showHomeHero: true,
    showHomeGenreBar: true,
    homeHeader: DEFAULT_MOBILE_HEADER_ELEMENTS.map((item) => ({ ...item, offsetX: 0, offsetY: 0 })),
    homeHeroElements: DEFAULT_HERO_ELEMENTS.map((item) => ({ ...item, offsetX: 0, offsetY: 0 })),
    homeRows: BUILTIN_HOME_ROWS.map((r) => ({
      id: r.id,
      title: r.title,
      type: r.type,
      key: r.key,
      visible: true,
      offsetX: 0,
      offsetY: 0,
    })),
    movieHeroElements: DEFAULT_MOBILE_MOVIE_HERO_ELEMENTS.map((item) => ({ ...item })),
    movieBlocks: DEFAULT_MOBILE_MOVIE_BLOCKS.map((item) => ({ ...item })),
  };
}

export function normalizeHeroSpotlightConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawMode = String(src.mode || '').trim().toLowerCase();
  const mode = HERO_SPOTLIGHT_MODES.includes(rawMode) ? rawMode : DEFAULT_HERO_SPOTLIGHT.mode;

  const parsedMax = Number(src.maxItems);
  const maxItems = Number.isFinite(parsedMax)
    ? Math.max(1, Math.min(10, Math.round(parsedMax)))
    : DEFAULT_HERO_SPOTLIGHT.maxItems;

  const parsedInterval = Number(src.intervalSeconds);
  const intervalSeconds = Number.isFinite(parsedInterval)
    ? Math.max(3, Math.min(30, Math.round(parsedInterval)))
    : DEFAULT_HERO_SPOTLIGHT.intervalSeconds;

  const rawCat = String(src.categoryKey || '').trim();
  const categoryKey = HERO_SPOTLIGHT_CATEGORY_KEYS.includes(rawCat)
    ? rawCat
    : DEFAULT_HERO_SPOTLIGHT.categoryKey;

  const categoryValue = String(src.categoryValue ?? '')
    .replace(/\s*\(\d+\)\s*$/, '')
    .trim();

  const seenIds = new Set();
  const manualIds = [];
  (Array.isArray(src.manualIds) ? src.manualIds : []).forEach((id) => {
    const clean = String(id || '').trim();
    if (!clean || seenIds.has(clean)) return;
    seenIds.add(clean);
    manualIds.push(clean);
  });

  return {
    mode,
    maxItems,
    intervalSeconds,
    categoryKey,
    categoryValue,
    manualIds: manualIds.slice(0, 20),
  };
}

export const DEFAULT_WELCOME_POPUP = {
  enabled: false,
  version: 1,
  titlePrefix: 'WELCOME TO',
  titleHighlight: 'CINEHUB',
  icon: '🎬',
  messageHtml:
    'Enjoy ultra-fast, high-definition streaming with zero clutter. If a stream opens a mirror redirect or pop-up tab, simply press your **Browser Back Button** to return directly to **Cinehub**.',
  showGraphic: true,
  showProTip: true,
  proTipTitle: '💡 PRO TIP:',
  proTipText: 'Turn on Data Saver in the header anytime for instant GPU-lite scrolling & reduced bandwidth.',
  ctaText: 'I Understand (ENTER)',
  showNeverAgain: true,
  neverAgainLabel: "Don't show this again (Never show again)",
};

export function normalizeWelcomePopupConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const strOr = (val, fallback, maxLen = 600) => {
    if (val === undefined || val === null) return fallback;
    return String(val).trim().slice(0, maxLen) || fallback;
  };
  const numVer = Number(src.version);
  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : false,
    version: Number.isFinite(numVer) && numVer >= 1 ? Math.floor(numVer) : 1,
    titlePrefix: strOr(src.titlePrefix, DEFAULT_WELCOME_POPUP.titlePrefix, 60),
    titleHighlight: strOr(src.titleHighlight, DEFAULT_WELCOME_POPUP.titleHighlight, 60),
    icon: strOr(src.icon, DEFAULT_WELCOME_POPUP.icon, 16),
    messageHtml: strOr(src.messageHtml, DEFAULT_WELCOME_POPUP.messageHtml, 1200),
    showGraphic: src.showGraphic !== undefined ? Boolean(src.showGraphic) : true,
    showProTip: src.showProTip !== undefined ? Boolean(src.showProTip) : true,
    proTipTitle: strOr(src.proTipTitle, DEFAULT_WELCOME_POPUP.proTipTitle, 80),
    proTipText: strOr(src.proTipText, DEFAULT_WELCOME_POPUP.proTipText, 500),
    ctaText: strOr(src.ctaText, DEFAULT_WELCOME_POPUP.ctaText, 80),
    showNeverAgain: src.showNeverAgain !== undefined ? Boolean(src.showNeverAgain) : true,
    neverAgainLabel: strOr(src.neverAgainLabel, DEFAULT_WELCOME_POPUP.neverAgainLabel, 140),
  };
}

export function escapeWelcomeHtml(text = '') {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatWelcomeMessageHtml(raw = '') {
  const safe = escapeWelcomeHtml(raw);
  return safe
    .replace(/\*\*([^*]+)\*\*/g, '<span class="welcome-highlight">$1</span>')
    .replace(/\r?\n/g, '<br>');
}

export function cloneDefaultHomePageConfig() {
  return {
    showHero: true,
    showGenreBar: true,
    showFooter: true,
    adBlockWallEnabled: false,
    welcomePopup: { ...DEFAULT_WELCOME_POPUP },
    navbarElements: DEFAULT_NAVBAR_ELEMENTS.map((el) => ({ ...el, offsetX: 0, offsetY: 0 })),
    navLanguages: [],
    dismissedNavLanguages: [],
    heroElements: DEFAULT_HERO_ELEMENTS.map((el) => ({ ...el, offsetX: 0, offsetY: 0 })),
    heroSpotlight: { ...DEFAULT_HERO_SPOTLIGHT, manualIds: [] },
    genrePills: [],
    dismissedQuickFilters: [],
    genrePillOffsets: {},
    peoplePills: [],
    dismissedPeopleFilters: [],
    rows: BUILTIN_HOME_ROWS.map((r) => ({ ...r, offsetX: 0, offsetY: 0 })),
    socialLinks: DEFAULT_SOCIAL_LINKS.map((s) => ({ ...s })),
    footerLinks: DEFAULT_FOOTER_LINKS.map((f) => ({ ...f, offsetX: 0, offsetY: 0 })),
    mobileLayout: cloneDefaultMobileLayout(),
  };
}

export function normalizeHomePageConfig(raw) {
  const defaults = cloneDefaultHomePageConfig();
  if (!raw || typeof raw !== 'object') return defaults;

  const showHero = raw.showHero !== undefined ? Boolean(raw.showHero) : true;
  const showGenreBar = raw.showGenreBar !== undefined ? Boolean(raw.showGenreBar) : true;
  const showFooter = raw.showFooter !== undefined ? Boolean(raw.showFooter) : true;
  const adBlockWallEnabled = raw.adBlockWallEnabled !== undefined ? Boolean(raw.adBlockWallEnabled) : false;

  // -1. Top Navbar Elements (order, visibility, language hover toggles, micro-offsets)
  let navbarElements = defaults.navbarElements;
  if (Array.isArray(raw.navbarElements)) {
    const defMap = new Map(DEFAULT_NAVBAR_ELEMENTS.map((el) => [el.id, el]));
    const seen = new Set();
    const next = [];
    raw.navbarElements.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const id = String(item.id || '').trim();
      const def = defMap.get(id);
      if (!def || seen.has(id)) return;
      seen.add(id);
      next.push({
        id: def.id,
        label: def.label,
        kind: def.kind,
        visible: item.visible !== undefined ? Boolean(item.visible) : true,
        hoverEnabled: def.kind === 'link'
          ? (item.hoverEnabled !== undefined ? Boolean(item.hoverEnabled) : def.hoverEnabled)
          : false,
        offsetX: clampOffset(item.offsetX, 160),
        offsetY: 0,
      });
    });
    DEFAULT_NAVBAR_ELEMENTS.forEach((def) => {
      if (!seen.has(def.id)) {
        next.push({ ...def, offsetX: 0, offsetY: 0 });
      }
    });
    navbarElements = next;
  }

  // -0.5. Hover Card Languages (managed in Admin Top Navigation Bar + DB auto-fill up to 9)
  const dedupeLowerStrings = (arr) => {
    const seen = new Set();
    const out = [];
    (Array.isArray(arr) ? arr : []).forEach((item) => {
      const clean = String(item || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    });
    return out;
  };

  let navLanguages = dedupeLowerStrings(raw.navLanguages).slice(0, NAV_LANGUAGE_SLOT_LIMIT);
  let dismissedNavLanguages = dedupeLowerStrings(raw.dismissedNavLanguages).map((x) => x.toLowerCase());

  // 0. Hero Spotlight Elements (order, visibility & micro-offsets)
  let heroElements = defaults.heroElements;
  if (Array.isArray(raw.heroElements)) {
    const defMap = new Map(DEFAULT_HERO_ELEMENTS.map((el) => [el.id, el]));
    const seen = new Set();
    const next = [];
    raw.heroElements.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const id = String(item.id || '').trim();
      const def = defMap.get(id);
      if (!def || seen.has(id)) return;
      seen.add(id);
      next.push({
        id: def.id,
        label: def.label,
        group: def.group,
        visible: item.visible !== undefined ? Boolean(item.visible) : true,
        offsetX: clampOffset(item.offsetX, 160),
        offsetY: def.group === 'block' ? clampOffset(item.offsetY, 80) : 0,
      });
    });
    DEFAULT_HERO_ELEMENTS.forEach((def) => {
      if (!seen.has(def.id)) {
        const entry = { ...def, offsetX: 0, offsetY: 0 };
        if (def.id === 'trailer') {
          const watchIdx = next.findIndex((el) => el.id === 'watch');
          if (watchIdx >= 0) {
            next.splice(watchIdx + 1, 0, entry);
            return;
          }
        }
        next.push(entry);
      }
    });
    heroElements = next;
  }

  // 1. Typed 6-Category Quick-Filter Pills + Dismissed List + Micro-Offsets
  let genrePills = [];
  if (Array.isArray(raw.genrePills)) {
    const seen = new Set();
    raw.genrePills.forEach((rawPill) => {
      const norm = normalizeQuickFilterPill(rawPill);
      if (!norm) return;
      const key = quickFilterPillKey(norm);
      if (!seen.has(key)) {
        seen.add(key);
        genrePills.push(norm);
      }
    });
    genrePills = genrePills.slice(0, QUICK_FILTER_SLOT_LIMIT);
  }
  const dismissedQuickFilters = Array.from(
    new Set(
      (Array.isArray(raw.dismissedQuickFilters) ? raw.dismissedQuickFilters : [])
        .map((s) => String(s || '').trim().toLowerCase())
        .filter((s) => s.includes(':'))
    )
  );

  const genrePillOffsets = {};
  if (raw.genrePillOffsets && typeof raw.genrePillOffsets === 'object') {
    genrePills.forEach((pill) => {
      const pillKey = quickFilterPillKey(pill);
      const entry = raw.genrePillOffsets[pillKey] || raw.genrePillOffsets[pill.label];
      if (entry && typeof entry === 'object') {
        const ox = clampOffset(entry.offsetX, 120);
        const oy = 0;
        if (ox !== 0) {
          genrePillOffsets[pillKey] = { offsetX: ox, offsetY: oy };
        }
      }
    });
  }

  // 2. People Filter Pills + Dismissed List (Built-in "All Stars" prepended in UI)
  let peoplePills = [];
  if (Array.isArray(raw.peoplePills)) {
    const seen = new Set();
    raw.peoplePills.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const label = String(item.label || '').trim();
      const filter = String(item.filter || '').trim();
      if (!label || !filter || filter.toLowerCase() === 'all') return;
      const key = filter.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        peoplePills.push({ label, filter });
      }
    });
    peoplePills = peoplePills.slice(0, PEOPLE_FILTER_SLOT_LIMIT);
  }
  const dismissedPeopleFilters = Array.from(
    new Set(
      (Array.isArray(raw.dismissedPeopleFilters) ? raw.dismissedPeopleFilters : [])
        .map((s) => String(s || '').trim().toLowerCase())
        .filter((s) => s && s !== 'all')
    )
  );

  // 3. Rows stack
  let rows = defaults.rows;
  if (Array.isArray(raw.rows)) {
    rows = raw.rows
      .filter((r) => r && typeof r === 'object')
      .map((r, idx) => {
        const type = String(r.type || 'builtin').trim().toLowerCase();
        const key = String(r.key || r.value || r.id || `row-${idx}`).trim();
        const value = String(r.value || r.key || '').trim();
        const builtinDef = BUILTIN_HOME_ROWS.find((b) => b.key === key || b.id === r.id);

        const ox = clampOffset(r.offsetX, 120);
        const oy = clampOffset(r.offsetY, 60);

        if (type === 'all' || key === 'all') {
          return {
            id: String(r.id || 'all'),
            type: 'all',
            key: 'all',
            value: 'all',
            title: String(r.title || 'All').trim() || 'All',
            subtitle: String(r.subtitle || builtinDef?.subtitle || 'Complete catalog — newest releases first').trim(),
            offsetX: ox,
            offsetY: oy,
          };
        }

        if (builtinDef && (type === 'builtin' || !type)) {
          return {
            id: String(r.id || builtinDef.id),
            type: 'builtin',
            key: builtinDef.key,
            value: builtinDef.value,
            title: String(r.title || builtinDef.title).trim(),
            subtitle: String(r.subtitle ?? builtinDef.subtitle).trim(),
            offsetX: ox,
            offsetY: oy,
          };
        }

        const safeType = ['genre', 'industry', 'builtin'].includes(type) ? type : 'genre';
        const title = String(r.title || value || key).trim();
        return {
          id: String(r.id || `${safeType}:${value.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${idx}`),
          type: safeType,
          key: key || value,
          value: value || title,
          title,
          subtitle: String(r.subtitle || (safeType === 'industry' ? `Top picks in ${title}` : `Top ${title} highlights`)).trim(),
          offsetX: ox,
          offsetY: oy,
        };
      });
  }

  // 3.5. Social Media & Email Contact Buttons (opposite Continue Watching + custom platforms)
  const platformMap = new Map(SOCIAL_PLATFORMS.map((p) => [p.id, p]));
  let socialLinks = defaults.socialLinks;
  if (Array.isArray(raw.socialLinks)) {
    const seenSocial = new Set();
    socialLinks = [];
    raw.socialLinks.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const rawPlat = String(item.platform || item.id || '').trim().toLowerCase();
      const def = platformMap.get(rawPlat);
      const isCustom = !def && Boolean(String(item.label || '').trim());
      if (!def && !isCustom) return;

      const id = def ? def.id : String(item.id || `custom-${idx + 1}-${Date.now()}`).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
      const platform = def ? def.id : 'custom';
      const dedupeKey = def ? def.id : id;
      if (!dedupeKey || seenSocial.has(dedupeKey)) return;
      seenSocial.add(dedupeKey);

      const label = String(item.label || def?.label || 'Link').trim().slice(0, 24) || 'Link';
      let url = String(item.url || '').trim();
      const rawColor = String(item.color || def?.color || '#fb9202').trim();
      const safeColor = /^#[0-9a-f]{3,8}$/i.test(rawColor) ? rawColor : (def?.color || '#fb9202');

      if (platform === 'email' && url && !url.startsWith('mailto:') && url.includes('@')) {
        url = `mailto:${url}`;
      }
      socialLinks.push({
        id,
        platform,
        label,
        color: safeColor,
        url: url || (platform === 'email' ? `mailto:${def.placeholder}` : (def?.placeholder || 'https://')),
      });
    });
  }

  // 4. Footer Links (order, visibility, inline rename, modal content / URL — Admin CMS is always URL link mode)
  let footerLinks = defaults.footerLinks;
  if (Array.isArray(raw.footerLinks)) {
    const defMap = new Map(DEFAULT_FOOTER_LINKS.map((f) => [f.id, f]));
    const seen = new Set();
    const next = [];
    raw.footerLinks.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const rawId = String(item.id || `footer-${idx}`).trim() || `footer-${idx}`;
      if (seen.has(rawId)) return;
      seen.add(rawId);
      const def = defMap.get(rawId);
      const isAdminItem = rawId.toLowerCase() === 'admin';
      const label = String(item.label || def?.label || 'Link').trim() || 'Link';
      const mode = isAdminItem ? 'link' : (String(item.mode || def?.mode || 'modal').toLowerCase() === 'link' ? 'link' : 'modal');
      const url = String(item.url ?? def?.url ?? (isAdminItem ? 'admin.html' : `#${rawId}`)).trim() || (isAdminItem ? 'admin.html' : `#${rawId}`);
      const visible = item.visible !== undefined ? Boolean(item.visible) : true;
      const modalTitle = isAdminItem ? '' : String(item.modalTitle ?? def?.modalTitle ?? label).trim();
      const modalContent = isAdminItem ? '' : String(item.modalContent ?? def?.modalContent ?? '');
      const offsetX = clampOffset(item.offsetX, 120);
      const offsetY = 0;
      next.push({ id: rawId, label, mode, url, visible, modalTitle, modalContent, offsetX, offsetY });
    });
    footerLinks = next;
  }

  // 5. Mobile Phone UI Layout Overrides (Home Page Mobile + Movie/Details Mobile)
  const rawMobile = raw.mobileLayout && typeof raw.mobileLayout === 'object' ? raw.mobileLayout : {};
  const defaultMobile = cloneDefaultMobileLayout();

  let homeHeader = defaultMobile.homeHeader;
  if (Array.isArray(rawMobile.homeHeader)) {
    const defMap = new Map(DEFAULT_MOBILE_HEADER_ELEMENTS.map((el) => [el.id, el]));
    const seen = new Set();
    const next = [];
    rawMobile.homeHeader.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const id = String(item.id || '').trim();
      const def = defMap.get(id);
      if (!def || seen.has(id)) return;
      seen.add(id);
      next.push({
        id: def.id,
        label: def.label,
        visible: item.visible !== undefined ? Boolean(item.visible) : true,
        offsetX: clampOffset(item.offsetX, 120),
        offsetY: 0,
      });
    });
    DEFAULT_MOBILE_HEADER_ELEMENTS.forEach((def) => {
      if (!seen.has(def.id)) next.push({ ...def, offsetX: 0, offsetY: 0 });
    });
    homeHeader = next;
  }

  let homeHeroElements = DEFAULT_HERO_ELEMENTS.map((el) => ({ ...el, offsetX: 0, offsetY: 0 }));
  if (Array.isArray(rawMobile.homeHeroElements)) {
    const defMap = new Map(DEFAULT_HERO_ELEMENTS.map((el) => [el.id, el]));
    const seen = new Set();
    const next = [];
    rawMobile.homeHeroElements.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const id = String(item.id || '').trim();
      const def = defMap.get(id);
      if (!def || seen.has(id)) return;
      seen.add(id);
      next.push({
        id: def.id,
        label: def.label,
        group: def.group,
        visible: item.visible !== undefined ? Boolean(item.visible) : true,
        offsetX: clampOffset(item.offsetX, 120),
        offsetY: clampOffset(item.offsetY, 60),
      });
    });
    DEFAULT_HERO_ELEMENTS.forEach((def) => {
      if (!seen.has(def.id)) {
        const entry = { ...def, offsetX: 0, offsetY: 0 };
        if (def.id === 'trailer') {
          const watchIdx = next.findIndex((el) => el.id === 'watch');
          if (watchIdx >= 0) {
            next.splice(watchIdx + 1, 0, entry);
            return;
          }
        }
        next.push(entry);
      }
    });
    homeHeroElements = next;
  }

  // Sync mobile rows against desktop rows so any newly added desktop row appears on mobile too
  const desktopRowsById = new Map(rows.map((r) => [r.id, r]));
  const rawMobileRows = Array.isArray(rawMobile.homeRows) ? rawMobile.homeRows : [];
  const seenRowIds = new Set();
  const homeRows = [];
  rawMobileRows.forEach((mr) => {
    if (!mr || typeof mr !== 'object') return;
    const id = String(mr.id || '').trim();
    const matched = desktopRowsById.get(id);
    if (!matched || seenRowIds.has(id)) return;
    seenRowIds.add(id);
    homeRows.push({
      id: matched.id,
      title: matched.title,
      type: matched.type,
      key: matched.key,
      visible: mr.visible !== undefined ? Boolean(mr.visible) : true,
      offsetX: clampOffset(mr.offsetX, 120),
      offsetY: clampOffset(mr.offsetY, 60),
    });
  });
  rows.forEach((r) => {
    if (!seenRowIds.has(r.id)) {
      homeRows.push({
        id: r.id,
        title: r.title,
        type: r.type,
        key: r.key,
        visible: true,
        offsetX: 0,
        offsetY: 0,
      });
    }
  });

  let movieHeroElements = defaultMobile.movieHeroElements;
  if (Array.isArray(rawMobile.movieHeroElements)) {
    const defMap = new Map(DEFAULT_MOBILE_MOVIE_HERO_ELEMENTS.map((el) => [el.id, el]));
    const seen = new Set();
    const next = [];
    rawMobile.movieHeroElements.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const id = String(item.id || '').trim();
      const def = defMap.get(id);
      if (!def || seen.has(id)) return;
      seen.add(id);
      next.push({
        id: def.id,
        label: def.label,
        group: def.group,
        visible: item.visible !== undefined ? Boolean(item.visible) : true,
        offsetX: clampOffset(item.offsetX, 120),
        offsetY: clampOffset(item.offsetY, 60),
      });
    });
    DEFAULT_MOBILE_MOVIE_HERO_ELEMENTS.forEach((def) => {
      if (!seen.has(def.id)) next.push({ ...def });
    });
    movieHeroElements = next;
  }

  let movieBlocks = defaultMobile.movieBlocks;
  if (Array.isArray(rawMobile.movieBlocks)) {
    const defMap = new Map(DEFAULT_MOBILE_MOVIE_BLOCKS.map((el) => [el.id, el]));
    const seen = new Set();
    const next = [];
    rawMobile.movieBlocks.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const id = String(item.id || '').trim();
      const def = defMap.get(id);
      if (!def || seen.has(id)) return;
      seen.add(id);
      next.push({
        id: def.id,
        label: def.label,
        visible: item.visible !== undefined ? Boolean(item.visible) : true,
        offsetX: clampOffset(item.offsetX, 120),
        offsetY: clampOffset(item.offsetY, 60),
      });
    });
    DEFAULT_MOBILE_MOVIE_BLOCKS.forEach((def) => {
      if (!seen.has(def.id)) next.push({ ...def });
    });
    movieBlocks = next;
  }

  const mobileLayout = {
    showHomeHero: rawMobile.showHomeHero !== undefined ? Boolean(rawMobile.showHomeHero) : true,
    showHomeGenreBar: rawMobile.showHomeGenreBar !== undefined ? Boolean(rawMobile.showHomeGenreBar) : true,
    homeHeader,
    homeHeroElements,
    homeRows,
    movieHeroElements,
    movieBlocks,
  };

  const heroSpotlight = normalizeHeroSpotlightConfig(raw.heroSpotlight);
  const welcomePopup = normalizeWelcomePopupConfig(raw.welcomePopup);

  return {
    showHero,
    showGenreBar,
    showFooter,
    adBlockWallEnabled,
    welcomePopup,
    navbarElements,
    navLanguages,
    dismissedNavLanguages,
    heroElements,
    heroSpotlight,
    genrePills,
    dismissedQuickFilters,
    genrePillOffsets,
    peoplePills,
    dismissedPeopleFilters,
    rows,
    socialLinks,
    footerLinks,
    mobileLayout,
  };
}

/**
 * Smart slot-limited Auto-Fill engine shared by Backend & Admin CMS.
 * Automatically fills open slots across:
 * 1) 6-Category Quick-Filter Bar (max 7 pills besides "All")
 * 2) Top Nav Hover Languages (max 9 languages)
 * 3) Find Your Favorite Person Filter Bar (max 7 pills besides "All Stars")
 * Respects manually dismissed items and never overflows slot caps.
 */
export function autoFillHomePageConfig(config, movies = [], people = []) {
  const next = normalizeHomePageConfig(config);
  let changed = false;

  const moviePools = collectCatalogFilterPools(movies);
  const peoplePools = collectPeoplePools(people);

  // 1. Quick-Filter Pills (round-robin across all 8 categories for balanced discovery)
  if (next.genrePills.length < QUICK_FILTER_SLOT_LIMIT) {
    const existingKeys = new Set(next.genrePills.map(quickFilterPillKey));
    const dismissedKeys = new Set(next.dismissedQuickFilters || []);
    const categoryOrder = ['storyGenre', 'filmIndustry', 'language', 'releaseYear', 'subGenre', 'formatMedium', 'productionScale', 'ageRating'];
    const queues = categoryOrder.map((cat) =>
      (moviePools.ranked?.[cat] || []).map((entry) => ({
        category: cat,
        value: entry.value,
        label: entry.value,
      }))
    );

    let progress = true;
    while (next.genrePills.length < QUICK_FILTER_SLOT_LIMIT && progress) {
      progress = false;
      for (const queue of queues) {
        if (next.genrePills.length >= QUICK_FILTER_SLOT_LIMIT) break;
        while (queue.length) {
          const cand = queue.shift();
          const key = quickFilterPillKey(cand);
          if (!key || existingKeys.has(key) || dismissedKeys.has(key)) continue;
          existingKeys.add(key);
          next.genrePills.push(cand);
          changed = true;
          progress = true;
          break;
        }
      }
    }
  }

  // 2. Nav Languages (combined frequency across published movies + people)
  if (next.navLanguages.length < NAV_LANGUAGE_SLOT_LIMIT) {
    const existingLangs = new Set(next.navLanguages.map((l) => l.toLowerCase()));
    const dismissedLangs = new Set(next.dismissedNavLanguages || []);
    const langCounts = new Map();

    const bumpLang = (lang, amount = 1) => {
      const clean = String(lang || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      const prev = langCounts.get(key);
      if (prev) prev.count += amount;
      else langCounts.set(key, { value: clean, count: amount });
    };

    (Array.isArray(movies) ? movies : []).forEach((m) => {
      splitLanguageTokens(m?.language).forEach((tok) => bumpLang(tok, 1));
    });
    (Array.isArray(people) ? people : []).forEach((p) => {
      splitLanguageTokens(p?.language).forEach((tok) => bumpLang(tok, 1));
    });

    const sortedLangs = Array.from(langCounts.values()).sort(
      (a, b) => (b.count - a.count) || a.value.localeCompare(b.value)
    );
    for (const item of sortedLangs) {
      if (next.navLanguages.length >= NAV_LANGUAGE_SLOT_LIMIT) break;
      const key = item.value.toLowerCase();
      if (existingLangs.has(key) || dismissedLangs.has(key)) continue;
      existingLangs.add(key);
      next.navLanguages.push(item.value);
      changed = true;
    }
  }

  // 3. People Filter Pills (interleave DB roles & industries by popularity)
  if (next.peoplePills.length < PEOPLE_FILTER_SLOT_LIMIT) {
    const existingPpl = new Set(next.peoplePills.map((p) => p.filter.toLowerCase()));
    const dismissedPpl = new Set(next.dismissedPeopleFilters || []);
    const queues = [
      (peoplePools.rankedRoles || []).map((r) => ({ label: r.label, filter: r.filter })),
      (peoplePools.rankedIndustries || []).map((i) => ({ label: i.label, filter: i.filter })),
    ];

    let progress = true;
    while (next.peoplePills.length < PEOPLE_FILTER_SLOT_LIMIT && progress) {
      progress = false;
      for (const queue of queues) {
        if (next.peoplePills.length >= PEOPLE_FILTER_SLOT_LIMIT) break;
        while (queue.length) {
          const cand = queue.shift();
          const key = cand.filter.toLowerCase();
          if (existingPpl.has(key) || dismissedPpl.has(key)) continue;
          existingPpl.add(key);
          next.peoplePills.push(cand);
          changed = true;
          progress = true;
          break;
        }
      }
    }
  }

  return { config: next, changed };
}

/**
 * Deduplicates catalog items strictly by identity and sorts newest/recently updated first
 * for the unified "All" catalog grid.
 */
export function getUniqueSortedAllCatalog(movies = []) {
  const list = Array.isArray(movies) ? movies : [];
  const seen = new Set();
  const unique = [];

  list.forEach((m, idx) => {
    if (!m) return;
    const key = String(m._id || m.id || m.slug || m.title || '').trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    const ts = new Date(m.updatedAt || m.createdAt || 0).getTime();
    unique.push({
      movie: m,
      ts: Number.isNaN(ts) ? 0 : ts,
      year: Number(m.year) || 0,
      idx,
    });
  });

  unique.sort((a, b) => {
    if (b.ts !== a.ts) return b.ts - a.ts;
    if (b.year !== a.year) return b.year - a.year;
    return b.idx - a.idx;
  });

  return unique.map((u) => u.movie);
}

function movieHasCategoryValue(movie, categoryKey) {
  if (!movie) return false;
  const tax = inferMovieTaxonomy(movie, { preserveManual: true });
  switch (categoryKey) {
    case 'storyGenre':
      return (tax.genres || []).some((v) => String(v || '').trim());
    case 'formatMedium':
      return (tax.formatMedium || []).some((v) => String(v || '').trim());
    case 'filmIndustry':
      return Boolean(String(tax.filmIndustry || '').trim());
    case 'ageRating':
      return Boolean(String(tax.audienceRating || '').trim());
    case 'productionScale':
      return (tax.productionScale || []).some((v) => String(v || '').trim());
    case 'subGenre':
      return (tax.subGenres || []).some((v) => String(v || '').trim());
    case 'language':
      return splitLanguageTokens(movie.language).length > 0;
    case 'releaseYear':
      return Boolean(Number(movie.year) > 0);
    default:
      return false;
  }
}

function scoreSpotlightTrendingMovie(movie) {
  if (Number(movie?.trendingScore) > 0) return Number(movie.trendingScore);
  const views = Number(movie?.views || 0) * 10;
  const rating = (parseFloat(movie?.rating) || 0) * 2;
  const featured = movie?.isFeatured ? 8 : 0;
  const recentYear = Number(movie?.year) >= 2023 ? 5 : 0;
  return views + rating + featured + recentYear;
}

/**
 * Resolves the Hero Spotlight carousel items according to heroSpotlight config,
 * with automatic graceful fallback to newest uploads when manual/category yields 0 titles.
 */
export function resolveHeroSpotlightMovies(movies = [], configOrSpotlight = null) {
  const hsRaw = configOrSpotlight && typeof configOrSpotlight === 'object' && 'heroSpotlight' in configOrSpotlight
    ? configOrSpotlight.heroSpotlight
    : configOrSpotlight;
  const hs = normalizeHeroSpotlightConfig(hsRaw);

  const newestFirst = getUniqueSortedAllCatalog(movies);
  if (!newestFirst.length) {
    return { items: [], modeUsed: hs.mode, fallbackReason: '' };
  }

  if (hs.mode === 'manual') {
    const byId = new Map();
    newestFirst.forEach((m) => {
      [m._id, m.id, m.slug].forEach((k) => {
        const clean = String(k || '').trim();
        if (clean && !byId.has(clean)) byId.set(clean, m);
      });
    });

    const picked = [];
    const seen = new Set();
    hs.manualIds.forEach((id) => {
      const matched = byId.get(String(id || '').trim());
      if (!matched) return;
      const canon = String(matched._id || matched.id || matched.slug || '').trim();
      if (!canon || seen.has(canon)) return;
      seen.add(canon);
      picked.push(matched);
    });

    if (picked.length > 0) {
      return { items: picked.slice(0, hs.maxItems), modeUsed: 'manual', fallbackReason: '' };
    }
    return {
      items: newestFirst.slice(0, hs.maxItems),
      modeUsed: 'automatic',
      fallbackReason: 'empty-manual',
    };
  }

  if (hs.mode === 'trending') {
    const sortedTrending = [...newestFirst].sort((a, b) => {
      const sDiff = scoreSpotlightTrendingMovie(b) - scoreSpotlightTrendingMovie(a);
      if (sDiff !== 0) return sDiff;
      return (Number(b.views || 0) - Number(a.views || 0)) || ((parseFloat(b.rating) || 0) - (parseFloat(a.rating) || 0));
    });
    return {
      items: sortedTrending.slice(0, hs.maxItems),
      modeUsed: 'trending',
      fallbackReason: '',
    };
  }

  if (hs.mode === 'category') {
    const matched = newestFirst.filter((m) => (
      hs.categoryValue
        ? movieMatchesQuickFilter(m, { category: hs.categoryKey, value: hs.categoryValue })
        : movieHasCategoryValue(m, hs.categoryKey)
    ));
    if (matched.length > 0) {
      return {
        items: matched.slice(0, hs.maxItems),
        modeUsed: 'category',
        fallbackReason: '',
      };
    }
    return {
      items: newestFirst.slice(0, hs.maxItems),
      modeUsed: 'automatic',
      fallbackReason: 'empty-category',
    };
  }

  return {
    items: newestFirst.slice(0, hs.maxItems),
    modeUsed: 'automatic',
    fallbackReason: '',
  };
}
