// server/routes/peopleRoutes.js
import { Router } from 'express';
import {
  searchPeople,
  getPersonByIdOrSlug,
  updatePerson,
  syncAllCatalogPeople,
  readJsonPeople,
} from '../services/peopleService.js';
import { requireApiKey } from '../middleware/auth.js';
import Movie from '../models/Movie.js';
import { syncHomePageConfigAutoFill } from './homepageRoutes.js';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MOVIES_JSON_PATH = path.join(__dirname, '../data/movies.json');

// ─── GET /api/v1/people (search and list people) ─────────────────────────────
router.get('/', async (req, res) => {
  try {
    const q = req.query.q || req.query.search || '';
    const role = req.query.role || '';
    const country = req.query.country || '';
    const language = req.query.language || '';
    const industry = req.query.industry || '';
    const photo = req.query.photo || '';
    const sort = req.query.sort || 'name';
    const limit = parseInt(req.query.limit, 10) || 50;

    const people = await searchPeople({ q, role, country, language, industry, photo, sort, limit });
    res.json({
      count: people.length,
      data: people,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/v1/people/:id (fetch single person by ID or slug) ─────────────
router.get('/:id', async (req, res) => {
  try {
    const person = await getPersonByIdOrSlug(req.params.id);
    if (!person) {
      return res.status(404).json({ error: `Person "${req.params.id}" not found.` });
    }
    res.json({ data: person });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PUT /api/v1/people/:id (Admin update person details & photo) ────────────
router.put('/:id', requireApiKey, async (req, res) => {
  try {
    const updated = await updatePerson(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ error: `Person "${req.params.id}" not found.` });
    }
    await syncHomePageConfigAutoFill();
    res.json({ message: 'Person updated successfully.', data: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/v1/people/sync (admin utility to re-index all catalog titles) ─
router.post('/sync', requireApiKey, async (req, res) => {
  try {
    let movies = [];
    try {
      movies = await Movie.find().lean();
    } catch {}
    if (!movies || !movies.length) {
      try {
        const raw = await fs.readFile(MOVIES_JSON_PATH, 'utf8');
        movies = JSON.parse(raw);
      } catch {}
    }

    await syncAllCatalogPeople(movies);
    const all = await readJsonPeople();
    await syncHomePageConfigAutoFill(movies, all);
    res.json({ message: 'People database synced successfully.', count: all.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
