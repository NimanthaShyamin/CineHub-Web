// server/routes/taxonomyRoutes.js
import { Router } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import TaxonomyConfig from '../models/TaxonomyConfig.js';
import { requireApiKey } from '../middleware/auth.js';
import { isDbConnected, readJsonFileSafe, writeJsonFileAtomic } from '../utils/dbHelpers.js';
import { OFFICIAL_GENRES, FILM_INDUSTRIES, COMMON_MICRO_TAGS } from '../../js/taxonomy.js';

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JSON_TAXONOMY_PATH = path.join(__dirname, '../data/taxonomy-config.json');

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
  const parsed = await readJsonFileSafe(JSON_TAXONOMY_PATH, null, { throwOnParseOrIo: true });
  return parsed ? normalizeTaxonomyDoc(parsed) : null;
}

function writeJsonTaxonomy(doc) {
  return writeJsonFileAtomic(JSON_TAXONOMY_PATH, doc);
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
