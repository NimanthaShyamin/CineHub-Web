// server/routes/homepageRoutes.js
import { Router } from 'express';
import mongoose from 'mongoose';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import HomePageConfig from '../models/HomePageConfig.js';
import Movie from '../models/Movie.js';
import Person from '../models/Person.js';
import { requireApiKey } from '../middleware/auth.js';
import { readJsonPeople } from '../services/peopleService.js';
import {
  cloneDefaultHomePageConfig,
  normalizeHomePageConfig,
  autoFillHomePageConfig,
} from '../../js/homepage-defaults.js';

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JSON_CONFIG_PATH = path.join(__dirname, '../data/homepage-config.json');
const MOVIES_JSON_PATH = path.join(__dirname, '../data/movies.json');

let configWriteQueue = Promise.resolve();

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

async function readJsonCatalogForSync() {
  try {
    const raw = await fs.readFile(MOVIES_JSON_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function loadCurrentConfigDoc() {
  let config = null;
  if (isDbConnected()) {
    try {
      const doc = await HomePageConfig.findOne({ key: 'default' }).lean();
      if (doc) config = normalizeHomePageConfig(doc);
    } catch (dbErr) {
      console.warn('[HomePageConfig] Mongo read skipped:', dbErr.message);
    }
  }
  if (!config) {
    config = await readJsonConfig();
  }
  return config || cloneDefaultHomePageConfig();
}

async function clearAllMovieHeroFlags() {
  if (isDbConnected()) {
    try {
      await Movie.updateMany({ isFeatured: true }, { $set: { isFeatured: false } });
    } catch (err) {
      console.warn('[HomePageConfig] Could not clear MongoDB hero flags:', err.message);
    }
  }
  try {
    const raw = await fs.readFile(MOVIES_JSON_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      let modified = false;
      parsed.forEach((m) => {
        if (m && m.isFeatured) {
          m.isFeatured = false;
          modified = true;
        }
      });
      if (modified) {
        await fs.writeFile(MOVIES_JSON_PATH, JSON.stringify(parsed, null, 2) + '\n', 'utf8');
      }
    }
  } catch {}
}

export async function persistHomePageConfigDoc(normalized) {
  if (normalized?.heroSpotlight && normalized.heroSpotlight.mode !== 'manual') {
    normalized.heroSpotlight.manualIds = [];
    await clearAllMovieHeroFlags();
  }
  if (isDbConnected()) {
    await HomePageConfig.findOneAndUpdate(
      { key: 'default' },
      {
        $set: {
          key: 'default',
          showHero: normalized.showHero,
          showGenreBar: normalized.showGenreBar,
          showFooter: normalized.showFooter,
          adBlockWallEnabled: normalized.adBlockWallEnabled,
          welcomePopup: normalized.welcomePopup,
          navbarElements: normalized.navbarElements,
          navLanguages: normalized.navLanguages,
          dismissedNavLanguages: normalized.dismissedNavLanguages,
          heroElements: normalized.heroElements,
          heroSpotlight: normalized.heroSpotlight,
          genrePills: normalized.genrePills,
          dismissedQuickFilters: normalized.dismissedQuickFilters,
          genrePillOffsets: normalized.genrePillOffsets,
          peoplePills: normalized.peoplePills,
          dismissedPeopleFilters: normalized.dismissedPeopleFilters,
          rows: normalized.rows,
          socialLinks: normalized.socialLinks,
          footerLinks: normalized.footerLinks,
          mobileLayout: normalized.mobileLayout,
        },
      },
      { upsert: true, new: true }
    );
  }
  await writeJsonConfig(normalized);
}

/**
 * Auto-fills any open slots in HomePageConfig from newly published movies/people
 * without overflowing caps or re-adding explicitly dismissed items.
 */
export async function syncHomePageConfigAutoFill(explicitMovies = null, explicitPeople = null) {
  try {
    const movies = Array.isArray(explicitMovies)
      ? explicitMovies
      : (isDbConnected() ? await Movie.find().lean() : await readJsonCatalogForSync());
    const people = Array.isArray(explicitPeople)
      ? explicitPeople
      : (isDbConnected() ? await Person.find().lean() : await readJsonPeople());

    const current = await loadCurrentConfigDoc();
    const { config: updated, changed } = autoFillHomePageConfig(current, movies, people);
    if (changed) {
      await persistHomePageConfigDoc(updated);
    }
    return updated;
  } catch (err) {
    console.warn('[HomePageConfig AutoFill] Skipped:', err.message);
    return null;
  }
}

async function readJsonConfig() {
  try {
    const raw = await fs.readFile(JSON_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return normalizeHomePageConfig(parsed);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

function writeJsonConfig(cfg) {
  const payload = JSON.stringify(cfg, null, 2) + '\n';
  configWriteQueue = configWriteQueue.then(async () => {
    await fs.mkdir(path.dirname(JSON_CONFIG_PATH), { recursive: true });
    await fs.writeFile(JSON_CONFIG_PATH, payload, 'utf8');
  });
  return configWriteQueue;
}

// ─── GET /api/v1/homepage-config ─────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    let config = null;

    if (isDbConnected()) {
      try {
        const doc = await HomePageConfig.findOne({ key: 'default' }).lean();
        if (doc) {
          config = normalizeHomePageConfig(doc);
        }
      } catch (dbErr) {
        console.warn('[HomePageConfig] Mongo read skipped:', dbErr.message);
      }
    }

    if (!config) {
      config = await readJsonConfig();
    }

    if (!config) {
      config = cloneDefaultHomePageConfig();
    }

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({ data: config });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PUT /api/v1/homepage-config ─────────────────────────────────────────────
router.put('/', requireApiKey, async (req, res) => {
  try {
    const normalized = normalizeHomePageConfig(req.body);
    await persistHomePageConfigDoc(normalized);

    res.json({
      message: 'Home Page layout configuration saved.',
      data: normalized,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
