// server/routes/taxonomyRoutes.js
import { Router } from 'express';
import mongoose from 'mongoose';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import TaxonomyConfig from '../models/TaxonomyConfig.js';
import { requireApiKey } from '../middleware/auth.js';
import { OFFICIAL_GENRES, FILM_INDUSTRIES, COMMON_MICRO_TAGS } from '../../js/taxonomy.js';

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JSON_TAXONOMY_PATH = path.join(__dirname, '../data/taxonomy-config.json');

let taxWriteQueue = Promise.resolve();

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

function emptyTaxonomyConfig() {
  return {
    customGenres: [],
    customIndustries: [],
    customSubGenres: [],
  };
}

function dedupeStrings(arr = []) {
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
}

function normalizeTaxonomyDoc(raw) {
  if (!raw || typeof raw !== 'object') return emptyTaxonomyConfig();
  return {
    customGenres: dedupeStrings(raw.customGenres),
    customIndustries: dedupeStrings(raw.customIndustries),
    customSubGenres: dedupeStrings(raw.customSubGenres),
  };
}

async function readJsonTaxonomy() {
  try {
    const raw = await fs.readFile(JSON_TAXONOMY_PATH, 'utf8');
    return normalizeTaxonomyDoc(JSON.parse(raw));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

function writeJsonTaxonomy(doc) {
  const payload = JSON.stringify(doc, null, 2) + '\n';
  taxWriteQueue = taxWriteQueue.then(async () => {
    await fs.mkdir(path.dirname(JSON_TAXONOMY_PATH), { recursive: true });
    await fs.writeFile(JSON_TAXONOMY_PATH, payload, 'utf8');
  });
  return taxWriteQueue;
}

async function loadCurrentTaxonomy() {
  let cfg = null;
  if (isDbConnected()) {
    try {
      const doc = await TaxonomyConfig.findOne({ key: 'default' }).lean();
      if (doc) cfg = normalizeTaxonomyDoc(doc);
    } catch {}
  }
  if (!cfg) cfg = await readJsonTaxonomy();
  return cfg || emptyTaxonomyConfig();
}

// ─── GET /api/v1/taxonomy ────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const cfg = await loadCurrentTaxonomy();
    res.json({ data: cfg });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/v1/taxonomy (Add custom genre / industry / subGenre) ──────────
router.post('/', requireApiKey, async (req, res) => {
  try {
    const category = String(req.body?.category || '').trim();
    const rawValue = String(req.body?.value || '').trim();

    if (!rawValue) {
      return res.status(400).json({ error: 'Taxonomy value is required.' });
    }

    const fieldMap = {
      genre: { field: 'customGenres', base: OFFICIAL_GENRES, label: 'Genre' },
      industry: { field: 'customIndustries', base: FILM_INDUSTRIES, label: 'Film Industry' },
      subGenre: { field: 'customSubGenres', base: COMMON_MICRO_TAGS, label: 'Sub-Genre' },
    };

    const spec = fieldMap[category];
    if (!spec) {
      return res.status(400).json({
        error: 'Invalid category. Allowed: "genre", "industry", or "subGenre".',
      });
    }

    const current = await loadCurrentTaxonomy();
    const existsInBase = spec.base.some((x) => x.toLowerCase() === rawValue.toLowerCase());
    const existsInCustom = current[spec.field].some((x) => x.toLowerCase() === rawValue.toLowerCase());

    if (!existsInBase && !existsInCustom) {
      current[spec.field].push(rawValue);
      current[spec.field] = dedupeStrings(current[spec.field]);

      if (isDbConnected()) {
        await TaxonomyConfig.findOneAndUpdate(
          { key: 'default' },
          { $set: { key: 'default', ...current } },
          { upsert: true, new: true }
        );
      }
      await writeJsonTaxonomy(current);
    }

    res.json({
      message: `${spec.label} "${rawValue}" saved.`,
      value: rawValue,
      data: current,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
