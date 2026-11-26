// server/routes/movieRoutes.js
import { Router } from 'express';
import mongoose from 'mongoose';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import Movie from '../models/Movie.js';
import Person from '../models/Person.js';
import { requireApiKey } from '../middleware/auth.js';
import { MOVIES_CATALOG } from '../../js/catalog.js';
import { inferMovieTaxonomy } from '../../js/taxonomy.js';
import { validateCommentFields } from '../../js/validation.js';
import { syncMoviePeople, syncAllCatalogPeople, removeMovieFromPeople, cleanupOrphanedPeople, readJsonPeople } from '../services/peopleService.js';
import { fetchDualApiMetadata, fetchTvMazeMetadata } from '../services/metadataService.js';

const router = Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JSON_STORE_PATH = path.join(__dirname, '../data/movies.json');

// Serialize concurrent JSON file writes to prevent truncation
let writeQueue = Promise.resolve();

// ─── Storage Helpers (MongoDB primary + JSON automatic persistence) ─────────

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

async function readJsonCatalog() {
  try {
    const raw = await fs.readFile(JSON_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

function writeJsonCatalog(movies) {
  const payload = JSON.stringify(movies, null, 2) + '\n';
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(path.dirname(JSON_STORE_PATH), { recursive: true });
    await fs.writeFile(JSON_STORE_PATH, payload, 'utf8');
  });
  return writeQueue;
}

async function syncDbToJson() {
  const docs = await Movie.find().sort({ isFeatured: -1, createdAt: -1 }).lean();
  await writeJsonCatalog(docs);
  return docs;
}

function slugify(text) {
  return String(text || 'movie')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function normalizePayload(body, existing = null) {
  const title = (body.title ?? existing?.title ?? '').trim();
  const posterNormal = (body.posterNormal ?? existing?.posterNormal ?? '').trim();
  const posterChanged =
    body.posterNormal !== undefined && posterNormal !== (existing?.posterNormal || '').trim();

  // Derive smaller IMDb/Amazon thumbnail if posterLow not explicitly provided (or poster changed)
  let posterLow = (body.posterLow !== undefined
    ? body.posterLow
    : posterChanged
      ? ''
      : existing?.posterLow || ''
  ).trim();
  if (!posterLow && posterNormal.includes('._V1_')) {
    posterLow = posterNormal.replace(/\._V1_.*?\.jpg$/i, '._V1_UX150_.jpg');
  }

  const basePayload = {
    title,
    slug: body.slug ? slugify(body.slug) : existing?.slug || slugify(title),
    imdbId: (body.imdbId ?? existing?.imdbId ?? '').trim(),
    year: body.year !== undefined ? Number(body.year) || null : existing?.year ?? null,
    rating: String(body.rating ?? existing?.rating ?? 'NR').trim(),
    duration: (body.duration ?? existing?.duration ?? '').trim(),
    quality: ['HD', '4K', 'SD', '1080p', '720p'].includes(body.quality) ? body.quality : existing?.quality || 'HD',
    genres: Array.isArray(body.genres)
      ? body.genres
      : body.genres !== undefined
        ? String(body.genres).split(',').map((s) => s.trim()).filter(Boolean)
        : Array.isArray(existing?.genres)
          ? existing.genres
          : [],
    cast: Array.isArray(body.cast)
      ? body.cast.map((c) => {
          if (typeof c === 'object' && c !== null) {
            return {
              name: String(c.name || '').trim(),
              character: String(c.character || '').trim(),
              profileUrl: String(c.profileUrl || '').trim(),
            };
          }
          return String(c || '').trim();
        }).filter((c) => (typeof c === 'object' ? c.name : c))
      : Array.isArray(existing?.cast)
        ? existing.cast
        : String(body.cast ?? existing?.cast ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
    synopsis: (body.synopsis ?? existing?.synopsis ?? '').trim(),
    posterNormal,
    posterLow,
    backdropUrl: (body.backdropUrl ?? existing?.backdropUrl ?? '').trim(),
    backdropPosition: (body.backdropPosition ?? existing?.backdropPosition ?? 'center 20%').trim() || 'center 20%',
    backdropFlip: body.backdropFlip !== undefined ? Boolean(body.backdropFlip) : Boolean(existing?.backdropFlip),
    hlsUrl: (body.hlsUrl ?? existing?.hlsUrl ?? '').trim(),
    section: ['trending', 'action', 'both', 'hero'].includes(body.section)
      ? body.section
      : existing?.section || 'trending',
    isFeatured: body.isFeatured !== undefined ? Boolean(body.isFeatured) : Boolean(existing?.isFeatured),
    servers: Array.isArray(body.servers)
      ? body.servers
      : existing?.servers || [],
    subtitles: Array.isArray(body.subtitles)
      ? body.subtitles
      : existing?.subtitles || [],
    contentType: ['movie', 'series'].includes(body.contentType)
      ? body.contentType
      : existing?.contentType || 'movie',
    episodes: Array.isArray(body.episodes) ? body.episodes : existing?.episodes || [],
    director: (body.director ?? existing?.director ?? '').trim(),
    country: (body.country ?? existing?.country ?? '').trim(),
    language: (body.language ?? existing?.language ?? '').trim(),
    subtitleAuthor: (body.subtitleAuthor ?? existing?.subtitleAuthor ?? '').trim(),
    trailerUrl: (body.trailerUrl ?? existing?.trailerUrl ?? '').trim(),
    originalTitle: (body.originalTitle ?? existing?.originalTitle ?? '').trim(),
    releaseDate: (body.releaseDate ?? existing?.releaseDate ?? '').trim(),
    certification: (body.certification ?? existing?.certification ?? '').trim(),
    imdbVotes: (body.imdbVotes ?? existing?.imdbVotes ?? '').trim(),
    writers: Array.isArray(body.writers)
      ? body.writers.map((s) => String(s).trim()).filter(Boolean)
      : String(body.writers ?? (Array.isArray(existing?.writers) ? existing.writers.join(', ') : existing?.writers ?? ''))
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    producers: Array.isArray(body.producers)
      ? body.producers.map((s) => String(s).trim()).filter(Boolean)
      : String(body.producers ?? (Array.isArray(existing?.producers) ? existing.producers.join(', ') : existing?.producers ?? ''))
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    keywords: Array.isArray(body.keywords)
      ? body.keywords.map((s) => String(s).trim()).filter(Boolean)
      : String(body.keywords ?? (Array.isArray(existing?.keywords) ? existing.keywords.join(', ') : existing?.keywords ?? ''))
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    similarTitles: Array.isArray(body.similarTitles)
      ? body.similarTitles.map((s) => String(s).trim()).filter(Boolean)
      : String(body.similarTitles ?? (Array.isArray(existing?.similarTitles) ? existing.similarTitles.join(', ') : existing?.similarTitles ?? ''))
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    formatMedium: Array.isArray(body.formatMedium)
      ? body.formatMedium.map((s) => String(s).trim()).filter(Boolean)
      : body.formatMedium !== undefined
        ? String(body.formatMedium).split(',').map((s) => s.trim()).filter(Boolean)
        : Array.isArray(existing?.formatMedium) ? existing.formatMedium : [],
    filmIndustry: body.filmIndustry !== undefined
      ? String(body.filmIndustry || '').trim()
      : (existing?.filmIndustry || '').trim(),
    audienceRating: body.audienceRating !== undefined
      ? String(body.audienceRating || '').trim()
      : (existing?.audienceRating || '').trim(),
    productionScale: Array.isArray(body.productionScale)
      ? body.productionScale.map((s) => String(s).trim()).filter(Boolean)
      : body.productionScale !== undefined
        ? String(body.productionScale).split(',').map((s) => s.trim()).filter(Boolean)
        : Array.isArray(existing?.productionScale) ? existing.productionScale : [],
    subGenres: Array.isArray(body.subGenres)
      ? body.subGenres.map((s) => String(s).trim()).filter(Boolean)
      : body.subGenres !== undefined
        ? String(body.subGenres).split(',').map((s) => s.trim()).filter(Boolean)
        : Array.isArray(existing?.subGenres) ? existing.subGenres : [],
    downloads: Array.isArray(body.downloads)
      ? body.downloads.filter((d) => d && d.url).map((d) => ({
          quality: String(d.quality || '1080p').trim(),
          size: String(d.size || '').trim(),
          url: String(d.url || '').trim(),
        }))
      : existing?.downloads || [],
    comments: Array.isArray(body.comments)
      ? body.comments
      : existing?.comments || [],
  };

  const taxonomy = inferMovieTaxonomy(basePayload, { preserveManual: true });
  return { ...basePayload, ...taxonomy };
}

function filterJsonMovies(movies, query) {
  return movies
    .filter((m) => {
      if (query.genre) {
        const gq = query.genre.toLowerCase();
        const hasGenre = (m.genres || []).some((g) => g.toLowerCase().includes(gq));
        if (!hasGenre) return false;
      }
      if (query.section && m.section !== query.section) return false;
      if (query.featured && String(Boolean(m.isFeatured)) !== query.featured) return false;
      return true;
    })
    .sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
}

function buildCuratedSeedDocs() {
  const now = new Date().toISOString();
  return MOVIES_CATALOG.map((item) => ({
    _id: item.id,
    slug: item.id,
    imdbId: item.imdbId || '',
    title: item.title,
    year: item.year || null,
    rating: item.rating || 'NR',
    duration: item.duration || '',
    quality: item.quality || 'HD',
    genres: item.genres || [],
    cast: item.cast || [],
    synopsis: item.synopsis || '',
    posterNormal: item.posterNormal || '',
    posterLow: item.posterLow || '',
    backdropUrl: item.backdropUrl || '',
    backdropPosition: item.backdropPosition || 'center 20%',
    backdropFlip: Boolean(item.backdropFlip),
    hlsUrl: item.hlsUrl,
    servers: item.servers || [{ name: 'Server 1 (Primary)', url: item.hlsUrl, type: 'hls' }],
    subtitles: item.subtitles || [],
    section: item.section || 'trending',
    isFeatured: Boolean(item.isFeatured),
    views: 0,
    director: item.director || '',
    country: item.country || '',
    language: item.language || '',
    subtitleAuthor: item.subtitleAuthor || '',
    trailerUrl: item.trailerUrl || '',
    originalTitle: item.originalTitle || item.title || '',
    releaseDate: item.releaseDate || (item.year ? `${item.year}-01-01` : ''),
    certification: item.certification || 'PG-13',
    imdbVotes: item.imdbVotes || '',
    writers: item.writers || (item.director ? [item.director] : []),
    producers: item.producers || [],
    keywords: item.keywords || item.genres || [],
    similarTitles: item.similarTitles || [],
    ...inferMovieTaxonomy(item, { preserveManual: true }),
    downloads: item.downloads || [],
    comments: item.comments || [],
    createdAt: now,
    updatedAt: now,
  }));
}

// Auto-seed ONCE on server startup ONLY if movies.json does not exist yet
const PEOPLE_STORE_PATH = path.join(__dirname, '../data/people.json');
if (!fsSync.existsSync(JSON_STORE_PATH)) {
  const initialDocs = buildCuratedSeedDocs();
  writeJsonCatalog(initialDocs)
    .then(() => syncAllCatalogPeople(initialDocs))
    .catch((err) => {
      console.error('[Cinehub] Initial catalog bootstrap error:', err.message);
    });
} else if (!fsSync.existsSync(PEOPLE_STORE_PATH)) {
  readJsonCatalog()
    .then((catalog) => syncAllCatalogPeople(catalog))
    .catch((err) => {
      console.error('[Cinehub] Initial people bootstrap error:', err.message);
    });
}

// ─── Built-in Curated Real Cinema Metadata Dictionary (Offline-Safe) ────────
const METADATA_DICTIONARY = [
  {
    imdbId: 'tt15239678',
    title: 'Dune: Part Two',
    originalTitle: 'Dune: Part Two',
    releaseDate: '2024-03-01',
    year: 2024,
    rating: '8.5',
    imdbVotes: '530,000',
    certification: 'PG-13',
    duration: '2h 46m',
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    cast: [
      { name: 'Timothee Chalamet', character: 'Paul Atreides', profileUrl: 'https://image.tmdb.org/t/p/w185/BE2sdjpgsa2rNTFa66f7upkaOP.jpg' },
      { name: 'Zendaya', character: 'Chani', profileUrl: 'https://image.tmdb.org/t/p/w185/r3A7drrtun9Ns9rXYTaQImRI2Ut.jpg' },
      { name: 'Rebecca Ferguson', character: 'Lady Jessica', profileUrl: 'https://image.tmdb.org/t/p/w185/6NRL2QI5Fug9WnIIP5NszvL4Pwf.jpg' },
      { name: 'Javier Bardem', character: 'Stilgar', profileUrl: 'https://image.tmdb.org/t/p/w185/p0tVdO2wU3Xj1N08G9g2Yn0mY2R.jpg' },
    ],
    director: 'Denis Villeneuve',
    writers: ['Denis Villeneuve', 'Jon Spaihts', 'Frank Herbert'],
    producers: ['Mary Parent', 'Cale Boyter', 'Denis Villeneuve'],
    country: 'United States',
    language: 'English',
    synopsis: 'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family, facing a choice between love and the fate of the universe.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=Way9Dexny3w',
    keywords: ['desert', 'spice', 'prophecy', 'sequel', 'messiah'],
    similarTitles: ['Dune', 'Blade Runner 2049', 'Interstellar'],
  },
  {
    imdbId: 'tt15398776',
    title: 'Oppenheimer',
    originalTitle: 'Oppenheimer',
    releaseDate: '2023-07-21',
    year: 2023,
    rating: '8.3',
    imdbVotes: '780,000',
    certification: 'R',
    duration: '3h 00m',
    genres: ['Drama', 'Thriller'],
    cast: [
      { name: 'Cillian Murphy', character: 'J. Robert Oppenheimer', profileUrl: 'https://image.tmdb.org/t/p/w185/37OZX1t2j9wS2f4F9ZfL9L9gD2e.jpg' },
      { name: 'Emily Blunt', character: 'Katherine Oppenheimer', profileUrl: 'https://image.tmdb.org/t/p/w185/hV4Oa7w6L3c6C1L9Q9k2r8V3t6.jpg' },
      { name: 'Matt Damon', character: 'Leslie Groves', profileUrl: 'https://image.tmdb.org/t/p/w185/elSlNg0WqjKj9eK9b2uQj1L9gR2.jpg' },
      { name: 'Robert Downey Jr.', character: 'Lewis Strauss', profileUrl: 'https://image.tmdb.org/t/p/w185/1YjdSym1jA7LnUXw3F6F2G6g7e.jpg' },
    ],
    director: 'Christopher Nolan',
    writers: ['Christopher Nolan', 'Kai Bird', 'Martin J. Sherwin'],
    producers: ['Emma Thomas', 'Charles Roven', 'Christopher Nolan'],
    country: 'United States',
    language: 'English',
    synopsis: 'The story of American theoretical physicist J. Robert Oppenheimer and his pivotal role in leading the Manhattan Project to develop the first nuclear weapons.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BN2JkMDc5MGQtZjg3YS00NmFiLWIyZmQtZTJmNTM5MjVmYTQ4XkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BN2JkMDc5MGQtZjg3YS00NmFiLWIyZmQtZTJmNTM5MjVmYTQ4XkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=uYPbbksJxIg',
    keywords: ['manhattan project', 'atomic bomb', 'physicist', 'world war ii', 'biography'],
    similarTitles: ['Interstellar', 'The Prestige', 'Inception'],
  },
  {
    imdbId: 'tt10366206',
    title: 'John Wick: Chapter 4',
    originalTitle: 'John Wick: Chapter 4',
    releaseDate: '2023-03-24',
    year: 2023,
    rating: '7.7',
    imdbVotes: '360,000',
    certification: 'R',
    duration: '2h 49m',
    genres: ['Action', 'Thriller'],
    cast: [
      { name: 'Keanu Reeves', character: 'John Wick', profileUrl: 'https://image.tmdb.org/t/p/w185/4D0PpNI0kmP58hgrwGC3wC5x0Ry.jpg' },
      { name: 'Donnie Yen', character: 'Caine', profileUrl: 'https://image.tmdb.org/t/p/w185/hTlhrp3X7A9jL8f3G6Q2D7e6V8.jpg' },
      { name: 'Bill Skarsgard', character: 'Marquis', profileUrl: 'https://image.tmdb.org/t/p/w185/h2g2P6k8b2L9n5g7L4K9V1r8T3.jpg' },
      { name: 'Laurence Fishburne', character: 'Bowery King', profileUrl: 'https://image.tmdb.org/t/p/w185/8suOhUmPbfKqFs17NaJqPz8VWv8.jpg' },
    ],
    director: 'Chad Stahelski',
    writers: ['Shay Hatten', 'Michael Finch', 'Derek Kolstad'],
    producers: ['Basil Iwanyk', 'Erica Lee', 'Chad Stahelski'],
    country: 'United States',
    language: 'English',
    synopsis: 'John Wick uncovers a path to defeating The High Table, but before he can earn his freedom he must face off against a ruthless new enemy with alliances across the globe.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BY2Q2ZmI5ZjUtNWVhMC00YzJkLTlmYjMtY2RmZDhkNzEzYjZhXkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BY2Q2ZmI5ZjUtNWVhMC00YzJkLTlmYjMtY2RmZDhkNzEzYjZhXkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=qEVUtrk8_B4',
    keywords: ['assassin', 'high table', 'revenge', 'martial arts', 'gun fu'],
    similarTitles: ['John Wick', 'Nobody', 'Extraction'],
  },
  {
    imdbId: 'tt1877830',
    title: 'The Batman',
    originalTitle: 'The Batman',
    releaseDate: '2022-03-04',
    year: 2022,
    rating: '7.8',
    imdbVotes: '740,000',
    certification: 'PG-13',
    duration: '2h 56m',
    genres: ['Action', 'Drama', 'Thriller'],
    cast: [
      { name: 'Robert Pattinson', character: 'Bruce Wayne / Batman', profileUrl: 'https://image.tmdb.org/t/p/w185/8A4PS5iG7olB2C6g8e6B6H6r8V4.jpg' },
      { name: 'Zoe Kravitz', character: 'Selina Kyle / Catwoman', profileUrl: 'https://image.tmdb.org/t/p/w185/8k2L9g4Q6L3c6C1L9Q9k2r8V3t6.jpg' },
      { name: 'Paul Dano', character: 'Edward Nashton / Riddler', profileUrl: 'https://image.tmdb.org/t/p/w185/j3L9g7L4K9V1r8T3e6B6H6r8V4.jpg' },
      { name: 'Colin Farrell', character: 'Oswald Cobblepot / Penguin', profileUrl: 'https://image.tmdb.org/t/p/w185/l4L9Q9k2r8V3t6hV4Oa7w6L3c6.jpg' },
    ],
    director: 'Matt Reeves',
    writers: ['Matt Reeves', 'Peter Craig', 'Bob Kane'],
    producers: ['Dylan Clark', 'Matt Reeves'],
    country: 'United States',
    language: 'English',
    synopsis: 'When a sadistic serial killer begins murdering key political figures in Gotham, Batman is forced to investigate the city underworld and confront his family past.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BMmU5NGJlMzAtMGNmOC00YjJjLTgyMzUtNjAyYmE4Njg5YWMyXkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BMmU5NGJlMzAtMGNmOC00YjJjLTgyMzUtNjAyYmE4Njg5YWMyXkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=mqqft2x_Aa4',
    keywords: ['detective', 'gotham city', 'serial killer', 'corruption', 'dc comics'],
    similarTitles: ['The Dark Knight', 'Joker', 'Se7en'],
  },
  {
    imdbId: 'tt9362722',
    title: 'Spider-Man: Across the Spider-Verse',
    originalTitle: 'Spider-Man: Across the Spider-Verse',
    releaseDate: '2023-06-02',
    year: 2023,
    rating: '8.5',
    imdbVotes: '380,000',
    certification: 'PG',
    duration: '2h 20m',
    genres: ['Action', 'Adventure', 'Sci-Fi'],
    cast: [
      { name: 'Shameik Moore', character: 'Miles Morales / Spider-Man', profileUrl: 'https://image.tmdb.org/t/p/w185/8A4PS5iG7olB2C6g8e6B6H6r8V4.jpg' },
      { name: 'Hailee Steinfeld', character: 'Gwen Stacy / Spider-Woman', profileUrl: 'https://image.tmdb.org/t/p/w185/8k2L9g4Q6L3c6C1L9Q9k2r8V3t6.jpg' },
      { name: 'Oscar Isaac', character: 'Miguel O\'Hara / Spider-Man 2099', profileUrl: 'https://image.tmdb.org/t/p/w185/j3L9g7L4K9V1r8T3e6B6H6r8V4.jpg' },
      { name: 'Jake Johnson', character: 'Peter B. Parker', profileUrl: 'https://image.tmdb.org/t/p/w185/l4L9Q9k2r8V3t6hV4Oa7w6L3c6.jpg' },
    ],
    director: 'Joaquim Dos Santos, Kemp Powers',
    writers: ['Phil Lord', 'Christopher Miller', 'Dave Callaham'],
    producers: ['Avi Arad', 'Amy Pascal', 'Phil Lord', 'Christopher Miller'],
    country: 'United States',
    language: 'English',
    synopsis: 'Miles Morales catapults across the Multiverse, where he encounters the Spider-Society charged with protecting its very existence from a catastrophic threat.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BNThiZjA3MjItZGY5Ni00ZmJhLWEwN2EtOTBlYTA4Y2E0M2ZmXkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BNThiZjA3MjItZGY5Ni00ZmJhLWEwN2EtOTBlYTA4Y2E0M2ZmXkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=cqGjhVJWtEg',
    keywords: ['multiverse', 'spider-man', 'spider-society', 'superhero', 'animation'],
    similarTitles: ['Spider-Man: Into the Spider-Verse', 'Spider-Man: No Way Home', 'The Incredibles'],
  },
  {
    imdbId: 'tt1856101',
    title: 'Blade Runner 2049',
    originalTitle: 'Blade Runner 2049',
    releaseDate: '2017-10-06',
    year: 2017,
    rating: '8.0',
    imdbVotes: '650,000',
    certification: 'R',
    duration: '2h 44m',
    genres: ['Sci-Fi', 'Cyberpunk', 'Thriller'],
    cast: [
      { name: 'Ryan Gosling', character: 'Officer K', profileUrl: 'https://image.tmdb.org/t/p/w185/lyUyVARQKhGxaxy0FbPJCQRpiaW.jpg' },
      { name: 'Harrison Ford', character: 'Rick Deckard', profileUrl: 'https://image.tmdb.org/t/p/w185/7CcoVFTogQE5nG4VTM59Z5xHjB.jpg' },
      { name: 'Ana de Armas', character: 'Joi', profileUrl: 'https://image.tmdb.org/t/p/w185/14xEMXh4w1K9k2r8V3t6hV4Oa7w.jpg' },
      { name: 'Jared Leto', character: 'Niander Wallace', profileUrl: 'https://image.tmdb.org/t/p/w185/8k2L9g4Q6L3c6C1L9Q9k2r8V3t6.jpg' },
    ],
    director: 'Denis Villeneuve',
    writers: ['Hampton Fancher', 'Michael Green', 'Philip K. Dick'],
    producers: ['Andrew A. Kosove', 'Broderick Johnson', 'Bud Yorkin'],
    country: 'United States',
    language: 'English',
    synopsis: 'Young Blade Runner K unearths a long-buried secret with the potential to plunge society into chaos, leading him on a quest to find former blade runner Rick Deckard.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=gCcx85zbxz4',
    keywords: ['cyberpunk', 'replicant', 'future', 'dystopia', 'artificial intelligence'],
    similarTitles: ['Blade Runner', 'Dune: Part Two', 'Arrival'],
  },
  {
    imdbId: 'tt1392190',
    title: 'Mad Max: Fury Road',
    originalTitle: 'Mad Max: Fury Road',
    releaseDate: '2015-05-15',
    year: 2015,
    rating: '8.1',
    imdbVotes: '1,100,000',
    certification: 'R',
    duration: '2h 00m',
    genres: ['Action', 'Adventure', 'Sci-Fi'],
    cast: [
      { name: 'Tom Hardy', character: 'Max Rockatansky', profileUrl: 'https://image.tmdb.org/t/p/w185/yVGF93vbhGhgWukRJ7KiVIz7LlK.jpg' },
      { name: 'Charlize Theron', character: 'Imperator Furiosa', profileUrl: 'https://image.tmdb.org/t/p/w185/1p3b4c9g4Q6L3c6C1L9Q9k2r8V3.jpg' },
      { name: 'Nicholas Hoult', character: 'Nux', profileUrl: 'https://image.tmdb.org/t/p/w185/8k2L9g4Q6L3c6C1L9Q9k2r8V3t6.jpg' },
      { name: 'Hugh Keays-Byrne', character: 'Immortan Joe', profileUrl: 'https://image.tmdb.org/t/p/w185/j3L9g7L4K9V1r8T3e6B6H6r8V4.jpg' },
    ],
    director: 'George Miller',
    writers: ['George Miller', 'Brendan McCarthy', 'Nico Lathouris'],
    producers: ['Doug Mitchell', 'George Miller'],
    country: 'Australia, United States',
    language: 'English',
    synopsis: 'In a post-apocalyptic wasteland, a woman rebels against a tyrannical ruler in search of her homeland with the aid of a group of prisoners and a drifter named Max.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BZDRkODJhOTgtOTc1OC00NTgzLTk4NjItNDgxZDY4YjlmNDY2XkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BZDRkODJhOTgtOTc1OC00NTgzLTk4NjItNDgxZDY4YjlmNDY2XkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=hEJnMQG9ev8',
    keywords: ['post-apocalyptic', 'wasteland', 'car chase', 'desert', 'survival'],
    similarTitles: ['Furiosa: A Mad Max Saga', 'Dune: Part Two', 'Terminator 2'],
  },
  {
    imdbId: 'tt1375666',
    title: 'Inception',
    originalTitle: 'Inception',
    releaseDate: '2010-07-16',
    year: 2010,
    rating: '8.8',
    imdbVotes: '2,600,000',
    certification: 'PG-13',
    duration: '2h 28m',
    genres: ['Action', 'Sci-Fi', 'Thriller'],
    cast: [
      { name: 'Leonardo DiCaprio', character: 'Dom Cobb', profileUrl: 'https://image.tmdb.org/t/p/w185/wo2hJpn04vbtmh0B9utCFdsQhxM.jpg' },
      { name: 'Joseph Gordon-Levitt', character: 'Arthur', profileUrl: 'https://image.tmdb.org/t/p/w185/4DalBpqK0nFf6v1L9Q9k2r8V3t6.jpg' },
      { name: 'Elliot Page', character: 'Ariadne', profileUrl: 'https://image.tmdb.org/t/p/w185/7CcoVFTogQE5nG4VTM59Z5xHjB.jpg' },
      { name: 'Tom Hardy', character: 'Eames', profileUrl: 'https://image.tmdb.org/t/p/w185/yVGF93vbhGhgWukRJ7KiVIz7LlK.jpg' },
    ],
    director: 'Christopher Nolan',
    writers: ['Christopher Nolan'],
    producers: ['Emma Thomas', 'Christopher Nolan'],
    country: 'United States',
    language: 'English',
    synopsis: 'A thief who steals corporate secrets through dream-sharing technology is given the inverse task of planting an idea into the subconscious of a powerful CEO.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=YoHD9XEInc0',
    keywords: ['dream', 'subconscious', 'heist', 'mind-bending', 'architecture'],
    similarTitles: ['Interstellar', 'The Matrix', 'Shutter Island'],
  },
  {
    imdbId: 'tt0816692',
    title: 'Interstellar',
    originalTitle: 'Interstellar',
    releaseDate: '2014-11-07',
    year: 2014,
    rating: '8.7',
    imdbVotes: '2,100,000',
    certification: 'PG-13',
    duration: '2h 49m',
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    cast: [
      { name: 'Matthew McConaughey', character: 'Joseph Cooper', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/3/8927.jpg' },
      { name: 'Anne Hathaway', character: 'Dr. Amelia Brand', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/254/635982.jpg' },
      { name: 'Jessica Chastain', character: 'Murphy Cooper', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/62/157467.jpg' },
      { name: 'Michael Caine', character: 'Professor John Brand', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/32/81180.jpg' },
    ],
    director: 'Christopher Nolan',
    writers: ['Jonathan Nolan', 'Christopher Nolan'],
    producers: ['Emma Thomas', 'Christopher Nolan', 'Lynda Obst'],
    country: 'United States',
    language: 'English',
    synopsis: 'When Earth becomes uninhabitable in the future, a former NASA pilot leads a team of explorers through a wormhole near Saturn to secure humanity a new home.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BYzdjMDAxZGItMjI2My00ODA1LTlkNzItOWFjMDU5ZDJlYWY3XkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BYzdjMDAxZGItMjI2My00ODA1LTlkNzItOWFjMDU5ZDJlYWY3XkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=zSWdZVtXT7E',
    keywords: ['space', 'wormhole', 'black hole', 'relativity', 'time travel'],
    similarTitles: ['Inception', 'Contact', '2001: A Space Odyssey'],
  },
  {
    imdbId: 'tt1745960',
    title: 'Top Gun: Maverick',
    originalTitle: 'Top Gun: Maverick',
    releaseDate: '2022-05-27',
    year: 2022,
    rating: '8.2',
    imdbVotes: '680,000',
    certification: 'PG-13',
    duration: '2h 10m',
    genres: ['Action', 'Drama'],
    cast: [
      { name: 'Tom Cruise', character: 'Capt. Pete "Maverick" Mitchell', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/31/79932.jpg' },
      { name: 'Miles Teller', character: 'Lt. Bradley "Rooster" Bradshaw', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/44/111815.jpg' },
      { name: 'Jennifer Connelly', character: 'Penny Benjamin', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/5/13303.jpg' },
      { name: 'Jon Hamm', character: 'Vice Adm. Beau "Cyclone" Simpson', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/1/4093.jpg' },
    ],
    director: 'Joseph Kosinski',
    writers: ['Ehren Kruger', 'Eric Warren Singer', 'Christopher McQuarrie'],
    producers: ['Jerry Bruckheimer', 'Tom Cruise', 'Christopher McQuarrie', 'David Ellison'],
    country: 'United States',
    language: 'English',
    synopsis: 'After thirty years as one of the Navy top aviators, Pete Maverick Mitchell must train a detachment of Top Gun graduates for a specialized mission against the clock.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BMDBkZDNjMWEtOTdmMi00NmExLTg5MmMtNTFlYTJlNWY5YTdmXkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BMDBkZDNjMWEtOTdmMi00NmExLTg5MmMtNTFlYTJlNWY5YTdmXkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=giXco2jaZ_4',
    keywords: ['fighter jet', 'navy pilot', 'dogfight', 'sequel', 'aviation'],
    similarTitles: ['Top Gun', 'Mission: Impossible - Fallout', 'First Man'],
  },
  {
    imdbId: 'tt2193021',
    title: 'Arrow',
    originalTitle: 'Arrow',
    releaseDate: '2012-10-10',
    year: 2012,
    rating: '7.5',
    imdbVotes: '440,000',
    certification: 'TV-14',
    duration: '42m / ep',
    genres: ['Action', 'Adventure', 'Crime', 'Drama', 'Sci-Fi'],
    cast: [
      { name: 'Stephen Amell', character: 'Oliver Queen / Green Arrow', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/506/1267106.jpg' },
      { name: 'Katie Cassidy', character: 'Laurel Lance / Black Canary', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/97/243909.jpg' },
      { name: 'David Ramsey', character: 'John Diggle / Spartan', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/1/2927.jpg' },
      { name: 'Emily Bett Rickards', character: 'Felicity Smoak / Overwatch', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/2/6079.jpg' },
    ],
    director: 'Greg Berlanti, Marc Guggenheim, Andrew Kreisberg',
    writers: ['Greg Berlanti', 'Marc Guggenheim', 'Andrew Kreisberg', 'Mort Weisinger', 'George Papp'],
    producers: ['Greg Berlanti', 'Marc Guggenheim', 'Andrew Kreisberg'],
    country: 'United States',
    language: 'English',
    synopsis: 'Spoiled billionaire playboy Oliver Queen is missing and presumed dead when his yacht is lost at sea. He returns five years later, a changed man, determined to clean up the city as a hooded vigilante armed with a bow.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BNjRlNjNlY2YtYzQxNS00ZTUzLTkwMTQtMjM0YjZlOWQwZmFkXkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BNjRlNjNlY2YtYzQxNS00ZTUzLTkwMTQtMjM0YjZlOWQwZmFkXkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=XQS7JSTpeU4',
    keywords: ['superhero', 'vigilante', 'dc comics', 'archer', 'secret identity'],
    similarTitles: ['The Flash', 'Daredevil', 'Gotham'],
    contentType: 'series',
  },
  {
    imdbId: 'tt0944947',
    title: 'Game of Thrones',
    originalTitle: 'Game of Thrones',
    releaseDate: '2011-04-17',
    year: 2011,
    rating: '9.2',
    imdbVotes: '2,300,000',
    certification: 'TV-MA',
    duration: '57m / ep',
    genres: ['Action', 'Adventure', 'Drama', 'Fantasy'],
    cast: [
      { name: 'Emilia Clarke', character: 'Daenerys Targaryen', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/460/1150100.jpg' },
      { name: 'Kit Harington', character: 'Jon Snow', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/1/3229.jpg' },
      { name: 'Peter Dinklage', character: 'Tyrion Lannister', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/593/1483516.jpg' },
      { name: 'Lena Headey', character: 'Cersei Lannister', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/458/1145115.jpg' },
    ],
    director: 'David Benioff, D.B. Weiss',
    writers: ['David Benioff', 'D.B. Weiss', 'George R.R. Martin'],
    producers: ['David Benioff', 'D.B. Weiss', 'Carolyn Strauss'],
    country: 'United States, United Kingdom',
    language: 'English',
    synopsis: 'Nine noble families fight for control over the lands of Westeros, while an ancient enemy returns after being dormant for millennia.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BNGYxOGJkMjItZjVkZC00OGEzLWExNjktOTZmNGZhZmRlMTk2XkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BNGYxOGJkMjItZjVkZC00OGEzLWExNjktOTZmNGZhZmRlMTk2XkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=KPLWWIOCOOQ',
    keywords: ['iron throne', 'dragons', 'medieval fantasy', 'dynasty', 'white walkers'],
    similarTitles: ['House of the Dragon', 'The Witcher', 'Vikings'],
    contentType: 'series',
  },
];

function formatDurationMinutes(mins) {
  if (!mins || Number.isNaN(mins)) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

async function fetchExternalMetadata(rawQuery) {
  const query = String(rawQuery || '').trim();
  if (!query) return null;

  // 1. Dual TMDB + OMDb API Auto-Fetch Engine (Phase 9)
  const dualResult = await fetchDualApiMetadata(query);
  if (dualResult) return dualResult;

  // 2. Built-in rich cinema dictionary (works offline and gives full plots/ratings)
  const qLower = query.toLowerCase();
  const dictHit = METADATA_DICTIONARY.find(
    (m) => m.imdbId.toLowerCase() === qLower || m.title.toLowerCase().includes(qLower)
  );
  if (dictHit) return { ...dictHit, source: 'dictionary' };

  // 3. Public TVMaze API for TV Series (No API key needed)
  try {
    const tvHit = await fetchTvMazeMetadata(query);
    if (tvHit && tvHit.synopsis) return tvHit;
  } catch {}

  // 4. Public key-free IMDb suggestion + optional iTunes Search enrichment (title queries only)
  const isImdbId = /^tt\d+$/i.test(query);
  const firstChar = (qLower.replace(/[^a-z0-9]/g, '')[0] || 'a');
  const imdbUrl = `https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encodeURIComponent(query)}.json`;
  const [imdbResult, itunesResult] = await Promise.allSettled([
    fetch(imdbUrl, { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null)),
    isImdbId
      ? Promise.resolve(null)
      : fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=movie&limit=3`, {
          signal: AbortSignal.timeout(5000),
        }).then((r) => (r.ok ? r.json() : null)),
  ]);

  const imdbList = imdbResult.status === 'fulfilled' && imdbResult.value?.d ? imdbResult.value.d : [];
  const imdbHit = (isImdbId
    ? imdbList.find((x) => String(x.id || '').toLowerCase() === qLower)
    : null)
    || imdbList.find((x) => x.qid === 'movie' || x.q === 'feature' || x.qid === 'tvSeries')
    || imdbList[0];

  const itResults = itunesResult.status === 'fulfilled' && Array.isArray(itunesResult.value?.results) ? itunesResult.value.results : [];
  const itHit = !isImdbId
    ? (itResults.find((x) => ['feature-movie', 'tv-episode', 'tv-season'].includes(x.kind || x.wrapperType)) || itResults[0])
    : null;

  if (!imdbHit && !itHit) return null;

  const rawPoster = imdbHit?.i?.imageUrl || (itHit?.artworkUrl100 ? itHit.artworkUrl100.replace('100x100bb', '600x900bb') : '');
  const sizedPoster = rawPoster.includes('._V1_')
    ? rawPoster.replace(/\._V1_.*?\.jpg$/i, '._V1_UX500_.jpg')
    : rawPoster;

  const castStr = imdbHit?.s || '';
  const mins = itHit?.trackTimeMillis ? Math.round(itHit.trackTimeMillis / 60000) : null;
  const relDate = itHit?.releaseDate ? itHit.releaseDate.slice(0, 10) : '';
  const isSeries = imdbHit?.qid === 'tvSeries' || imdbHit?.qid === 'tvMiniSeries' || itHit?.kind === 'tv-episode' || itHit?.wrapperType === 'tv-season';

  return {
    source: 'imdb-suggestion',
    imdbId: imdbHit?.id || (isImdbId ? query : ''),
    title: imdbHit?.l || itHit?.trackName || itHit?.collectionName || query,
    originalTitle: imdbHit?.l || itHit?.trackName || query,
    releaseDate: relDate,
    year: imdbHit?.y || (itHit?.releaseDate ? new Date(itHit.releaseDate).getUTCFullYear() : null),
    rating: '',
    imdbVotes: '',
    certification: '',
    duration: formatDurationMinutes(mins) || '',
    genres: itHit?.primaryGenreName ? [itHit.primaryGenreName] : [],
    cast: castStr ? castStr.split(',').map((s) => ({ name: s.trim(), character: '', profileUrl: '' })) : [],
    director: (!isImdbId && itHit?.artistName) ? itHit.artistName : '',
    writers: (!isImdbId && itHit?.artistName) ? [itHit.artistName] : [],
    producers: [],
    country: '',
    language: '',
    synopsis: itHit?.longDescription || itHit?.shortDescription || '',
    posterNormal: sizedPoster,
    posterLow: sizedPoster,
    backdropUrl: sizedPoster,
    trailerUrl: '',
    keywords: itHit?.primaryGenreName ? [itHit.primaryGenreName] : [],
    similarTitles: [],
    contentType: isSeries ? 'series' : 'movie',
  };
}

// ─── GET /api/v1/movies/stats/summary (admin analytics summary) ────────────
router.get('/stats/summary', requireApiKey, async (req, res) => {
  try {
    let all;
    if (isDbConnected()) {
      all = await Movie.find().lean();
    } else {
      all = await readJsonCatalog();
    }
    const totalTitles = all.length;
    const seriesCount = all.filter((m) => m.contentType === 'series').length;
    const moviesCount = totalTitles - seriesCount;
    const totalViews = all.reduce((sum, m) => sum + (Number(m.views) || 0), 0);
    let topTitle = 'N/A';
    if (all.length > 0) {
      const sorted = [...all].sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0));
      topTitle = sorted[0].title || 'N/A';
    }
    const storageMode = isDbConnected() ? 'MongoDB' : 'JSON Store';
    let totalPeople = 0;
    try {
      if (isDbConnected()) {
        totalPeople = await Person.countDocuments({
          name: { $nin: ['', '[object Object]'] },
          slug: { $ne: 'object-object' },
        });
      } else {
        totalPeople = (await readJsonPeople()).length;
      }
    } catch {
      totalPeople = 0;
    }

    res.json({
      totalTitles,
      moviesCount,
      seriesCount,
      totalViews,
      topTitle,
      totalPeople,
      storageMode,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/v1/movies/lookup/:query  (must stay BEFORE /:id) ──────────────
router.get('/lookup/:query', async (req, res) => {
  try {
    const query = decodeURIComponent(req.params.query || '').trim();
    if (!query) return res.status(400).json({ error: 'Search query or IMDb ID is required.' });

    const metadata = await fetchExternalMetadata(query);
    if (!metadata) {
      return res.status(404).json({ error: `No metadata found for "${query}".` });
    }
    const hasTmdbKey = Boolean(process.env.TMDB_API_KEY && process.env.TMDB_API_KEY.trim());
    const hasOmdbKey = Boolean(process.env.OMDB_API_KEY && process.env.OMDB_API_KEY.trim());
    const missingApiKeys = !hasTmdbKey && !hasOmdbKey;
    const isLimitedFallback = metadata.source === 'imdb-suggestion' || (missingApiKeys && metadata.source !== 'tvmaze' && metadata.source !== 'dictionary');

    res.json({
      data: metadata,
      meta: {
        source: metadata.source || 'fallback',
        limitedFallback: isLimitedFallback,
        missingApiKeys,
        warning: isLimitedFallback
          ? 'Limited data fetched — add TMDB_API_KEY / OMDB_API_KEY in server/.env for full metadata.'
          : '',
      },
    });
  } catch (err) {
    res.status(502).json({ error: `Metadata lookup failed: ${err.message}` });
  }
});

// ─── GET /api/v1/movies ─────────────────────────────────────────────────────
const TMDB_TRENDING_TTL_MS = 30 * 60 * 1000;
let tmdbTrendingCache = {
  fetchedAt: 0,
  byTmdbId: new Map(),
  byTitleYear: new Map(),
  byTitle: new Map(),
};
let tmdbTrendingInFlight = null;

function normTrendingKey(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function getCachedTmdbTrendingMap() {
  const now = Date.now();
  if (tmdbTrendingCache.fetchedAt && now - tmdbTrendingCache.fetchedAt < TMDB_TRENDING_TTL_MS) {
    return tmdbTrendingCache;
  }

  const tmdbKey = process.env.TMDB_API_KEY;
  if (!tmdbKey) return tmdbTrendingCache;

  if (tmdbTrendingInFlight) return tmdbTrendingInFlight;

  tmdbTrendingInFlight = (async () => {
    try {
      const url = `https://api.themoviedb.org/3/trending/all/week?api_key=${encodeURIComponent(tmdbKey)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (!res.ok) return tmdbTrendingCache;

      const data = await res.json();
      const results = Array.isArray(data.results) ? data.results : [];
      const byTmdbId = new Map();
      const byTitleYear = new Map();
      const byTitle = new Map();

      results.forEach((item, index) => {
        const rank = index + 1;
        const boost = Math.max(24, (22 - rank) * 12);
        const info = { rank, boost, popularity: Number(item.popularity || 0) };
        if (item.id) byTmdbId.set(String(item.id), info);

        const rawDate = item.release_date || item.first_air_date || '';
        const year = rawDate ? String(rawDate).slice(0, 4) : '';
        const titles = [item.title, item.name, item.original_title, item.original_name].filter(Boolean);
        titles.forEach((t) => {
          const norm = normTrendingKey(t);
          if (!norm) return;
          if (!byTitle.has(norm)) byTitle.set(norm, info);
          if (year) {
            const ty = `${norm}|${year}`;
            if (!byTitleYear.has(ty)) byTitleYear.set(ty, info);
          }
        });
      });

      tmdbTrendingCache = { fetchedAt: Date.now(), byTmdbId, byTitleYear, byTitle };
    } catch {
      // Keep stale cache gracefully if offline or TMDB is temporarily unreachable
    } finally {
      tmdbTrendingInFlight = null;
    }
    return tmdbTrendingCache;
  })();

  return tmdbTrendingInFlight;
}

function computeHybridTrending(movie, tmdbCache) {
  const views = Number(movie.views || 0);
  const audienceScore = views * 10;

  let recencyBoost = 0;
  const viewedAt = movie.lastViewedAt ? new Date(movie.lastViewedAt).getTime() : 0;
  if (viewedAt) {
    const ageHours = (Date.now() - viewedAt) / (1000 * 60 * 60);
    if (ageHours <= 48) recencyBoost = 35;
    else if (ageHours <= 168) recencyBoost = 15;
  }

  let tmdbMatch = null;
  if (movie.tmdbId && tmdbCache.byTmdbId.has(String(movie.tmdbId))) {
    tmdbMatch = tmdbCache.byTmdbId.get(String(movie.tmdbId));
  } else {
    const yearStr = movie.year ? String(movie.year) : '';
    const candidates = [movie.title, movie.originalTitle].filter(Boolean);
    for (const c of candidates) {
      const norm = normTrendingKey(c);
      if (!norm) continue;
      if (yearStr && tmdbCache.byTitleYear.has(`${norm}|${yearStr}`)) {
        tmdbMatch = tmdbCache.byTitleYear.get(`${norm}|${yearStr}`);
        break;
      }
      if (tmdbCache.byTitle.has(norm)) {
        tmdbMatch = tmdbCache.byTitle.get(norm);
        break;
      }
    }
  }

  const tmdbBoost = tmdbMatch ? tmdbMatch.boost : 0;
  const numericRating = parseFloat(movie.rating) || 0;
  const baselineScore = numericRating * 2 + (movie.isFeatured ? 8 : 0) + (Number(movie.year) >= 2023 ? 5 : 0);
  const trendingScore = Math.round((audienceScore + recencyBoost + tmdbBoost + baselineScore) * 10) / 10;

  return {
    ...movie,
    trendingScore,
    tmdbTrendingRank: tmdbMatch ? tmdbMatch.rank : null,
    isTmdbTrending: Boolean(tmdbMatch),
  };
}

async function enrichWithHybridTrending(movies = []) {
  const tmdbCache = await getCachedTmdbTrendingMap();
  return movies.map((m) => computeHybridTrending(m, tmdbCache));
}

router.get('/', async (req, res) => {
  try {
    if (isDbConnected()) {
      const filter = {};
      if (req.query.genre)    filter.genres     = { $regex: req.query.genre, $options: 'i' };
      if (req.query.section)  filter.section    = req.query.section;
      if (req.query.featured) filter.isFeatured = req.query.featured === 'true';

      const rawMovies = await Movie.find(filter).sort({ isFeatured: -1, createdAt: -1 }).lean();
      const movies = await enrichWithHybridTrending(rawMovies);
      return res.json({ count: movies.length, source: 'mongodb', data: movies });
    }

    const allJson = await readJsonCatalog();
    const filtered = await enrichWithHybridTrending(filterJsonMovies(allJson, req.query));
    return res.json({ count: filtered.length, source: 'json', data: filtered });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/v1/movies/:id  (by _id, slug, or imdbId) ─────────────────────
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (isDbConnected()) {
      const movie = mongoose.Types.ObjectId.isValid(id)
        ? await Movie.findById(id).lean()
        : await Movie.findOne({ $or: [{ slug: id }, { imdbId: id }] }).lean();
      if (!movie) return res.status(404).json({ error: 'Movie not found.' });
      return res.json({ data: movie });
    }

    const allJson = await readJsonCatalog();
    const movie = allJson.find((m) => m._id === id || m.slug === id || m.imdbId === id);
    if (!movie) return res.status(404).json({ error: 'Movie not found.' });
    return res.json({ data: movie });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/v1/movies/reset  (admin — restore curated real blockbusters) ──
router.post('/reset', requireApiKey, async (req, res) => {
  try {
    const seedDocs = buildCuratedSeedDocs();

    if (isDbConnected()) {
      await Movie.deleteMany({});
      await Movie.insertMany(seedDocs.map(({ _id, ...rest }) => rest));
      const synced = await syncDbToJson();
      await syncAllCatalogPeople(synced);
      return res.json({ message: 'Catalog restored to curated cinema titles.', count: synced.length, data: synced });
    }

    await writeJsonCatalog(seedDocs);
    await syncAllCatalogPeople(seedDocs);
    return res.json({ message: 'JSON catalog restored to curated cinema titles.', count: seedDocs.length, data: seedDocs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/v1/movies  (admin) ───────────────────────────────────────────
router.post('/', requireApiKey, async (req, res) => {
  try {
    const payload = normalizePayload(req.body);
    if (!payload.title || !payload.hlsUrl) {
      return res.status(400).json({ error: 'Title and HLS Stream URL are required.' });
    }

    if (isDbConnected()) {
      if (payload.isFeatured) {
        await Movie.updateMany({}, { isFeatured: false });
      }
      // Ensure unique slug if duplicate title added
      const exists = await Movie.findOne({ slug: payload.slug });
      if (exists) payload.slug = `${payload.slug}-${Date.now().toString(36)}`;

      const created = await Movie.create(payload);
      await syncDbToJson();
      await syncMoviePeople(created);
      return res.status(201).json({ data: created });
    }

    const allJson = await readJsonCatalog();
    if (payload.isFeatured) {
      allJson.forEach((m) => { m.isFeatured = false; });
    }
    const slugTaken = allJson.some((m) => m.slug === payload.slug);
    if (slugTaken) payload.slug = `${payload.slug}-${Date.now().toString(36)}`;

    const now = new Date().toISOString();
    const doc = {
      _id: crypto.randomUUID(),
      ...payload,
      views: 0,
      createdAt: now,
      updatedAt: now,
    };

    allJson.unshift(doc);
    await writeJsonCatalog(allJson);
    await syncMoviePeople(doc);
    return res.status(201).json({ data: doc });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ─── PUT /api/v1/movies/:id  (admin) ────────────────────────────────────────
router.put('/:id', requireApiKey, async (req, res) => {
  try {
    const { id } = req.params;

    if (isDbConnected()) {
      const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id };
      const existing = await Movie.findOne(query);
      if (!existing) return res.status(404).json({ error: 'Movie not found.' });

      const payload = normalizePayload(req.body, existing);
      if (payload.isFeatured) {
        await Movie.updateMany({ _id: { $ne: existing._id } }, { isFeatured: false });
      }

      const updated = await Movie.findByIdAndUpdate(existing._id, payload, {
        new: true,
        runValidators: true,
      });
      await syncDbToJson();
      await syncMoviePeople(updated);
      return res.json({ data: updated });
    }

    const allJson = await readJsonCatalog();
    const idx = allJson.findIndex((m) => m._id === id || m.slug === id);
    if (idx === -1) return res.status(404).json({ error: 'Movie not found.' });

    const payload = normalizePayload(req.body, allJson[idx]);
    if (payload.isFeatured) {
      allJson.forEach((m, i) => {
        if (i !== idx) m.isFeatured = false;
      });
    }

    allJson[idx] = {
      ...allJson[idx],
      ...payload,
      updatedAt: new Date().toISOString(),
    };
    await writeJsonCatalog(allJson);
    await syncMoviePeople(allJson[idx]);
    return res.json({ data: allJson[idx] });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ─── POST /api/v1/movies/:id/view  (increment view counter + recency timestamp) ───
router.post('/:id/view', async (req, res) => {
  try {
    const { id } = req.params;
    const now = new Date();
    if (isDbConnected()) {
      const q = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id };
      await Movie.findOneAndUpdate(q, { $inc: { views: 1 }, $set: { lastViewedAt: now } });
      return res.json({ ok: true });
    }
    const all = await readJsonCatalog();
    const idx = all.findIndex((m) => m._id === id || m.slug === id);
    if (idx !== -1) {
      all[idx].views = (all[idx].views || 0) + 1;
      all[idx].lastViewedAt = now.toISOString();
      await writeJsonCatalog(all);
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/v1/movies/:id/comments  (public — user comment submission) ────
router.post('/:id/comments', async (req, res) => {
  try {
    const { id } = req.params;
    const { valid, errors, clean } = validateCommentFields(req.body || {});
    if (!valid) {
      const firstError = errors.name || errors.email || errors.comment || 'Please check your input fields.';
      return res.status(400).json({ error: firstError, fieldErrors: errors });
    }

    const newComment = {
      _id: new mongoose.Types.ObjectId().toString(),
      name: clean.name.slice(0, 80),
      email: clean.email.slice(0, 120),
      comment: clean.comment.slice(0, 1000),
      createdAt: new Date().toISOString(),
    };

    if (isDbConnected()) {
      const q = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id };
      const updated = await Movie.findOneAndUpdate(
        q,
        { $push: { comments: newComment } },
        { new: true }
      );
      if (!updated) return res.status(404).json({ error: 'Movie not found.' });
      await syncDbToJson();
      return res.status(201).json({ ok: true, comment: newComment });
    }

    const all = await readJsonCatalog();
    const idx = all.findIndex((m) => m._id === id || m.slug === id);
    if (idx === -1) return res.status(404).json({ error: 'Movie not found.' });

    if (!Array.isArray(all[idx].comments)) all[idx].comments = [];
    all[idx].comments.unshift(newComment);
    await writeJsonCatalog(all);

    res.status(201).json({ ok: true, comment: newComment });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/v1/movies/:id/comments  (public — list comments for title) ─────
router.get('/:id/comments', async (req, res) => {
  try {
    const { id } = req.params;
    if (isDbConnected()) {
      const q = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id };
      const movie = await Movie.findOne(q).select('comments title').lean();
      if (!movie) return res.status(404).json({ error: 'Movie not found.' });
      return res.json({ comments: movie.comments || [] });
    }

    const all = await readJsonCatalog();
    const movie = all.find((m) => m._id === id || m.slug === id);
    if (!movie) return res.status(404).json({ error: 'Movie not found.' });

    res.json({ comments: movie.comments || [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── DELETE /api/v1/movies  (admin — clear all movies) ──────────────────────
router.delete('/', requireApiKey, async (req, res) => {
  try {
    if (isDbConnected()) {
      await Movie.deleteMany({});
    }
    await writeJsonCatalog([]);
    await cleanupOrphanedPeople();
    res.json({ message: 'All movies removed from catalog.', count: 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── DELETE /api/v1/movies/:id  (admin) ─────────────────────────────────────
router.delete('/:id', requireApiKey, async (req, res) => {
  try {
    const { id } = req.params;

    if (isDbConnected()) {
      const deleted = mongoose.Types.ObjectId.isValid(id)
        ? await Movie.findByIdAndDelete(id)
        : await Movie.findOneAndDelete({ slug: id });
      if (!deleted) return res.status(404).json({ error: 'Movie not found.' });
      await syncDbToJson();
      await removeMovieFromPeople(deleted._id || deleted.slug || deleted.title);
      return res.json({ message: 'Movie deleted.', id });
    }

    const allJson = await readJsonCatalog();
    const targetMovie = allJson.find((m) => m._id === id || m.slug === id);
    const next = allJson.filter((m) => m._id !== id && m.slug !== id);
    if (next.length === allJson.length) {
      return res.status(404).json({ error: 'Movie not found.' });
    }

    await writeJsonCatalog(next);
    if (targetMovie) {
      await removeMovieFromPeople(targetMovie._id || targetMovie.slug || targetMovie.title);
    } else {
      await removeMovieFromPeople(id);
    }
    return res.json({ message: 'Movie deleted.', id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * Backfills missing 6-category taxonomy fields across MongoDB and JSON catalog.
 */
export async function backfillCatalogTaxonomy() {
  let updatedCount = 0;
  if (isDbConnected()) {
    const docs = await Movie.find();
    for (const doc of docs) {
      const tax = inferMovieTaxonomy(doc.toObject(), { preserveManual: true });
      const needsUpdate =
        !doc.filmIndustry ||
        !doc.audienceRating ||
        !Array.isArray(doc.formatMedium) || doc.formatMedium.length === 0 ||
        !Array.isArray(doc.productionScale) || doc.productionScale.length === 0 ||
        !Array.isArray(doc.subGenres) || doc.subGenres.length === 0;
      if (needsUpdate) {
        doc.genres = tax.genres;
        doc.formatMedium = tax.formatMedium;
        doc.filmIndustry = tax.filmIndustry;
        doc.audienceRating = tax.audienceRating;
        doc.productionScale = tax.productionScale;
        doc.subGenres = tax.subGenres;
        await doc.save();
        updatedCount++;
      }
    }
    if (updatedCount > 0) await syncDbToJson();
  } else {
    const allJson = await readJsonCatalog();
    const next = allJson.map((m) => {
      const needsUpdate =
        !m.filmIndustry ||
        !m.audienceRating ||
        !Array.isArray(m.formatMedium) || m.formatMedium.length === 0 ||
        !Array.isArray(m.productionScale) || m.productionScale.length === 0 ||
        !Array.isArray(m.subGenres) || m.subGenres.length === 0;
      if (!needsUpdate) return m;
      updatedCount++;
      return { ...m, ...inferMovieTaxonomy(m, { preserveManual: true }) };
    });
    if (updatedCount > 0) await writeJsonCatalog(next);
  }
  if (updatedCount > 0) {
    console.log(`[Taxonomy Backfill] Categorized ${updatedCount} catalog titles.`);
  }
}

export default router;
