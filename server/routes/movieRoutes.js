// server/routes/movieRoutes.js
import { Router } from 'express';
import mongoose from 'mongoose';
import fsSync from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import Movie from '../models/Movie.js';
import Person from '../models/Person.js';
import { requireApiKey } from '../middleware/auth.js';
import { isDbConnected, slugify as sharedSlugify, readJsonFileSafe, writeJsonFileAtomic } from '../utils/dbHelpers.js';
import { inferMovieTaxonomy, computeStreamQualityInfo, normalizeAudienceRatingValue } from '../../js/taxonomy.js';
import { validateCommentFields, validateMovieStreamSelection } from '../../js/validation.js';
import { syncMoviePeople, syncAllCatalogPeople, removeMovieFromPeople, cleanupOrphanedPeople, readJsonPeople } from '../services/peopleService.js';
import { fetchExternalMetadata } from '../services/metadataService.js';
import { syncHomePageConfigAutoFill } from './homepageRoutes.js';

const router = Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JSON_STORE_PATH = path.join(__dirname, '../data/movies.json');

// ─── Storage Helpers (MongoDB primary + JSON automatic persistence) ─────────

async function readJsonCatalog() {
  const parsed = await readJsonFileSafe(JSON_STORE_PATH, [], { throwOnParseOrIo: true });
  return Array.isArray(parsed) ? parsed : [];
}

function writeJsonCatalog(movies) {
  return writeJsonFileAtomic(JSON_STORE_PATH, movies);
}

async function syncDbToJson() {
  const docs = await Movie.find().sort({ isFeatured: -1, createdAt: -1 }).lean();
  await writeJsonCatalog(docs);
  return docs;
}

function slugify(text) {
  return sharedSlugify(text, 'movie');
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

  const resolution = body.resolution !== undefined ? String(body.resolution || '').trim() : String(existing?.resolution || '').trim();
  const videoSource = body.videoSource !== undefined ? String(body.videoSource || '').trim() : String(existing?.videoSource || '').trim();
  const isReencoded = body.isReencoded !== undefined ? Boolean(body.isReencoded) : Boolean(existing?.isReencoded);
  const techTags = Array.isArray(body.techTags)
    ? body.techTags.map((s) => String(s || '').trim()).filter(Boolean)
    : Array.isArray(existing?.techTags)
      ? existing.techTags.map((s) => String(s || '').trim()).filter(Boolean)
      : [];
  const rawQuality = body.quality !== undefined ? String(body.quality || '').trim() : String(existing?.quality || '').trim();
  const streamQuality = computeStreamQualityInfo({
    resolution,
    videoSource,
    isReencoded,
    techTags,
    quality: rawQuality,
  });

  const basePayload = {
    title,
    slug: body.slug ? slugify(body.slug) : existing?.slug || slugify(title),
    imdbId: (body.imdbId ?? existing?.imdbId ?? '').trim(),
    year: body.year !== undefined ? Number(body.year) || null : existing?.year ?? null,
    rating: String(body.rating ?? existing?.rating ?? 'NR').trim(),
    duration: (body.duration ?? existing?.duration ?? '').trim(),
    quality: streamQuality.isConfigured ? streamQuality.cardBadge : rawQuality,
    resolution,
    videoSource,
    effectiveSource: streamQuality.effectiveSource,
    isReencoded,
    techTags,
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
    isFeatured: body.isHero !== undefined
      ? Boolean(body.isHero)
      : (body.isFeatured !== undefined ? Boolean(body.isFeatured) : Boolean(existing?.isFeatured)),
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
    audienceRating: normalizeAudienceRatingValue(
      body.audienceRating !== undefined
        ? String(body.audienceRating || '').trim()
        : (existing?.audienceRating || '').trim()
    ),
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

// Production mode: auto-seeding dummy blockbusters is disabled. Empty store remains [] cleanly.
const PEOPLE_STORE_PATH = path.join(__dirname, '../data/people.json');
if (!fsSync.existsSync(JSON_STORE_PATH)) {
  writeJsonCatalog([]).catch((err) => {
    console.error('[Cinehub] Initial empty catalog creation error:', err.message);
  });
}

// Metadata dictionary and external lookup logic live in ../services/metadataService.js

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
      if (req.query.genre) filter.genres = { $regex: req.query.genre, $options: 'i' };
      if (req.query.section) filter.section = req.query.section;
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

// ─── POST /api/v1/movies  (admin) ───────────────────────────────────────────
router.post('/', requireApiKey, async (req, res) => {
  try {
    const payload = normalizePayload(req.body);
    if (!payload.title) {
      return res.status(400).json({ error: 'Title is required.' });
    }
    const streamCheck = validateMovieStreamSelection(payload);
    if (!streamCheck.valid) {
      return res.status(400).json({
        error: `Please select ${streamCheck.missing.join(', ')} in Configure Video Stream & Sources.`,
        fieldErrors: streamCheck.errors,
      });
    }

    if (isDbConnected()) {
      // Ensure unique slug if duplicate title added
      const exists = await Movie.findOne({ slug: payload.slug });
      if (exists) payload.slug = `${payload.slug}-${Date.now().toString(36)}`;

      const created = await Movie.create(payload);
      await syncDbToJson();
      await syncMoviePeople(created);
      await syncHomePageConfigAutoFill();
      return res.status(201).json({ data: created });
    }

    const allJson = await readJsonCatalog();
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
    await syncHomePageConfigAutoFill(allJson);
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
      const streamFieldsSubmitted = req.body?.hlsUrl !== undefined || req.body?.resolution !== undefined || req.body?.videoSource !== undefined;
      if (streamFieldsSubmitted) {
        const streamCheck = validateMovieStreamSelection(payload);
        if (!streamCheck.valid) {
          return res.status(400).json({
            error: `Please select ${streamCheck.missing.join(', ')} in Configure Video Stream & Sources.`,
            fieldErrors: streamCheck.errors,
          });
        }
      }
      if (req.body?.resetOthersHero && payload.isFeatured) {
        await Movie.updateMany({ _id: { $ne: existing._id } }, { $set: { isFeatured: false } });
      }

      const updated = await Movie.findByIdAndUpdate(existing._id, payload, {
        new: true,
        runValidators: true,
      });
      await syncDbToJson();
      await syncMoviePeople(updated);
      await syncHomePageConfigAutoFill();
      return res.json({ data: updated });
    }

    const allJson = await readJsonCatalog();
    const idx = allJson.findIndex((m) => m._id === id || m.slug === id);
    if (idx === -1) return res.status(404).json({ error: 'Movie not found.' });

    const payload = normalizePayload(req.body, allJson[idx]);
    const streamFieldsSubmitted = req.body?.hlsUrl !== undefined || req.body?.resolution !== undefined || req.body?.videoSource !== undefined;
    if (streamFieldsSubmitted) {
      const streamCheck = validateMovieStreamSelection(payload);
      if (!streamCheck.valid) {
        return res.status(400).json({
          error: `Please select ${streamCheck.missing.join(', ')} in Configure Video Stream & Sources.`,
          fieldErrors: streamCheck.errors,
        });
      }
    }
    if (req.body?.resetOthersHero && payload.isFeatured) {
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
    await syncHomePageConfigAutoFill(allJson);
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
