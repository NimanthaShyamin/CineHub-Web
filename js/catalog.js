/**
 * Cinehub Movie Catalog Dataset & Dynamic API Fetcher
 * Rules 1, 2, 3, 5 & 6 Compliant
 * Curated real cinema blockbusters fallback + live Express/MongoDB fetcher.
 */

import { inferMovieTaxonomy, computeStreamQualityInfo, normalizeAudienceRatingValue } from './taxonomy.js';

// Multi-port / Live Server fallback
const API_BASE = (typeof window !== 'undefined' && (window.location.protocol === 'file:' || (window.location.port && window.location.port !== '5000')))
  ? 'http://localhost:5000'
  : '';

// Ultra-lightweight inline SVG data URI placeholder for Low Data Mode (< 200 bytes)
export const LOW_DATA_POSTER_PLACEHOLDER =
  'data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20300%20450%22%20width%3D%22300%22%20height%3D%22450%22%3E%3Crect%20width%3D%22300%22%20height%3D%22450%22%20fill%3D%22%23121622%22%2F%3E%3Ctext%20x%3D%2250%25%22%20y%3D%2250%25%22%20dominant-baseline%3D%22middle%22%20text-anchor%3D%22middle%22%20fill%3D%22%23fb9202%22%20font-family%3D%22sans-serif%22%20font-size%3D%2214%22%20font-weight%3D%22600%22%3ECINEHUB%20%5BLOW%20DATA%5D%3C%2Ftext%3E%3C%2Fsvg%3E';

export const CATALOG_SNAPSHOT_KEY = 'cinehub_catalog_snapshot_v1';

/**
 * Generates a bandwidth-efficient low-resolution variant of a 16:9 backdrop
 * while preserving the EXACT same framing and aspect ratio (never swaps with a portrait poster).
 * @param {string} url
 * @returns {string}
 */
export function getLowResBackdrop(url) {
  if (!url || typeof url !== 'string') return '';
  const str = url.trim();
  if (str.includes('images/M/')) {
    if (/_V1_UX\d+_/i.test(str)) return str.replace(/_V1_UX\d+_/i, '_V1_UX600_');
    if (/_V1_SX\d+_/i.test(str)) return str.replace(/_V1_SX\d+_/i, '_V1_SX600_');
    if (/_V1_FMjpg_UX\d+_/i.test(str)) return str.replace(/_V1_FMjpg_UX\d+_/i, '_V1_FMjpg_UX600_');
    if (str.includes('._V1_')) return str.replace(/\._V1_.*?\.(jpg|jpeg|png|webp)$/i, '._V1_UX600_.$1');
  }
  if (str.includes('image.tmdb.org/t/p/')) {
    return str.replace(/\/t\/p\/(original|w1280|w780|w500)\//i, '/t/p/w300/');
  }
  if (str.includes('tvmaze.com/uploads/images/')) {
    return str.replace(/\/original_untouched\//i, '/medium_landscape/');
  }
  return str;
}

/**
 * Generates a bandwidth-efficient low-resolution variant of a 2:3 poster
 * while preserving the EXACT same framing and aspect ratio.
 * @param {string} normalUrl
 * @param {string} [lowUrl]
 * @returns {string}
 */
export function getLowResPoster(normalUrl, lowUrl) {
  const target = (lowUrl && !lowUrl.startsWith('data:image/svg')) ? lowUrl.trim() : (normalUrl ? normalUrl.trim() : '');
  if (!target) return LOW_DATA_POSTER_PLACEHOLDER;

  // If already genuinely low resolution, keep it
  if (/_V1_UX1[0-9]{2}_/i.test(target) || /_V1_UY2[0-9]{2}_/i.test(target) || /\/w185\//i.test(target) || /\/medium_portrait\//i.test(target)) {
    return target;
  }

  if (target.includes('images/M/')) {
    if (/_V1_UX\d+_/i.test(target)) return target.replace(/_V1_UX\d+_/i, '_V1_UX180_');
    if (/_V1_UY\d+_/i.test(target)) return target.replace(/_V1_UY\d+_/i, '_V1_UY260_');
    if (/_V1_SX\d+_/i.test(target)) return target.replace(/_V1_SX\d+_/i, '_V1_SX180_');
    if (target.includes('._V1_')) return target.replace(/\._V1_.*?\.(jpg|jpeg|png|webp)$/i, '._V1_UX180_.$1');
  }
  if (target.includes('image.tmdb.org/t/p/')) {
    return target.replace(/\/t\/p\/(original|w500|w342|w780)\//i, '/t/p/w185/');
  }
  if (target.includes('tvmaze.com/uploads/images/')) {
    return target.replace(/\/original_untouched\//i, '/medium_portrait/');
  }
  return target;
}

/**
 * Returns canonical normal + low-res poster pair so every UI surface derives
 * identical URLs for the same movie title.
 */
export function getCanonicalPosterPair(movie) {
  const posterNormal = String(movie?.posterNormal || '').trim() || LOW_DATA_POSTER_PLACEHOLDER;
  const posterLow = String(movie?.posterLow || '').trim() || getLowResPoster(posterNormal, '');
  return { posterNormal, posterLow };
}

/**
 * Returns the single canonical poster URL string for a movie across all rails & search.
 */
export function getCanonicalMoviePoster(movie, isLowData = false) {
  const { posterNormal, posterLow } = getCanonicalPosterPair(movie);
  return isLowData ? posterLow : posterNormal;
}

export function getCachedCatalogSnapshot() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const rawStr = localStorage.getItem(CATALOG_SNAPSHOT_KEY);
    if (!rawStr) return null;
    const parsed = JSON.parse(rawStr);
    const rawList = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.data) ? parsed.data : null);
    if (!rawList) return null;
    const movies = rawList.map(normalizeMovie).filter(Boolean);
    if (!_catalogFetchState.resolved) {
      _activeCatalog = movies;
    }
    return {
      movies,
      ok: Boolean(Array.isArray(parsed) ? movies.length > 0 : parsed?.ok),
      updatedAt: Number(parsed?.updatedAt || 0),
    };
  } catch {
    return null;
  }
}

function saveCatalogSnapshot(rawMovies) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      CATALOG_SNAPSHOT_KEY,
      JSON.stringify({ updatedAt: Date.now(), ok: true, data: rawMovies })
    );
  } catch {
    // Ignore localStorage quota/private mode errors cleanly
  }
}

export const MOVIES_CATALOG = [];

// ─── Live Catalog State (updated by fetchMoviesCatalog) ─────────────────────
let _activeCatalog = [...MOVIES_CATALOG];
let _catalogFetchState = { resolved: false, ok: false, count: 0 };

/**
 * Returns the currently active catalog (live API data or static fallback).
 * @returns {Array<Object>}
 */
export function getActiveCatalog() {
  return _activeCatalog;
}

/**
 * Returns whether the live catalog fetch has resolved and succeeded.
 */
export function getCatalogFetchState() {
  return { ..._catalogFetchState };
}

/**
 * Deduplicates cast entries by actor name (case-insensitive) and merges
 * distinct character names cleanly (e.g. "Dr. Harrison Wells / Earth-2").
 */
export function dedupeCastEntries(rawCast) {
  const arr = Array.isArray(rawCast) ? rawCast : (rawCast ? [rawCast] : []);
  const byActor = new Map();

  for (const item of arr) {
    const isObj = typeof item === 'object' && item !== null;
    const rawName = isObj ? item.name : item;
    const name = rawName ? String(rawName).trim() : '';
    if (!name || name.toUpperCase() === 'N/A' || name === '[object Object]') continue;

    const key = name.toLowerCase();
    const character = isObj && item.character ? String(item.character).trim() : '';
    const profileUrl = isObj && item.profileUrl ? String(item.profileUrl).trim() : '';

    if (!byActor.has(key)) {
      byActor.set(key, {
        name,
        characters: character ? [character] : [],
        profileUrl,
        hadObject: isObj,
      });
    } else {
      const entry = byActor.get(key);
      if (profileUrl && !entry.profileUrl) entry.profileUrl = profileUrl;
      if (character) {
        const exists = entry.characters.some((c) => c.toLowerCase() === character.toLowerCase());
        if (!exists) entry.characters.push(character);
      }
      if (isObj) entry.hadObject = true;
    }
  }

  return Array.from(byActor.values()).map((entry) => {
    const combinedChar = entry.characters.join(' / ');
    if (entry.hadObject || entry.profileUrl || combinedChar) {
      return {
        name: entry.name,
        character: combinedChar,
        profileUrl: entry.profileUrl,
      };
    }
    return entry.name;
  });
}

export const DOWNLOAD_PLATFORMS = Object.freeze([
  'telegram',
  'gdrive',
  'mega',
  'usersdrive',
  'mediafire',
  'direct',
  'custom',
]);

const PLATFORM_ALIAS_MAP = new Map([
  ['telegram', 'telegram'],
  ['tg', 'telegram'],
  ['gdrive', 'gdrive'],
  ['google-drive', 'gdrive'],
  ['googledrive', 'gdrive'],
  ['google_drive', 'gdrive'],
  ['drive', 'gdrive'],
  ['mega', 'mega'],
  ['usersdrive', 'usersdrive'],
  ['userdrive', 'usersdrive'],
  ['mediafire', 'mediafire'],
  ['direct', 'direct'],
  ['custom', 'custom'],
]);

/**
 * Infers or normalizes a download mirror platform key cleanly.
 */
export function inferDownloadPlatform(rawPlatform = '', url = '') {
  const key = String(rawPlatform || '').trim().toLowerCase();
  if (key && PLATFORM_ALIAS_MAP.has(key)) return PLATFORM_ALIAS_MAP.get(key);
  if (key) return 'custom';

  const lowUrl = String(url || '').trim().toLowerCase();
  if (lowUrl.includes('t.me/') || lowUrl.includes('telegram.')) return 'telegram';
  if (lowUrl.includes('drive.google.com') || lowUrl.includes('docs.google.com')) return 'gdrive';
  if (lowUrl.includes('mega.nz') || lowUrl.includes('mega.co.nz')) return 'mega';
  if (lowUrl.includes('usersdrive.')) return 'usersdrive';
  if (lowUrl.includes('mediafire.')) return 'mediafire';
  return 'direct';
}

function sanitizeServerList(rawServers) {
  if (!Array.isArray(rawServers)) return [];
  return rawServers
    .filter((s) => s && String(s.url || '').trim())
    .map((s) => ({
      name: String(s.name || '').trim() || 'Mirror',
      type: String(s.type || 'hls').trim().toLowerCase() === 'embed' ? 'embed' : 'hls',
      url: String(s.url || '').trim(),
    }));
}

function sanitizeSubtitleList(rawSubtitles) {
  if (!Array.isArray(rawSubtitles)) return [];
  return rawSubtitles
    .filter((s) => s && String(s.url || '').trim())
    .map((s) => ({
      label: String(s.label || 'English').trim(),
      lang: String(s.lang || 'en').trim() || 'en',
      url: String(s.url || '').trim(),
    }));
}

/**
 * Normalizes download mirror entries (movie-level or per-episode).
 */
export function normalizeDownloadEntries(rawDownloads) {
  if (!Array.isArray(rawDownloads)) return [];
  return rawDownloads
    .filter((d) => d && String(d.url || '').trim())
    .map((d) => {
      const url = String(d.url || '').trim();
      return {
        platform: inferDownloadPlatform(d.platform, url),
        label: String(d.label || '').trim(),
        quality: String(d.quality || '1080p').trim() || '1080p',
        size: String(d.size || '').trim(),
        url,
      };
    });
}

/**
 * Normalizes TV episode entries while preserving full backward compatibility
 * with legacy { season, episode, title, hlsUrl/streamUrl } objects.
 */
export function normalizeEpisodeEntries(rawEpisodes) {
  if (!Array.isArray(rawEpisodes)) return [];
  return rawEpisodes
    .filter((ep) => ep && typeof ep === 'object')
    .map((ep, idx) => {
      const servers = sanitizeServerList(ep.servers);
      const subtitles = sanitizeSubtitleList(ep.subtitles);
      const downloads = normalizeDownloadEntries(ep.downloads);
      const primaryUrl = String(
        ep.streamUrl || ep.hlsUrl || ep.videoUrl || servers[0]?.url || ''
      ).trim();

      const resolution = String(ep.resolution || '').trim();
      const videoSource = String(ep.videoSource || '').trim();
      const isReencoded = Boolean(ep.isReencoded);
      const qualityInfo = computeStreamQualityInfo({
        resolution,
        videoSource,
        isReencoded,
        techTags: [],
        quality: '',
      });

      const seasonNum = parseInt(ep.season, 10);
      const episodeNum = parseInt(ep.episode, 10);
      return {
        season: Number.isFinite(seasonNum) && seasonNum >= 1 ? seasonNum : 1,
        episode: Number.isFinite(episodeNum) && episodeNum >= 1 ? episodeNum : idx + 1,
        title: String(ep.title || '').trim(),
        streamUrl: primaryUrl,
        hlsUrl: primaryUrl,
        resolution: qualityInfo.resolution,
        videoSource: qualityInfo.videoSource,
        effectiveSource: String(ep.effectiveSource || qualityInfo.effectiveSource || '').trim(),
        isReencoded: qualityInfo.isReencoded,
        servers,
        subtitles,
        downloads,
      };
    });
}

/**
 * Normalizes a raw MongoDB/JSON movie document into the frontend catalog shape.
 */
export function normalizeMovie(raw) {
  if (!raw) return null;
  const primaryId = String(raw._id || raw.id || raw.slug || Math.random());
  const streamMeta = computeStreamQualityInfo({
    resolution: raw.resolution || '',
    videoSource: raw.videoSource || '',
    isReencoded: Boolean(raw.isReencoded),
    techTags: Array.isArray(raw.techTags) ? raw.techTags : [],
    quality: raw.quality || '',
  });
  const base = {
    _id:            String(raw._id || raw.id || ''),
    id:             primaryId,
    slug:           raw.slug         || primaryId,
    imdbId:         raw.imdbId       || '',
    title:          raw.title        || '',
    year:           raw.year         || null,
    rating:         raw.rating       || 'NR',
    duration:       raw.duration     || '',
    quality:        streamMeta.isConfigured ? streamMeta.cardBadge : (raw.quality || ''),
    resolution:     streamMeta.resolution,
    videoSource:    streamMeta.videoSource,
    effectiveSource: raw.effectiveSource || streamMeta.effectiveSource,
    isReencoded:    streamMeta.isReencoded,
    techTags:       streamMeta.techTags,
    genres:         Array.isArray(raw.genres) ? raw.genres : [],
    cast:           dedupeCastEntries(raw.cast),
    synopsis:       raw.synopsis     || '',
    posterNormal:   raw.posterNormal || LOW_DATA_POSTER_PLACEHOLDER,
    posterLow:      raw.posterLow    || getLowResPoster(raw.posterNormal, raw.posterLow),
    backdropUrl:    raw.backdropUrl  || '',
    backdropLow:    getLowResBackdrop(raw.backdropUrl || ''),
    backdropPosition: raw.backdropPosition || 'center 20%',
    backdropFlip:   Boolean(raw.backdropFlip),
    hlsUrl:         raw.hlsUrl       || '',
    section:        raw.section      || 'trending',
    isFeatured:     Boolean(raw.isFeatured),
    director:       raw.director     || '',
    country:        raw.country      || '',
    language:       raw.language     || '',
    subtitleAuthor: raw.subtitleAuthor || '',
    trailerUrl:     raw.trailerUrl   || '',
    originalTitle:  raw.originalTitle || raw.title || '',
    releaseDate:    raw.releaseDate   || '',
    certification:  raw.certification || '',
    imdbVotes:      raw.imdbVotes     || '',
    writers:        Array.isArray(raw.writers)       ? raw.writers       : [],
    producers:      Array.isArray(raw.producers)     ? raw.producers     : [],
    keywords:       Array.isArray(raw.keywords)      ? raw.keywords      : [],
    similarTitles:  Array.isArray(raw.similarTitles)  ? raw.similarTitles  : [],
    formatMedium:   Array.isArray(raw.formatMedium)   ? raw.formatMedium   : [],
    filmIndustry:   raw.filmIndustry   || '',
    audienceRating: normalizeAudienceRatingValue(raw.audienceRating || ''),
    productionScale: Array.isArray(raw.productionScale) ? raw.productionScale : [],
    subGenres:      Array.isArray(raw.subGenres)      ? raw.subGenres      : [],
    downloads:      normalizeDownloadEntries(raw.downloads),
    comments:       Array.isArray(raw.comments)  ? raw.comments  : [],
    servers:        Array.isArray(raw.servers)   ? raw.servers   : [],
    subtitles:      Array.isArray(raw.subtitles) ? raw.subtitles : [],
    episodes:       normalizeEpisodeEntries(raw.episodes),
    contentType:    raw.contentType  || 'movie',
    views:          Number(raw.views || 0),
    lastViewedAt:   raw.lastViewedAt || null,
    trendingScore:  Number(raw.trendingScore || 0),
    tmdbTrendingRank: raw.tmdbTrendingRank || null,
    isTmdbTrending: Boolean(raw.isTmdbTrending),
    createdAt:      raw.createdAt    || null,
    updatedAt:      raw.updatedAt    || raw.createdAt || null,
  };
  const tax = inferMovieTaxonomy(base, { preserveManual: true });
  return { ...base, ...tax };
}

/**
 * Fetches the live movie catalog via proxyFetch('/api/v1/movies') with a 3500ms timeout.
 * Falls back gracefully to MOVIES_CATALOG if the backend is unreachable.
 * Note: An explicitly cleared backend database (`[]`) renders cleanly or keeps fallback only when API fails.
 */
export async function fetchMoviesCatalog() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const apiUrl = `${API_BASE}/api/v1/movies`;
    const response = await fetch(apiUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-cache',
    });

    clearTimeout(timeoutId);

    if (!response.ok) throw new Error(`API responded ${response.status}`);

    const json = await response.json();
    const rawMovies = Array.isArray(json.data) ? json.data : [];
    saveCatalogSnapshot(rawMovies);
    const movies = rawMovies.map(normalizeMovie).filter(Boolean);
    _activeCatalog = movies;
    _catalogFetchState = { resolved: true, ok: true, count: movies.length };

    window.dispatchEvent(
      new CustomEvent('cinehub:catalogloaded', {
        detail: { movies, source: 'api', ok: true },
      })
    );

    console.info(
      `%c[Cinehub Catalog]%c Loaded ${movies.length} movies from Express API.`,
      'color: #fb9202; font-weight: bold;',
      'color: #9ca3af;'
    );

    return movies;
  } catch (err) {
    clearTimeout(timeoutId);

    console.info(
      `%c[Cinehub Catalog]%c API unavailable (${err.message}). Using static catalog fallback.`,
      'color: #fb9202; font-weight: bold;',
      'color: #9ca3af;'
    );

    _activeCatalog = MOVIES_CATALOG.map(normalizeMovie).filter(Boolean);
    _catalogFetchState = { resolved: true, ok: false, count: _activeCatalog.length };

    window.dispatchEvent(
      new CustomEvent('cinehub:catalogloaded', {
        detail: { movies: _activeCatalog, source: 'static', ok: false },
      })
    );

    return _activeCatalog;
  }
}

// Alias export for backward compatibility
export const fetchCatalog = fetchMoviesCatalog;
