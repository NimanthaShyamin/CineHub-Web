// server/routes/imageRoutes.js
import { Router } from 'express';
import { optimizeAndRehost, isR2Configured } from '../services/imageService.js';
import { requireApiKey } from '../middleware/auth.js';
import { readJsonPeople, writeJsonPeople } from '../services/peopleService.js';
import { isDbConnected, slugify, readJsonFileSafe, writeJsonFileAtomic } from '../utils/dbHelpers.js';
import Person from '../models/Person.js';
import Movie from '../models/Movie.js';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MOVIES_JSON_PATH = path.join(__dirname, '../data/movies.json');

// ─── GET /api/v1/images/status (Inspect image service storage configuration) ──
router.get('/status', (req, res) => {
  res.json({
    r2Configured: isR2Configured(),
    r2Bucket: process.env.R2_BUCKET_NAME || null,
    r2Domain: process.env.R2_PUBLIC_DOMAIN || null,
    localStorage: '/uploads',
  });
});

// ─── POST /api/v1/images/optimize-rehost (Protected Admin WebP Optimizer) ──────
router.post('/optimize-rehost', requireApiKey, async (req, res) => {
  try {
    const { url, type = 'person', targetId, targetField, entityType } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'Missing "url" in request body.' });
    }

    const result = await optimizeAndRehost(url, { type });

    // Optional automated DB/JSON record update
    if (targetId && targetField && result.optimizedUrl) {
      const newUrl = result.optimizedUrl;

      if (entityType === 'person') {
        const targetSlug = slugify(targetId);
        let personDoc = null;
        // 1. Update Person record (only cast to _id when targetId is a valid ObjectId)
        if (isDbConnected()) {
          const query = mongoose.Types.ObjectId.isValid(targetId)
            ? { $or: [{ _id: targetId }, { slug: targetSlug }] }
            : { slug: targetSlug };
          const update = { [targetField]: newUrl };
          personDoc = await Person.findOneAndUpdate(query, { $set: update }, { new: true }).lean();

          // Sync portrait URL across MongoDB movies whose cast array stores this person
          if (personDoc?.name) {
            await Movie.updateMany(
              { 'cast.name': personDoc.name },
              { $set: { 'cast.$[elem].profileUrl': newUrl } },
              { arrayFilters: [{ 'elem.name': personDoc.name }] }
            );
          }
        }
        const allPeople = await readJsonPeople();
        const idx = allPeople.findIndex((p) => p._id === targetId || p.slug === targetSlug || p.name === targetId);
        if (idx !== -1) {
          allPeople[idx][targetField] = newUrl;
          await writeJsonPeople(allPeople);
        }

        // 2. Also update profileUrl for this actor inside movies.json if applicable
        try {
          const movies = await readJsonFileSafe(MOVIES_JSON_PATH, null, { throwOnParseOrIo: true });
          if (Array.isArray(movies)) {
            let modified = false;
            movies.forEach((m) => {
              if (Array.isArray(m.cast)) {
                m.cast.forEach((c) => {
                  if (typeof c === 'object' && c !== null && slugify(c.name) === targetSlug) {
                    c.profileUrl = newUrl;
                    modified = true;
                  }
                });
              }
            });
            if (modified) {
              await writeJsonFileAtomic(MOVIES_JSON_PATH, movies);
            }
          }
        } catch {}
      } else if (entityType === 'movie') {
        // Update Movie record (only cast to _id when targetId is a valid ObjectId)
        if (isDbConnected()) {
          const query = mongoose.Types.ObjectId.isValid(targetId)
            ? { $or: [{ _id: targetId }, { slug: targetId }] }
            : { slug: targetId };
          const update = { [targetField]: newUrl };
          await Movie.findOneAndUpdate(query, { $set: update });
        }
        try {
          const movies = await readJsonFileSafe(MOVIES_JSON_PATH, null, { throwOnParseOrIo: true });
          if (Array.isArray(movies)) {
            const mIdx = movies.findIndex((m) => m._id === targetId || m.id === targetId || m.slug === targetId);
            if (mIdx !== -1) {
              movies[mIdx][targetField] = newUrl;
              await writeJsonFileAtomic(MOVIES_JSON_PATH, movies);
            }
          }
        } catch {}
      }
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
