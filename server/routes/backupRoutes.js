// server/routes/backupRoutes.js
import { Router } from 'express';
import mongoose from 'mongoose';
import { createRequire } from 'module';
import { ZipArchive } from 'archiver';
import fs from 'fs/promises';
import { createWriteStream } from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import Movie from '../models/Movie.js';

const require = createRequire(import.meta.url);
const AdmZip = require('adm-zip');
const multer = require('multer');
import Person from '../models/Person.js';
import HomePageConfig from '../models/HomePageConfig.js';
import { requireApiKey } from '../middleware/auth.js';
import { persistHomePageConfigDoc } from './homepageRoutes.js';
import { normalizePayload } from './movieRoutes.js';
import { isDbConnected, slugify, readJsonFileSafe, writeJsonFileAtomic } from '../utils/dbHelpers.js';
import { cloneDefaultHomePageConfig, normalizeHomePageConfig } from '../../js/homepage-defaults.js';

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, '../data');
const MOVIES_JSON_PATH = path.join(DATA_DIR, 'movies.json');
const PEOPLE_JSON_PATH = path.join(DATA_DIR, 'people.json');
const HOMEPAGE_JSON_PATH = path.join(DATA_DIR, 'homepage-config.json');
const BACKUP_CONFIG_PATH = path.join(DATA_DIR, 'backup-config.json');
const UPLOADS_DIR = path.join(__dirname, '../uploads');
const DEFAULT_BACKUP_DIR = path.join(__dirname, '../backups');
const BACKUP_PREFIX = 'cinehub-backup-';

const uploadTmpDir = path.join(os.tmpdir(), 'cinehub-backup-uploads');
const backupUpload = multer({
  dest: uploadTmpDir,
  limits: { fileSize: 512 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const nameLower = String(file.originalname || '').toLowerCase();
    if (nameLower.endsWith('.zip') || file.mimetype === 'application/zip' || file.mimetype === 'application/x-zip-compressed') {
      cb(null, true);
    } else {
      cb(new Error('Only .zip backup archives are allowed.'));
    }
  },
});

let backupInFlight = false;

function formatBackupTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

export function normalizeBackupSettings(raw = {}, prev = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const fallbackPath = prev.backupPath || DEFAULT_BACKUP_DIR;
  const rawPath = src.backupPath !== undefined ? String(src.backupPath || '').trim() : fallbackPath;
  const cleanPath = rawPath.replace(/\0/g, '') || DEFAULT_BACKUP_DIR;

  const rawRet = src.retentionCount !== undefined ? Number(src.retentionCount) : Number(prev.retentionCount ?? 5);
  const retentionCount = Number.isFinite(rawRet) ? Math.max(1, Math.min(50, Math.round(rawRet))) : 5;

  const rawInterval = src.intervalHours !== undefined ? Number(src.intervalHours) : Number(prev.intervalHours ?? 24);
  const intervalHours = Number.isFinite(rawInterval) ? Math.max(1, Math.min(720, Math.round(rawInterval))) : 24;

  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : Boolean(prev.enabled ?? false),
    backupPath: cleanPath,
    retentionCount,
    intervalHours,
    lastBackupAt: src.lastBackupAt !== undefined ? src.lastBackupAt : (prev.lastBackupAt || null),
    lastBackupStatus: src.lastBackupStatus !== undefined ? String(src.lastBackupStatus || '') : (prev.lastBackupStatus || 'Never run'),
    lastBackupFile: src.lastBackupFile !== undefined ? String(src.lastBackupFile || '') : (prev.lastBackupFile || ''),
    lastBackupSizeBytes: src.lastBackupSizeBytes !== undefined ? Number(src.lastBackupSizeBytes || 0) : Number(prev.lastBackupSizeBytes || 0),
  };
}

export async function readBackupSettings() {
  const parsed = await readJsonFileSafe(BACKUP_CONFIG_PATH, {});
  return normalizeBackupSettings(parsed);
}

export function writeBackupSettings(nextSettings) {
  const normalized = normalizeBackupSettings(nextSettings);
  return writeJsonFileAtomic(BACKUP_CONFIG_PATH, normalized).then(() => normalized);
}

async function collectUploadFiles(dir = UPLOADS_DIR, baseDir = UPLOADS_DIR) {
  const files = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return files;
  }

  for (const ent of entries) {
    if (ent.name === '.gitkeep' || ent.name.startsWith('.')) continue;
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      const nested = await collectUploadFiles(abs, baseDir);
      files.push(...nested);
    } else if (ent.isFile()) {
      const rel = path.relative(baseDir, abs).replace(/\\/g, '/');
      files.push({ abs, rel });
    }
  }
  return files;
}

async function collectSiteSnapshot() {
  let movies = null;
  let people = null;
  let homepageConfig = null;

  if (isDbConnected()) {
    try {
      const [mDocs, pDocs, hDoc] = await Promise.all([
        Movie.find().lean(),
        Person.find().lean(),
        HomePageConfig.findOne({ key: 'default' }).lean(),
      ]);
      movies = Array.isArray(mDocs) ? mDocs : null;
      people = Array.isArray(pDocs) ? pDocs : null;
      homepageConfig = hDoc ? normalizeHomePageConfig(hDoc) : null;
    } catch (err) {
      console.warn('[Backup] MongoDB read fallback to JSON:', err.message);
    }
  }

  if (!Array.isArray(movies)) {
    const jsonMovies = await readJsonFileSafe(MOVIES_JSON_PATH, []);
    movies = Array.isArray(jsonMovies) ? jsonMovies : [];
  }
  if (!Array.isArray(people)) {
    const jsonPeople = await readJsonFileSafe(PEOPLE_JSON_PATH, []);
    people = Array.isArray(jsonPeople) ? jsonPeople : [];
  }
  if (!homepageConfig) {
    const jsonHp = await readJsonFileSafe(HOMEPAGE_JSON_PATH, null);
    homepageConfig = jsonHp ? normalizeHomePageConfig(jsonHp) : cloneDefaultHomePageConfig();
  }

  const uploads = await collectUploadFiles();
  const manifest = {
    app: 'Cinehub',
    schemaVersion: 2,
    appPhase: 'phase-12',
    formatVersion: 2,
    appVersion: '1.60.0',
    createdAt: new Date().toISOString(),
    counts: {
      movies: movies.length,
      people: people.length,
      uploads: uploads.length,
    },
  };

  return { manifest, movies, people, homepageConfig, uploads };
}

function writeSnapshotToArchive(archive, snapshot) {
  archive.append(JSON.stringify(snapshot.manifest, null, 2) + '\n', { name: 'manifest.json' });
  archive.append(JSON.stringify(snapshot.movies, null, 2) + '\n', { name: 'data/movies.json' });
  archive.append(JSON.stringify(snapshot.people, null, 2) + '\n', { name: 'data/people.json' });
  archive.append(JSON.stringify(snapshot.homepageConfig, null, 2) + '\n', { name: 'data/homepage-config.json' });
  for (const up of snapshot.uploads) {
    archive.file(up.abs, { name: `uploads/${up.rel}` });
  }
}

export async function listExistingBackups(backupDir) {
  const dir = path.resolve(String(backupDir || DEFAULT_BACKUP_DIR));
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const items = [];
  for (const ent of entries) {
    if (!ent.isFile() || !ent.name.toLowerCase().endsWith('.zip')) continue;
    const full = path.join(dir, ent.name);
    try {
      const st = await fs.stat(full);
      items.push({
        name: ent.name,
        sizeBytes: st.size,
        modifiedAt: st.mtime.toISOString(),
      });
    } catch {}
  }
  items.sort((a, b) => Date.parse(b.modifiedAt) - Date.parse(a.modifiedAt));
  return items;
}

async function enforceBackupRetention(backupDir, retentionCount) {
  const all = await listExistingBackups(backupDir);
  const managed = all.filter((f) => f.name.startsWith(BACKUP_PREFIX));
  if (managed.length <= retentionCount) return [];

  const toDelete = managed.slice(retentionCount);
  const removed = [];
  for (const item of toDelete) {
    try {
      await fs.unlink(path.join(backupDir, item.name));
      removed.push(item.name);
    } catch (err) {
      console.warn(`[Backup Retention] Could not delete ${item.name}:`, err.message);
    }
  }
  return removed;
}

export async function executeServerBackup({ trigger = 'manual' } = {}) {
  if (backupInFlight) {
    throw new Error('A backup job is already running. Please wait a moment.');
  }
  backupInFlight = true;
  const settings = await readBackupSettings();
  const targetDir = path.resolve(settings.backupPath || DEFAULT_BACKUP_DIR);
  const filename = `${BACKUP_PREFIX}${formatBackupTimestamp()}.zip`;
  const tempPath = path.join(targetDir, `.tmp-${filename}`);
  const finalPath = path.join(targetDir, filename);

  try {
    await fs.mkdir(targetDir, { recursive: true });
    const snapshot = await collectSiteSnapshot();

    await new Promise((resolve, reject) => {
      const output = createWriteStream(tempPath);
      const archive = new ZipArchive({ zlib: { level: 6 } });

      output.on('close', resolve);
      output.on('error', reject);
      archive.on('error', reject);

      archive.pipe(output);
      writeSnapshotToArchive(archive, snapshot);
      archive.finalize();
    });

    await fs.rename(tempPath, finalPath);
    const st = await fs.stat(finalPath);
    const pruned = await enforceBackupRetention(targetDir, settings.retentionCount || 5);

    const updated = await writeBackupSettings({
      ...settings,
      lastBackupAt: new Date().toISOString(),
      lastBackupStatus: `Success (${trigger})`,
      lastBackupFile: filename,
      lastBackupSizeBytes: st.size,
    });

    return {
      file: filename,
      sizeBytes: st.size,
      counts: snapshot.manifest.counts,
      pruned,
      settings: updated,
    };
  } catch (err) {
    try { await fs.unlink(tempPath); } catch {}
    await writeBackupSettings({
      ...settings,
      lastBackupAt: new Date().toISOString(),
      lastBackupStatus: `Failed (${trigger}): ${err.message}`.slice(0, 180),
    });
    throw err;
  } finally {
    backupInFlight = false;
  }
}

function assertSafeZipEntryPath(entryName) {
  const clean = String(entryName || '').replace(/\\/g, '/');
  if (!clean || clean.includes('\0') || clean.startsWith('/') || /^[a-zA-Z]:/.test(clean)) {
    throw new Error(`Unsafe zip entry path blocked: ${entryName}`);
  }
  const parts = clean.split('/');
  if (parts.some((p) => p === '..')) {
    throw new Error(`Zip-slip path traversal blocked: ${entryName}`);
  }
  return clean;
}

function sanitizeMongoRestoredDoc(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const clone = { ...doc };
  delete clone.__v;
  if (clone._id !== undefined && !mongoose.Types.ObjectId.isValid(clone._id)) {
    delete clone._id;
  }
  return clone;
}

export function normalizeRestoredMovie(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const normalized = normalizePayload(raw, null);
  return {
    ...normalized,
    ...(raw._id !== undefined ? { _id: raw._id } : {}),
    tmdbId: String(raw.tmdbId || '').trim(),
    views: Number(raw.views || 0),
    lastViewedAt: raw.lastViewedAt || null,
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
  };
}

export function normalizeRestoredPerson(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cleanName = String(raw.name || '').trim();
  if (!cleanName || cleanName === '[object Object]') return null;
  const roles = Array.isArray(raw.roles) && raw.roles.length
    ? raw.roles.map((r) => String(r || '').trim()).filter(Boolean)
    : ['actor'];
  const movies = Array.isArray(raw.movies)
    ? raw.movies
        .filter((m) => m && (m.movieId || m.title))
        .map((m) => ({
          movieId: String(m.movieId || ''),
          title: String(m.title || 'Untitled').trim(),
          slug: String(m.slug || slugify(m.title || 'movie', 'movie')).trim(),
          role: String(m.role || 'actor').trim(),
          character: String(m.character || '').trim(),
          year: m.year !== undefined && m.year !== null ? Number(m.year) || null : null,
          posterNormal: String(m.posterNormal || '').trim(),
        }))
    : [];
  return {
    ...(raw._id !== undefined ? { _id: raw._id } : {}),
    name: cleanName,
    slug: String(raw.slug || slugify(cleanName, 'person')).trim().toLowerCase(),
    roles,
    profileUrl: String(raw.profileUrl || '').trim(),
    country: String(raw.country || '').trim(),
    language: String(raw.language || '').trim(),
    industry: String(raw.industry || 'Hollywood').trim() || 'Hollywood',
    bio: String(raw.bio || '').trim(),
    movies,
    ...(raw.createdAt !== undefined ? { createdAt: raw.createdAt } : {}),
    ...(raw.updatedAt !== undefined ? { updatedAt: raw.updatedAt } : {}),
  };
}

async function restoreFromZipFile(zipFilePath) {
  const zip = new AdmZip(zipFilePath);
  const entries = zip.getEntries();

  // Validate every entry path against zip-slip before touching disk or DB
  const entryMap = new Map();
  for (const entry of entries) {
    const safeName = assertSafeZipEntryPath(entry.entryName);
    if (!entry.isDirectory) {
      entryMap.set(safeName, entry);
    }
  }

  const manifestEntry = entryMap.get('manifest.json');
  if (!manifestEntry) {
    throw new Error('Invalid backup archive: missing manifest.json');
  }

  let manifest;
  try {
    manifest = JSON.parse(manifestEntry.getData().toString('utf8'));
  } catch {
    throw new Error('Invalid backup archive: malformed manifest.json');
  }
  if (!manifest || manifest.app !== 'Cinehub') {
    throw new Error('Unrecognized backup manifest (expected app: "Cinehub").');
  }

  const archiveSchemaVersion = Number(manifest.schemaVersion || manifest.formatVersion || 1);

  let movies = null;
  let people = null;
  let homepageConfig = null;

  if (entryMap.has('data/movies.json')) {
    const parsed = JSON.parse(entryMap.get('data/movies.json').getData().toString('utf8'));
    if (!Array.isArray(parsed)) throw new Error('Backup data/movies.json must be an array.');
    movies = parsed.map(normalizeRestoredMovie).filter(Boolean);
  }
  if (entryMap.has('data/people.json')) {
    const parsed = JSON.parse(entryMap.get('data/people.json').getData().toString('utf8'));
    if (!Array.isArray(parsed)) throw new Error('Backup data/people.json must be an array.');
    people = parsed.map(normalizeRestoredPerson).filter(Boolean);
  }
  if (entryMap.has('data/homepage-config.json')) {
    const parsed = JSON.parse(entryMap.get('data/homepage-config.json').getData().toString('utf8'));
    homepageConfig = normalizeHomePageConfig(parsed);
  }

  // Restore local JSON stores
  await fs.mkdir(DATA_DIR, { recursive: true });
  if (movies !== null) {
    await writeJsonFileAtomic(MOVIES_JSON_PATH, movies);
  }
  if (people !== null) {
    await writeJsonFileAtomic(PEOPLE_JSON_PATH, people);
  }

  // Restore MongoDB collections if connected
  if (isDbConnected()) {
    if (movies !== null) {
      await Movie.deleteMany({});
      const cleanMovies = movies.map(sanitizeMongoRestoredDoc).filter(Boolean);
      if (cleanMovies.length) await Movie.insertMany(cleanMovies, { ordered: false });
    }
    if (people !== null) {
      await Person.deleteMany({});
      const cleanPeople = people.map(sanitizeMongoRestoredDoc).filter(Boolean);
      if (cleanPeople.length) await Person.insertMany(cleanPeople, { ordered: false });
    }
  }

  if (homepageConfig !== null) {
    await persistHomePageConfigDoc(homepageConfig);
  }

  // Restore uploads/ files safely
  const uploadsRoot = path.resolve(UPLOADS_DIR);
  await fs.mkdir(uploadsRoot, { recursive: true });
  let restoredUploads = 0;

  for (const [safeName, entry] of entryMap.entries()) {
    if (!safeName.startsWith('uploads/')) continue;
    const rel = safeName.slice('uploads/'.length);
    if (!rel) continue;
    const destPath = path.resolve(uploadsRoot, rel);
    if (!destPath.startsWith(uploadsRoot + path.sep)) {
      throw new Error(`Blocked invalid upload restore path: ${safeName}`);
    }
    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.writeFile(destPath, entry.getData());
    restoredUploads++;
  }

  return {
    manifest,
    schemaVersion: archiveSchemaVersion,
    restored: {
      movies: movies ? movies.length : 0,
      people: people ? people.length : 0,
      homepageConfig: Boolean(homepageConfig),
      uploads: restoredUploads,
    },
  };
}

// ─── Protected Admin Endpoints ────────────────────────────────────────────────
router.get('/status', requireApiKey, async (req, res) => {
  try {
    const settings = await readBackupSettings();
    const backups = await listExistingBackups(settings.backupPath);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data: { settings, backups } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/settings', requireApiKey, async (req, res) => {
  try {
    const prev = await readBackupSettings();
    const saved = await writeBackupSettings(normalizeBackupSettings(req.body || {}, prev));
    const backups = await listExistingBackups(saved.backupPath);
    res.json({ message: 'Backup settings saved.', data: { settings: saved, backups } });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/run', requireApiKey, async (req, res) => {
  try {
    const result = await executeServerBackup({ trigger: 'manual' });
    const backups = await listExistingBackups(result.settings.backupPath);
    res.json({
      message: `Backup saved (${result.file})`,
      data: { backup: result, settings: result.settings, backups },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/download', requireApiKey, async (req, res) => {
  try {
    const snapshot = await collectSiteSnapshot();
    const filename = `${BACKUP_PREFIX}${formatBackupTimestamp()}.zip`;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

    const archive = new ZipArchive({ zlib: { level: 6 } });
    archive.on('error', (err) => {
      if (!res.headersSent) res.status(500).json({ error: err.message });
      else res.end();
    });
    archive.pipe(res);
    writeSnapshotToArchive(archive, snapshot);
    await archive.finalize();
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
});

router.post('/restore', requireApiKey, backupUpload.single('backup'), async (req, res) => {
  const uploadedPath = req.file?.path || null;
  try {
    let targetZipPath = uploadedPath;
    if (!targetZipPath && req.body?.filename) {
      const settings = await readBackupSettings();
      const backupRoot = path.resolve(settings.backupPath || DEFAULT_BACKUP_DIR);
      const base = path.basename(String(req.body.filename));
      if (!base || !base.toLowerCase().endsWith('.zip')) {
        return res.status(400).json({ error: 'Invalid backup filename.' });
      }
      const candidate = path.resolve(backupRoot, base);
      if (!candidate.startsWith(backupRoot + path.sep)) {
        return res.status(403).json({ error: 'Invalid backup file path.' });
      }
      targetZipPath = candidate;
    }

    if (!targetZipPath) {
      return res.status(400).json({ error: 'Provide a .zip backup upload or select an existing backup filename.' });
    }

    const result = await restoreFromZipFile(targetZipPath);
    res.json({
      message: `Site restored (${result.restored.movies} titles, ${result.restored.people} people, ${result.restored.uploads} uploads).`,
      data: result,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  } finally {
    if (uploadedPath) {
      try { await fs.unlink(uploadedPath); } catch {}
    }
  }
});

export function startBackupScheduler() {
  const CHECK_INTERVAL_MS = 60 * 60 * 1000;
  const runTick = async () => {
    try {
      const settings = await readBackupSettings();
      if (!settings.enabled) return;
      const lastMs = settings.lastBackupAt ? Date.parse(settings.lastBackupAt) : 0;
      const intervalMs = Math.max(1, Number(settings.intervalHours) || 24) * 3600 * 1000;
      if (!lastMs || Number.isNaN(lastMs) || Date.now() - lastMs >= intervalMs) {
        console.info('[Backup Scheduler] Running scheduled site backup...');
        const res = await executeServerBackup({ trigger: 'scheduled' });
        console.info(`[Backup Scheduler] Completed ${res.file} (${res.sizeBytes} bytes)`);
      }
    } catch (err) {
      console.error('[Backup Scheduler] Error:', err.message);
    }
  };

  const timer = setInterval(runTick, CHECK_INTERVAL_MS);
  if (typeof timer.unref === 'function') timer.unref();
  return timer;
}

export default router;
