// server/server.js
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { fileURLToPath } from 'url';
import path from 'path';
import { createRequire } from 'module';

// ─── __dirname equivalent for ES modules ────────────────────────────────────
const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

// Load .env explicitly from server directory, with root fallback
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config();

import { connectDB } from './config/db.js';
import { ensureAdminAuthSeeded } from './services/authService.js';
import { hasValidAdminCookie } from './middleware/auth.js';
import { cleanupOrphanedPeople } from './services/peopleService.js';
import authRoutes from './routes/authRoutes.js';
import movieRoutes, { backfillCatalogTaxonomy } from './routes/movieRoutes.js';
import peopleRoutes from './routes/peopleRoutes.js';
import imageRoutes from './routes/imageRoutes.js';
import homepageRoutes from './routes/homepageRoutes.js';
import taxonomyRoutes from './routes/taxonomyRoutes.js';
import m3u8ProxyRoutes, { assertSafeUpstreamUrl } from './routes/m3u8ProxyRoutes.js';
import peertubeRoutes from './routes/peertubeRoutes.js';
import backupRoutes, { startBackupScheduler } from './routes/backupRoutes.js';

// ─── App Init ───────────────────────────────────────────────────────────────
const app  = express();
const PORT = process.env.PORT || 5000;
app.set('trust proxy', 1);

// ─── Security & Performance Middleware ──────────────────────────────────────
// Disable CSP so inline SVGs, CDN scripts, and HLS streams work; send Referer for YouTube embeds
app.use(
  helmet({
    contentSecurityPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginEmbedderPolicy: false,
  })
);
app.use(compression());
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

// API rate limiter — generous cap + bypass valid authenticated Admin cookie sessions & public config reads
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: async (req) => {
    if (req.path.startsWith('/v1/auth/')) return true; // Auth endpoints have dedicated strict brute-force limiters
    if (req.path.startsWith('/v1/m3u8-proxy')) return true; // High-frequency HLS segment & key relay must not hit JSON rate cap
    if (req.method === 'GET' && (req.path.startsWith('/v1/homepage-config') || req.path.startsWith('/v1/taxonomy'))) return true;
    return await hasValidAdminCookie(req);
  },
  message: { error: 'Too many requests. Please slow down.' },
});
app.use('/api/', apiLimiter);

// ─── Static Frontend (serves from project root, one level up from server/) ──
const frontendRoot = path.join(__dirname, '..');
app.use(express.static(frontendRoot));

// Custom MIME types for HLS segments served locally
app.use((req, res, next) => {
  if (req.path.endsWith('.m3u8')) {
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
  } else if (req.path.endsWith('.ts')) {
    res.setHeader('Content-Type', 'video/mp2t');
  }
  next();
});

// ─── First-Party Proxy Route (Rule 2 + SSRF Guard) ────────────────────────────
// GET /api/v1/proxy?url=<encoded-url>
// Keeps all outbound requests same-origin while blocking loopback/private network targets.
app.get('/api/v1/proxy', async (req, res) => {
  const targetUrl = String(req.query.url || '').trim();
  if (!targetUrl) return res.status(400).json({ error: 'Missing ?url= parameter.' });

  let parsedUrl;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    return res.status(400).json({ error: 'Malformed target URL.' });
  }

  try {
    let currentUrl = parsedUrl;
    let upstream = null;
    for (let hop = 0; hop <= 5; hop++) {
      await assertSafeUpstreamUrl(currentUrl);
      upstream = await fetch(currentUrl.toString(), {
        signal: AbortSignal.timeout(8000),
        redirect: 'manual',
        headers: { 'User-Agent': 'CinehubProxy/1.0' },
      });
      if (upstream.status >= 300 && upstream.status < 400) {
        const location = upstream.headers.get('location');
        if (!location || hop === 5) break;
        await upstream.body?.cancel?.().catch(() => {});
        currentUrl = new URL(location, currentUrl);
        continue;
      }
      break;
    }

    res.status(upstream.status);
    // Forward content-type
    const ct = upstream.headers.get('content-type');
    if (ct) res.setHeader('Content-Type', ct);

    const body = await upstream.arrayBuffer();
    res.send(Buffer.from(body));
  } catch (err) {
    res.status(err.statusCode || 502).json({ error: err.statusCode ? err.message : `Proxy error: ${err.message}` });
  }
});

// ─── API Routes ─────────────────────────────────────────────────────────────
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/movies', movieRoutes);
app.use('/api/v1/people', peopleRoutes);
app.use('/api/v1/images', imageRoutes);
app.use('/api/v1/homepage-config', homepageRoutes);
app.use('/api/v1/taxonomy', taxonomyRoutes);
app.use('/api/v1/m3u8-proxy', m3u8ProxyRoutes);
app.use('/api/v1/peertube', peertubeRoutes);
app.use('/api/v1/backup', backupRoutes);

// ─── Local Optimized Uploads Directory Static Serving ───────────────────────
const uploadsDir = path.join(__dirname, 'uploads');
app.use('/uploads', express.static(uploadsDir, { maxAge: '30d', immutable: true }));

// ─── Local EasyList Bait Script Endpoint (for AdBlock/Brave Guard) ──────────
app.get('/ads/prebid-ads.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.send('window.__cinehubAdBaitLoaded = true;\n');
});

// ─── Admin CMS Direct Routes ─────────────────────────────────────────────────
app.get(['/admin', '/admin/'], (req, res) => {
  res.sendFile(path.join(frontendRoot, 'admin.html'));
});

// ─── Dedicated Movie Page Direct Routes ──────────────────────────────────────
app.get(['/movie', '/movie/:id', '/watch/:id'], (req, res) => {
  res.sendFile(path.join(frontendRoot, 'movie.html'));
});

// ─── SPA Fallback — serve index.html for any non-API, non-asset route ───────
app.get('*', (req, res) => {
  res.sendFile(path.join(frontendRoot, 'index.html'));
});

// ─── Boot ────────────────────────────────────────────────────────────────────
await connectDB();
try {
  await ensureAdminAuthSeeded();
  await cleanupOrphanedPeople();
  await backfillCatalogTaxonomy();
} catch (err) {
  console.warn('[Cinehub] Initial startup maintenance skipped:', err.message);
}
app.listen(PORT, () => {
  console.log(`[Cinehub] Server running at http://localhost:${PORT}`);
  console.log(`[Cinehub] Frontend served from: ${frontendRoot}`);
  startBackupScheduler();
});

