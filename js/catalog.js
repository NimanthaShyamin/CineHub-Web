/**
 * Cinehub Movie Catalog Dataset & Dynamic API Fetcher
 * Rules 1, 2, 3, 5 & 6 Compliant
 * Curated real cinema blockbusters fallback + live Express/MongoDB fetcher.
 */

import { proxyFetch } from './adblock.js';
import { inferMovieTaxonomy } from './taxonomy.js';

// Multi-port / Live Server fallback
const API_BASE = (typeof window !== 'undefined' && (window.location.protocol === 'file:' || (window.location.port && window.location.port !== '5000')))
  ? 'http://localhost:5000'
  : '';

// Ultra-lightweight inline SVG data URI placeholder for Low Data Mode (< 200 bytes)
export const LOW_DATA_POSTER_PLACEHOLDER =
  'data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20300%20450%22%20width%3D%22300%22%20height%3D%22450%22%3E%3Crect%20width%3D%22300%22%20height%3D%22450%22%20fill%3D%22%23121622%22%2F%3E%3Ctext%20x%3D%2250%25%22%20y%3D%2250%25%22%20dominant-baseline%3D%22middle%22%20text-anchor%3D%22middle%22%20fill%3D%22%23fb9202%22%20font-family%3D%22sans-serif%22%20font-size%3D%2214%22%20font-weight%3D%22600%22%3ECINEHUB%20%5BLOW%20DATA%5D%3C%2Ftext%3E%3C%2Fsvg%3E';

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

export const MOVIES_CATALOG = [
  {
    id: 'dune-part-two',
    imdbId: 'tt15239678',
    title: 'Dune: Part Two',
    year: 2024,
    rating: '8.5',
    duration: '2h 46m',
    quality: '4K',
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    cast: ['Timothee Chalamet', 'Zendaya', 'Rebecca Ferguson', 'Javier Bardem'],
    synopsis:
      'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family, facing a choice between love and the fate of the universe.',
    posterNormal:
      'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_UX500_.jpg',
    posterLow:
      'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_UX150_.jpg',
    backdropUrl:
      'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_UX1200_.jpg',
    hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    section: 'trending',
    isFeatured: true,
  },
  {
    id: 'oppenheimer',
    imdbId: 'tt15398776',
    title: 'Oppenheimer',
    year: 2023,
    rating: '8.3',
    duration: '3h 00m',
    quality: '4K',
    genres: ['Drama', 'Thriller'],
    cast: ['Cillian Murphy', 'Emily Blunt', 'Matt Damon', 'Robert Downey Jr.'],
    synopsis:
      'The story of American theoretical physicist J. Robert Oppenheimer and his pivotal role in leading the Manhattan Project to develop the first nuclear weapons.',
    posterNormal:
      'https://m.media-amazon.com/images/M/MV5BN2JkMDc5MGQtZjg3YS00NmFiLWIyZmQtZTJmNTM5MjVmYTQ4XkEyXkFqcGc@._V1_UX500_.jpg',
    posterLow:
      'https://m.media-amazon.com/images/M/MV5BN2JkMDc5MGQtZjg3YS00NmFiLWIyZmQtZTJmNTM5MjVmYTQ4XkEyXkFqcGc@._V1_UX150_.jpg',
    backdropUrl:
      'https://m.media-amazon.com/images/M/MV5BN2JkMDc5MGQtZjg3YS00NmFiLWIyZmQtZTJmNTM5MjVmYTQ4XkEyXkFqcGc@._V1_UX1200_.jpg',
    hlsUrl: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
    section: 'trending',
    isFeatured: false,
  },
  {
    id: 'spider-man-across-the-spider-verse',
    imdbId: 'tt9362722',
    title: 'Spider-Man: Across the Spider-Verse',
    year: 2023,
    rating: '8.5',
    duration: '2h 20m',
    quality: '4K',
    genres: ['Action', 'Adventure', 'Sci-Fi'],
    cast: ['Shameik Moore', 'Hailee Steinfeld', 'Oscar Isaac', 'Jake Johnson'],
    synopsis:
      'Miles Morales catapults across the Multiverse, where he encounters the Spider-Society charged with protecting its very existence from a catastrophic threat.',
    posterNormal:
      'https://m.media-amazon.com/images/M/MV5BNThiZjA3MjItZGY5Ni00ZmJhLWEwN2EtOTBlYTA4Y2E0M2ZmXkEyXkFqcGc@._V1_UX500_.jpg',
    posterLow:
      'https://m.media-amazon.com/images/M/MV5BNThiZjA3MjItZGY5Ni00ZmJhLWEwN2EtOTBlYTA4Y2E0M2ZmXkEyXkFqcGc@._V1_UX150_.jpg',
    backdropUrl:
      'https://m.media-amazon.com/images/M/MV5BNThiZjA3MjItZGY5Ni00ZmJhLWEwN2EtOTBlYTA4Y2E0M2ZmXkEyXkFqcGc@._V1_UX1200_.jpg',
    hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    section: 'trending',
    isFeatured: false,
  },
  {
    id: 'blade-runner-2049',
    imdbId: 'tt1856101',
    title: 'Blade Runner 2049',
    year: 2017,
    rating: '8.0',
    duration: '2h 44m',
    quality: '4K',
    genres: ['Sci-Fi', 'Cyberpunk', 'Thriller'],
    cast: ['Ryan Gosling', 'Harrison Ford', 'Ana de Armas', 'Jared Leto'],
    synopsis:
      'Young Blade Runner K unearths a long-buried secret with the potential to plunge society into chaos, leading him on a quest to find former blade runner Rick Deckard.',
    posterNormal:
      'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_UX500_.jpg',
    posterLow:
      'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_UX150_.jpg',
    backdropUrl:
      'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_UX1200_.jpg',
    hlsUrl: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
    section: 'trending',
    isFeatured: false,
  },
  {
    id: 'interstellar',
    imdbId: 'tt0816692',
    title: 'Interstellar',
    year: 2014,
    rating: '8.7',
    duration: '2h 49m',
    quality: '4K',
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    cast: ['Matthew McConaughey', 'Anne Hathaway', 'Jessica Chastain', 'Michael Caine'],
    synopsis:
      'When Earth becomes uninhabitable in the future, a former NASA pilot leads a team of explorers through a wormhole near Saturn to secure humanity a new home.',
    posterNormal:
      'https://m.media-amazon.com/images/M/MV5BYzdjMDAxZGItMjI2My00ODA1LTlkNzItOWFjMDU5ZDJlYWY3XkEyXkFqcGc@._V1_UX500_.jpg',
    posterLow:
      'https://m.media-amazon.com/images/M/MV5BYzdjMDAxZGItMjI2My00ODA1LTlkNzItOWFjMDU5ZDJlYWY3XkEyXkFqcGc@._V1_UX150_.jpg',
    backdropUrl:
      'https://m.media-amazon.com/images/M/MV5BYzdjMDAxZGItMjI2My00ODA1LTlkNzItOWFjMDU5ZDJlYWY3XkEyXkFqcGc@._V1_UX1200_.jpg',
    hlsUrl: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
    section: 'trending',
    isFeatured: false,
  },
  {
    id: 'john-wick-chapter-4',
    imdbId: 'tt10366206',
    title: 'John Wick: Chapter 4',
    year: 2023,
    rating: '7.7',
    duration: '2h 49m',
    quality: '4K',
    genres: ['Action', 'Thriller'],
    cast: ['Keanu Reeves', 'Donnie Yen', 'Bill Skarsgard', 'Laurence Fishburne'],
    synopsis:
      'John Wick uncovers a path to defeating The High Table, but before he can earn his freedom he must face off against a ruthless new enemy with alliances across the globe.',
    posterNormal:
      'https://m.media-amazon.com/images/M/MV5BY2Q2ZmI5ZjUtNWVhMC00YzJkLTlmYjMtY2RmZDhkNzEzYjZhXkEyXkFqcGc@._V1_UX500_.jpg',
    posterLow:
      'https://m.media-amazon.com/images/M/MV5BY2Q2ZmI5ZjUtNWVhMC00YzJkLTlmYjMtY2RmZDhkNzEzYjZhXkEyXkFqcGc@._V1_UX150_.jpg',
    backdropUrl:
      'https://m.media-amazon.com/images/M/MV5BY2Q2ZmI5ZjUtNWVhMC00YzJkLTlmYjMtY2RmZDhkNzEzYjZhXkEyXkFqcGc@._V1_UX1200_.jpg',
    hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    section: 'action',
    isFeatured: false,
  },
  {
    id: 'the-batman',
    imdbId: 'tt1877830',
    title: 'The Batman',
    year: 2022,
    rating: '7.8',
    duration: '2h 56m',
    quality: '4K',
    genres: ['Action', 'Drama', 'Thriller'],
    cast: ['Robert Pattinson', 'Zoe Kravitz', 'Paul Dano', 'Colin Farrell'],
    synopsis:
      'When a sadistic serial killer begins murdering key political figures in Gotham, Batman is forced to investigate the city underworld and confront his family past.',
    posterNormal:
      'https://m.media-amazon.com/images/M/MV5BMmU5NGJlMzAtMGNmOC00YjJjLTgyMzUtNjAyYmE4Njg5YWMyXkEyXkFqcGc@._V1_UX500_.jpg',
    posterLow:
      'https://m.media-amazon.com/images/M/MV5BMmU5NGJlMzAtMGNmOC00YjJjLTgyMzUtNjAyYmE4Njg5YWMyXkEyXkFqcGc@._V1_UX150_.jpg',
    backdropUrl:
      'https://m.media-amazon.com/images/M/MV5BMmU5NGJlMzAtMGNmOC00YjJjLTgyMzUtNjAyYmE4Njg5YWMyXkEyXkFqcGc@._V1_UX1200_.jpg',
    hlsUrl: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
    section: 'action',
    isFeatured: false,
  },
  {
    id: 'mad-max-fury-road',
    imdbId: 'tt1392190',
    title: 'Mad Max: Fury Road',
    year: 2015,
    rating: '8.1',
    duration: '2h 00m',
    quality: '4K',
    genres: ['Action', 'Adventure', 'Sci-Fi'],
    cast: ['Tom Hardy', 'Charlize Theron', 'Nicholas Hoult', 'Hugh Keays-Byrne'],
    synopsis:
      'In a post-apocalyptic wasteland, a woman rebels against a tyrannical ruler in search of her homeland with the aid of a group of prisoners and a drifter named Max.',
    posterNormal:
      'https://m.media-amazon.com/images/M/MV5BZDRkODJhOTgtOTc1OC00NTgzLTk4NjItNDgxZDY4YjlmNDY2XkEyXkFqcGc@._V1_UX500_.jpg',
    posterLow:
      'https://m.media-amazon.com/images/M/MV5BZDRkODJhOTgtOTc1OC00NTgzLTk4NjItNDgxZDY4YjlmNDY2XkEyXkFqcGc@._V1_UX150_.jpg',
    backdropUrl:
      'https://m.media-amazon.com/images/M/MV5BZDRkODJhOTgtOTc1OC00NTgzLTk4NjItNDgxZDY4YjlmNDY2XkEyXkFqcGc@._V1_UX1200_.jpg',
    hlsUrl: 'https://test-streams.mux.dev/pts_shift/master.m3u8',
    section: 'action',
    isFeatured: false,
  },
  {
    id: 'inception',
    imdbId: 'tt1375666',
    title: 'Inception',
    year: 2010,
    rating: '8.8',
    duration: '2h 28m',
    quality: '4K',
    genres: ['Action', 'Sci-Fi', 'Thriller'],
    cast: ['Leonardo DiCaprio', 'Joseph Gordon-Levitt', 'Elliot Page', 'Tom Hardy'],
    synopsis:
      'A thief who steals corporate secrets through dream-sharing technology is given the inverse task of planting an idea into the subconscious of a powerful CEO.',
    posterNormal:
      'https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_UX500_.jpg',
    posterLow:
      'https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_UX150_.jpg',
    backdropUrl:
      'https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_UX1200_.jpg',
    hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    section: 'both',
    isFeatured: false,
  },
  {
    id: 'top-gun-maverick',
    imdbId: 'tt1745960',
    title: 'Top Gun: Maverick',
    year: 2022,
    rating: '8.2',
    duration: '2h 10m',
    quality: '4K',
    genres: ['Action', 'Drama'],
    cast: ['Tom Cruise', 'Miles Teller', 'Jennifer Connelly', 'Jon Hamm'],
    synopsis:
      'After thirty years as one of the Navy top aviators, Pete Maverick Mitchell must train a detachment of Top Gun graduates for a specialized mission against the clock.',
    posterNormal:
      'https://m.media-amazon.com/images/M/MV5BMDBkZDNjMWEtOTdmMi00NmExLTg5MmMtNTFlYTJlNWY5YTdmXkEyXkFqcGc@._V1_UX500_.jpg',
    posterLow:
      'https://m.media-amazon.com/images/M/MV5BMDBkZDNjMWEtOTdmMi00NmExLTg5MmMtNTFlYTJlNWY5YTdmXkEyXkFqcGc@._V1_UX150_.jpg',
    backdropUrl:
      'https://m.media-amazon.com/images/M/MV5BMDBkZDNjMWEtOTdmMi00NmExLTg5MmMtNTFlYTJlNWY5YTdmXkEyXkFqcGc@._V1_UX1200_.jpg',
    hlsUrl: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
    section: 'action',
    isFeatured: false,
  },
];

// ─── Live Catalog State (updated by fetchMoviesCatalog) ─────────────────────
let _activeCatalog = [...MOVIES_CATALOG];

/**
 * Returns the currently active catalog (live API data or static fallback).
 * @returns {Array<Object>}
 */
export function getActiveCatalog() {
  return _activeCatalog;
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

/**
 * Normalizes a raw MongoDB/JSON movie document into the frontend catalog shape.
 */
export function normalizeMovie(raw) {
  if (!raw) return null;
  const primaryId = String(raw._id || raw.id || raw.slug || Math.random());
  const base = {
    _id:            String(raw._id || raw.id || ''),
    id:             primaryId,
    slug:           raw.slug         || primaryId,
    imdbId:         raw.imdbId       || '',
    title:          raw.title        || '',
    year:           raw.year         || null,
    rating:         raw.rating       || 'NR',
    duration:       raw.duration     || '',
    quality:        raw.quality      || 'HD',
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
    audienceRating: raw.audienceRating || '',
    productionScale: Array.isArray(raw.productionScale) ? raw.productionScale : [],
    subGenres:      Array.isArray(raw.subGenres)      ? raw.subGenres      : [],
    downloads:      Array.isArray(raw.downloads) ? raw.downloads : [],
    comments:       Array.isArray(raw.comments)  ? raw.comments  : [],
    servers:        Array.isArray(raw.servers)   ? raw.servers   : [],
    subtitles:      Array.isArray(raw.subtitles) ? raw.subtitles : [],
    episodes:       Array.isArray(raw.episodes)  ? raw.episodes  : [],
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
  const timeoutId = setTimeout(() => controller.abort(), 3500);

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
    const movies = rawMovies.map(normalizeMovie).filter(Boolean);
    _activeCatalog = movies;

    window.dispatchEvent(
      new CustomEvent('cinehub:catalogloaded', {
        detail: { movies, source: 'api' },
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

    window.dispatchEvent(
      new CustomEvent('cinehub:catalogloaded', {
        detail: { movies: _activeCatalog, source: 'static' },
      })
    );

    return _activeCatalog;
  }
}

// Alias export for backward compatibility
export const fetchCatalog = fetchMoviesCatalog;
