// server/utils/dbHelpers.js
import mongoose from 'mongoose';
import fs from 'fs/promises';
import path from 'path';

const writeQueues = new Map();

/**
 * Returns true when Mongoose has an active MongoDB connection.
 */
export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

/**
 * Normalizes a label or title into a URL-safe kebab-case slug.
 */
export function slugify(text, fallback = '') {
  return String(text || fallback)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * Safely reads and parses a JSON file, returning fallback on missing files
 * (and optionally on parse/IO errors unless throwOnParseOrIo is true).
 */
export async function readJsonFileSafe(filePath, fallback = null, { throwOnParseOrIo = false } = {}) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT' || !throwOnParseOrIo) {
      return fallback;
    }
    throw err;
  }
}

/**
 * Serializes writes per file path and performs an atomic temp-file write + rename.
 */
export function writeJsonFileAtomic(filePath, data) {
  const resolvedPath = path.resolve(filePath);
  const payload = JSON.stringify(data, null, 2) + '\n';
  const prev = writeQueues.get(resolvedPath) || Promise.resolve();

  const run = prev
    .catch(() => {})
    .then(async () => {
      await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
      const uniqueSuffix = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const tempPath = `${resolvedPath}.tmp-${uniqueSuffix}`;
      try {
        await fs.writeFile(tempPath, payload, 'utf8');
        await fs.rename(tempPath, resolvedPath);
      } catch (err) {
        await fs.unlink(tempPath).catch(() => {});
        throw err;
      }
    });

  writeQueues.set(resolvedPath, run);
  return run.finally(() => {
    if (writeQueues.get(resolvedPath) === run) {
      writeQueues.delete(resolvedPath);
    }
  });
}
