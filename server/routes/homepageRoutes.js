// server/routes/homepageRoutes.js
import { Router } from 'express';
import mongoose from 'mongoose';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import HomePageConfig from '../models/HomePageConfig.js';
import { requireApiKey } from '../middleware/auth.js';
import {
  cloneDefaultHomePageConfig,
  normalizeHomePageConfig,
} from '../../js/homepage-defaults.js';

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JSON_CONFIG_PATH = path.join(__dirname, '../data/homepage-config.json');

let configWriteQueue = Promise.resolve();

function isDbConnected() {
  return mongoose.connection.readyState === 1;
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

    res.json({ data: config });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PUT /api/v1/homepage-config ─────────────────────────────────────────────
router.put('/', requireApiKey, async (req, res) => {
  try {
    const normalized = normalizeHomePageConfig(req.body);

    if (isDbConnected()) {
      await HomePageConfig.findOneAndUpdate(
        { key: 'default' },
        {
          $set: {
            key: 'default',
            showHero: normalized.showHero,
            showGenreBar: normalized.showGenreBar,
            showFooter: normalized.showFooter,
            navbarElements: normalized.navbarElements,
            navLanguages: normalized.navLanguages,
            heroElements: normalized.heroElements,
            genrePills: normalized.genrePills,
            genrePillOffsets: normalized.genrePillOffsets,
            peoplePills: normalized.peoplePills,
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

    res.json({
      message: 'Home Page layout configuration saved.',
      data: normalized,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
