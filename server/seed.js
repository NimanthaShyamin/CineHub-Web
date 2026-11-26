// server/seed.js
// Run with:  node seed.js   (from inside server/)
//            npm run seed (from server/)

import 'dotenv/config';
import mongoose from 'mongoose';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { MOVIES_CATALOG } from '../js/catalog.js';
import { connectDB } from './config/db.js';
import Movie from './models/Movie.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JSON_STORE_PATH = path.join(__dirname, 'data/movies.json');

function catalogToSchema(item) {
  return {
    title:        item.title,
    slug:         item.id,
    imdbId:       item.imdbId       || '',
    year:         item.year         || null,
    rating:       item.rating       || 'NR',
    duration:     item.duration     || '',
    quality:      item.quality      || 'HD',
    genres:       item.genres       || [],
    cast:         item.cast         || [],
    synopsis:     item.synopsis     || '',
    posterNormal: item.posterNormal || '',
    posterLow:    item.posterLow    || '',
    backdropUrl:  item.backdropUrl  || (item.posterNormal ? item.posterNormal.replace(/_V1_.*\.jpg/, '_V1_UX1200_.jpg') : ''),
    hlsUrl:       item.hlsUrl,
    section:      item.section      || 'trending',
    isFeatured:   Boolean(item.isFeatured),
    views:        item.views        || 0,
  };
}

async function seed() {
  const docs = MOVIES_CATALOG.map(catalogToSchema);
  await connectDB();

  if (mongoose.connection.readyState === 1) {
    console.log('[Seed] Clearing existing MongoDB movies...');
    await Movie.deleteMany({});

    console.log(`[Seed] Inserting ${docs.length} movies into MongoDB...`);
    const result = await Movie.insertMany(docs, { ordered: false });
    console.log(`[Seed] ✅ ${result.length} movies seeded to MongoDB.`);

    // Sync server/data/movies.json with live MongoDB documents
    const synced = await Movie.find().sort({ isFeatured: -1, createdAt: -1 }).lean();
    await fs.mkdir(path.dirname(JSON_STORE_PATH), { recursive: true });
    await fs.writeFile(JSON_STORE_PATH, JSON.stringify(synced, null, 2) + '\n', 'utf8');
    console.log('[Seed] ✅ Synced server/data/movies.json.');

    await mongoose.connection.close();
    process.exit(0);
  } else {
    // Fallback: write directly to server/data/movies.json when MongoDB is offline
    const now = new Date().toISOString();
    const jsonDocs = docs.map((d) => ({ _id: d.slug, ...d, createdAt: now, updatedAt: now }));
    await fs.mkdir(path.dirname(JSON_STORE_PATH), { recursive: true });
    await fs.writeFile(JSON_STORE_PATH, JSON.stringify(jsonDocs, null, 2) + '\n', 'utf8');
    console.log(`[Seed] MongoDB offline — wrote ${jsonDocs.length} real blockbusters to server/data/movies.json.`);
    process.exit(0);
  }
}

seed().catch((err) => {
  console.error('[Seed] Fatal error:', err.message);
  process.exit(1);
});
