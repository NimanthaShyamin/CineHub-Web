// server/services/peopleService.js
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { fileURLToPath } from 'url';
import Person from '../models/Person.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PEOPLE_JSON_PATH = path.join(__dirname, '../data/people.json');
const MOVIES_JSON_PATH = path.join(__dirname, '../data/movies.json');

let writeQueue = Promise.resolve();

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export function slugify(text) {
  return String(text || 'person')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * Infers cinematic industry tag from movie country and language metadata.
 */
export function inferIndustry(country = '', language = '') {
  const c = String(country || '').toLowerCase();
  const l = String(language || '').toLowerCase();

  if (l.includes('tamil')) return 'Kollywood';
  if (c.includes('india') || l.includes('hindi')) return 'Bollywood';
  if (l.includes('telugu')) return 'Tollywood';
  if (c.includes('korea') || l.includes('korean')) return 'Korean';
  if (c.includes('sri lanka') || l.includes('sinhala')) return 'Sri Lankan';
  if (c.includes('japan') || l.includes('japanese')) return 'Anime / Japanese';
  if (c.includes('france') || c.includes('germany') || c.includes('spain') || c.includes('italy') || c.includes('sweden')) return 'European';
  if (c.includes('hong kong') || c.includes('china') || l.includes('cantonese') || l.includes('mandarin')) return 'Asian Cinema';
  return 'Hollywood';
}

export async function readJsonPeople() {
  try {
    const raw = await fs.readFile(PEOPLE_JSON_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const valid = Array.isArray(parsed) ? parsed.filter((p) => p.name && p.name !== '[object Object]' && p.slug !== 'object-object') : [];
    return valid;
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

export function writeJsonPeople(people) {
  const payload = JSON.stringify(people, null, 2) + '\n';
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(path.dirname(PEOPLE_JSON_PATH), { recursive: true });
    await fs.writeFile(PEOPLE_JSON_PATH, payload, 'utf8');
  });
  return writeQueue;
}

export async function syncPeopleDbToJson() {
  if (!isDbConnected()) return readJsonPeople();
  const docs = await Person.find().sort({ name: 1 }).lean();
  await writeJsonPeople(docs);
  return docs;
}

/**
 * Extracts normalized person descriptors from a movie payload.
 * Handles structured cast [{ name, character, profileUrl }] and plain string lists.
 */
export function extractPeopleFromMovie(movie) {
  const peopleMap = new Map();

  function addPerson(name, role, character = '', profileUrl = '') {
    const cleanName = String(name || '').trim();
    if (!cleanName || cleanName.toUpperCase() === 'N/A' || cleanName.includes('[object Object]')) return;
    const slug = slugify(cleanName);
    if (!slug || slug === 'object-object') return;

    if (!peopleMap.has(slug)) {
      peopleMap.set(slug, {
        name: cleanName,
        slug,
        roles: new Set([role]),
        character: String(character || '').trim(),
        profileUrl: String(profileUrl || '').trim(),
      });
    } else {
      const existing = peopleMap.get(slug);
      existing.roles.add(role);
      if (!existing.profileUrl && profileUrl) {
        existing.profileUrl = String(profileUrl).trim();
      }
      if (!existing.character && character) {
        existing.character = String(character).trim();
      }
    }
  }

  // 1. Cast
  const rawCast = Array.isArray(movie.cast)
    ? movie.cast
    : String(movie.cast || '').split(',').map((s) => s.trim()).filter(Boolean);

  rawCast.forEach((item) => {
    if (typeof item === 'object' && item !== null) {
      addPerson(item.name, 'actor', item.character, item.profileUrl);
    } else if (typeof item === 'string') {
      addPerson(item, 'actor');
    }
  });

  // 2. Directors
  const directors = Array.isArray(movie.director)
    ? movie.director
    : String(movie.director || '').split(',').map((s) => s.trim()).filter(Boolean);
  directors.forEach((d) => addPerson(d, 'director'));

  // 3. Writers
  const writers = Array.isArray(movie.writers)
    ? movie.writers
    : String(movie.writers || '').split(',').map((s) => s.trim()).filter(Boolean);
  writers.forEach((w) => addPerson(w, 'writer'));

  // 4. Producers
  const producers = Array.isArray(movie.producers)
    ? movie.producers
    : String(movie.producers || '').split(',').map((s) => s.trim()).filter(Boolean);
  producers.forEach((p) => addPerson(p, 'producer'));

  return Array.from(peopleMap.values()).map((p) => ({
    ...p,
    roles: Array.from(p.roles),
  }));
}

/**
 * Upserts all people involved in a specific movie and links the movie to their filmography.
 */
export async function syncMoviePeople(movie) {
  if (!movie || !movie.title) return;

  const movieId = String(movie._id || movie.id || '');
  const movieSlug = String(movie.slug || slugify(movie.title));
  const movieYear = movie.year ? Number(movie.year) : null;
  const posterNormal = String(movie.posterNormal || '');
  const movieCountry = String(movie.country || '').trim();
  const movieLanguage = String(movie.language || 'English').trim();
  const inferredIndustry = inferIndustry(movieCountry, movieLanguage);

  const extracted = extractPeopleFromMovie(movie);
  if (!extracted.length) return;

  if (isDbConnected()) {
    for (const p of extracted) {
      const movieRef = {
        movieId,
        title: movie.title,
        slug: movieSlug,
        role: p.roles[0] || 'actor',
        character: p.character || '',
        year: movieYear,
        posterNormal,
      };

      const existing = await Person.findOne({ slug: p.slug });
      if (existing) {
        // Merge roles
        p.roles.forEach((r) => {
          if (!existing.roles.includes(r)) existing.roles.push(r);
        });
        if (p.profileUrl) {
          existing.profileUrl = p.profileUrl;
        }
        if (!existing.country && movieCountry) existing.country = movieCountry;
        if (!existing.language && movieLanguage) existing.language = movieLanguage;
        if (!existing.industry) existing.industry = inferredIndustry;

        // Update or add movie reference
        const movieIdx = existing.movies.findIndex(
          (m) => m.movieId === movieId || m.slug === movieSlug || m.title.toLowerCase() === movie.title.toLowerCase()
        );
        if (movieIdx !== -1) {
          existing.movies[movieIdx] = { ...existing.movies[movieIdx], ...movieRef };
        } else {
          existing.movies.push(movieRef);
        }
        await existing.save();
      } else {
        await Person.create({
          name: p.name,
          slug: p.slug,
          roles: p.roles,
          profileUrl: p.profileUrl || '',
          country: movieCountry,
          language: movieLanguage,
          industry: inferredIndustry,
          movies: [movieRef],
        });
      }
    }
    await syncPeopleDbToJson();
  } else {
    const allPeople = await readJsonPeople();

    for (const p of extracted) {
      const movieRef = {
        movieId,
        title: movie.title,
        slug: movieSlug,
        role: p.roles[0] || 'actor',
        character: p.character || '',
        year: movieYear,
        posterNormal,
      };

      const existingIdx = allPeople.findIndex((item) => item.slug === p.slug);
      if (existingIdx !== -1) {
        const item = allPeople[existingIdx];
        if (!Array.isArray(item.roles)) item.roles = [];
        p.roles.forEach((r) => {
          if (!item.roles.includes(r)) item.roles.push(r);
        });
        if (p.profileUrl) {
          item.profileUrl = p.profileUrl;
        }
        if (!item.country && movieCountry) item.country = movieCountry;
        if (!item.language && movieLanguage) item.language = movieLanguage;
        if (!item.industry) item.industry = inferredIndustry;

        if (!Array.isArray(item.movies)) item.movies = [];
        const movieIdx = item.movies.findIndex(
          (m) => m.movieId === movieId || m.slug === movieSlug || m.title.toLowerCase() === movie.title.toLowerCase()
        );
        if (movieIdx !== -1) {
          item.movies[movieIdx] = { ...item.movies[movieIdx], ...movieRef };
        } else {
          item.movies.push(movieRef);
        }
        allPeople[existingIdx] = item;
      } else {
        allPeople.push({
          _id: crypto.randomUUID(),
          name: p.name,
          slug: p.slug,
          roles: p.roles,
          profileUrl: p.profileUrl || '',
          country: movieCountry,
          language: movieLanguage,
          industry: inferredIndustry,
          movies: [movieRef],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    }
    await writeJsonPeople(allPeople);
  }
}

/**
 * Syncs people database for all movies in catalog.
 */
export async function syncAllCatalogPeople(movies) {
  if (!Array.isArray(movies) || !movies.length) return;
  for (const m of movies) {
    await syncMoviePeople(m);
  }
}

/**
 * Searches and filters people by name, role, country, language, and industry.
 */
export async function searchPeople({
  q = '',
  role = '',
  country = '',
  language = '',
  industry = '',
  photo = '',
  sort = 'name',
  limit = 20,
} = {}) {
  const lim = Math.max(1, Math.min(Number(limit) || 20, 1000));

  if (isDbConnected()) {
    const filter = { slug: { $ne: 'object-object' } };
    if (q) filter.name = { $regex: q.trim(), $options: 'i' };
    if (role) filter.roles = role.trim().toLowerCase();
    if (country) filter.country = { $regex: country.trim(), $options: 'i' };
    if (language) filter.language = { $regex: language.trim(), $options: 'i' };
    if (industry) filter.industry = { $regex: industry.trim(), $options: 'i' };
    if (photo === 'missing') {
      filter.$or = [{ profileUrl: { $exists: false } }, { profileUrl: '' }, { profileUrl: null }];
    } else if (photo === 'has_photo') {
      filter.profileUrl = { $exists: true, $nin: ['', null] };
    }

    let sortObj = { name: 1 };
    if (sort === 'movies') sortObj = { 'movies.length': -1, name: 1 };
    else if (sort === 'recent') sortObj = { updatedAt: -1, name: 1 };

    const people = await Person.find(filter)
      .sort(sortObj)
      .limit(lim)
      .lean();
    return people;
  }

  const all = await readJsonPeople();
  const qLower = q.trim().toLowerCase();
  const roleLower = role.trim().toLowerCase();
  const countryLower = country.trim().toLowerCase();
  const langLower = language.trim().toLowerCase();
  const indLower = industry.trim().toLowerCase();

  const filtered = all.filter((p) => {
    if (p.slug === 'object-object' || p.name === '[object Object]') return false;
    if (qLower && !p.name.toLowerCase().includes(qLower)) return false;
    if (roleLower && !(p.roles || []).some((r) => r.toLowerCase() === roleLower)) return false;
    if (countryLower && !(p.country || '').toLowerCase().includes(countryLower)) return false;
    if (langLower && !(p.language || '').toLowerCase().includes(langLower)) return false;
    if (indLower && !(p.industry || '').toLowerCase().includes(indLower)) return false;
    if (photo === 'missing' && p.profileUrl && p.profileUrl.trim()) return false;
    if (photo === 'has_photo' && (!p.profileUrl || !p.profileUrl.trim())) return false;
    return true;
  });

  if (sort === 'movies') {
    filtered.sort((a, b) => (b.movies?.length || 0) - (a.movies?.length || 0));
  } else if (sort === 'recent') {
    filtered.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
  } else {
    filtered.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }

  return filtered.slice(0, lim);
}

/**
 * Updates a person's profile details and syncs references across database & catalog.
 */
export async function updatePerson(idOrSlug, data = {}) {
  const target = decodeURIComponent(idOrSlug).trim();
  const targetSlug = slugify(target);

  const updateFields = {};
  if (data.name !== undefined) updateFields.name = String(data.name).trim();
  if (data.roles !== undefined) {
    updateFields.roles = Array.isArray(data.roles)
      ? data.roles.map((r) => String(r).trim().toLowerCase()).filter(Boolean)
      : String(data.roles).split(',').map((r) => r.trim().toLowerCase()).filter(Boolean);
  }
  if (data.profileUrl !== undefined) updateFields.profileUrl = String(data.profileUrl).trim();
  if (data.country !== undefined) updateFields.country = String(data.country).trim();
  if (data.language !== undefined) updateFields.language = String(data.language).trim();
  if (data.industry !== undefined) updateFields.industry = String(data.industry).trim();
  if (data.bio !== undefined) updateFields.bio = String(data.bio).trim();
  updateFields.updatedAt = new Date().toISOString();

  let updatedPerson = null;

  if (isDbConnected()) {
    updatedPerson = mongoose.Types.ObjectId.isValid(target)
      ? await Person.findByIdAndUpdate(target, { $set: updateFields }, { new: true }).lean()
      : await Person.findOneAndUpdate({ slug: targetSlug }, { $set: updateFields }, { new: true }).lean();
  }

  const all = await readJsonPeople();
  const idx = all.findIndex((p) => p._id === target || p.slug === targetSlug || p.name.toLowerCase() === target.toLowerCase());
  if (idx !== -1) {
    all[idx] = { ...all[idx], ...updateFields };
    await writeJsonPeople(all);
    if (!updatedPerson) updatedPerson = all[idx];
  } else if (!updatedPerson) {
    const newPerson = {
      _id: crypto.randomUUID(),
      name: updateFields.name || target,
      slug: targetSlug,
      roles: updateFields.roles || ['actor'],
      profileUrl: updateFields.profileUrl || '',
      country: updateFields.country || '',
      language: updateFields.language || 'English',
      industry: updateFields.industry || 'Hollywood',
      movies: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    all.push(newPerson);
    await writeJsonPeople(all);
    updatedPerson = newPerson;
  }

  // Also update profileUrl in movies.json for consistency
  if (updateFields.profileUrl) {
    try {
      const raw = await fs.readFile(MOVIES_JSON_PATH, 'utf8');
      const movies = JSON.parse(raw);
      let changed = false;
      movies.forEach((m) => {
        if (Array.isArray(m.cast)) {
          m.cast.forEach((c) => {
            if (typeof c === 'object' && c !== null && (slugify(c.name) === targetSlug || c.name?.toLowerCase() === target.toLowerCase())) {
              c.profileUrl = updateFields.profileUrl;
              changed = true;
            }
          });
        }
      });
      if (changed) {
        await fs.writeFile(MOVIES_JSON_PATH, JSON.stringify(movies, null, 2) + '\n', 'utf8');
      }
    } catch {}
  }

  return updatedPerson;
}

/**
 * Finds a single person by _id or slug, with full catalog titles they appear in.
 */
export async function getPersonByIdOrSlug(idOrSlug) {
  if (!idOrSlug) return null;
  const target = decodeURIComponent(idOrSlug).trim();

  if (isDbConnected()) {
    const person = mongoose.Types.ObjectId.isValid(target)
      ? await Person.findById(target).lean()
      : await Person.findOne({ slug: slugify(target) }).lean();
    return person;
  }

  const all = await readJsonPeople();
  const targetSlug = slugify(target);
  return all.find((p) => p._id === target || p.slug === targetSlug || p.name.toLowerCase() === target.toLowerCase()) || null;
}

/**
 * Removes references to a deleted movie from all people.
 * Purges any person whose movie list becomes empty.
 */
export async function removeMovieFromPeople(movieIdOrSlug) {
  if (!movieIdOrSlug) return;
  const target = String(movieIdOrSlug).trim().toLowerCase();

  // Handle MongoDB if connected
  if (isDbConnected()) {
    try {
      const people = await Person.find({
        $or: [
          { 'movies.movieId': target },
          { 'movies.slug': target },
          { 'movies.title': { $regex: `^${target}$`, $options: 'i' } },
        ],
      });

      for (const p of people) {
        p.movies = (p.movies || []).filter((m) => {
          return String(m.movieId).toLowerCase() !== target &&
                 String(m.slug).toLowerCase() !== target &&
                 String(m.title).toLowerCase() !== target;
        });
        if (p.movies.length === 0) {
          await Person.findByIdAndDelete(p._id);
        } else {
          await p.save();
        }
      }
    } catch (err) {
      console.error('[peopleService] Error removing movie from DB people:', err);
    }
  }

  // Handle JSON
  try {
    const all = await readJsonPeople();
    const updated = [];
    let modified = false;

    for (const p of all) {
      const origCount = (p.movies || []).length;
      const validMovies = (p.movies || []).filter((m) => {
        return String(m.movieId).toLowerCase() !== target &&
               String(m.slug).toLowerCase() !== target &&
               String(m.title).toLowerCase() !== target;
      });

      if (validMovies.length !== origCount) {
        modified = true;
      }

      if (validMovies.length > 0) {
        updated.push({
          ...p,
          movies: validMovies,
          updatedAt: new Date().toISOString(),
        });
      } else if (origCount > 0) {
        // Person had movies and now has 0 -> purged!
        modified = true;
      }
    }

    if (modified) {
      await writeJsonPeople(updated);
    }
  } catch (err) {
    console.error('[peopleService] Error removing movie from JSON people:', err);
  }
}

/**
 * Sweeps the entire people database and JSON against active catalog movies.
 * 1. Strips any movie in person.movies that no longer exists in catalog.
 * 2. Purges any person that has 0 remaining movies.
 */
export async function cleanupOrphanedPeople() {
  let activeMovies = [];
  try {
    if (isDbConnected()) {
      activeMovies = await Movie.find().lean();
    }
  } catch {}
  if (!activeMovies || !activeMovies.length) {
    try {
      const raw = await fs.readFile(MOVIES_JSON_PATH, 'utf8');
      activeMovies = JSON.parse(raw);
    } catch {}
  }

  const movieIds = new Set((activeMovies || []).map((m) => String(m._id || m.id).toLowerCase()));
  const movieSlugs = new Set((activeMovies || []).map((m) => String(m.slug || '').toLowerCase()));
  const movieTitles = new Set((activeMovies || []).map((m) => String(m.title || '').toLowerCase()));

  const isMovieActive = (m) => {
    if (!m) return false;
    const mId = String(m.movieId || '').toLowerCase();
    const mSlug = String(m.slug || '').toLowerCase();
    const mTitle = String(m.title || '').toLowerCase();
    return (mId && movieIds.has(mId)) || (mSlug && movieSlugs.has(mSlug)) || (mTitle && movieTitles.has(mTitle));
  };

  // Clean JSON
  try {
    const all = await readJsonPeople();
    const kept = [];
    let purgedCount = 0;
    let modifiedCount = 0;

    for (const p of all) {
      const validMovies = (p.movies || []).filter(isMovieActive);
      if (validMovies.length === 0) {
        purgedCount++;
      } else {
        if (validMovies.length !== (p.movies || []).length) {
          modifiedCount++;
        }
        kept.push({
          ...p,
          movies: validMovies,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    await writeJsonPeople(kept);
    console.log(`[People Cleanup] Purged ${purgedCount} orphaned people, updated ${modifiedCount} people.`);
  } catch (err) {
    console.error('[peopleService] Error during JSON people cleanup:', err);
  }

  // Clean DB if connected
  if (isDbConnected()) {
    try {
      const allDb = await Person.find();
      for (const p of allDb) {
        const validMovies = (p.movies || []).filter(isMovieActive);
        if (validMovies.length === 0) {
          await Person.findByIdAndDelete(p._id);
        } else if (validMovies.length !== (p.movies || []).length) {
          p.movies = validMovies;
          await p.save();
        }
      }
    } catch (err) {
      console.error('[peopleService] Error during DB people cleanup:', err);
    }
  }
}

