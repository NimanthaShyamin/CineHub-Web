// server/services/imageService.js
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import sharp from 'sharp';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.join(__dirname, '../uploads');

/**
 * Checks whether Cloudflare R2 credentials are fully configured in environment.
 */
export function isR2Configured() {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    process.env.R2_SECRET_ACCESS_KEY &&
    process.env.R2_BUCKET_NAME
  );
}

/**
 * Creates S3 client configured for Cloudflare R2 endpoint.
 */
function getR2Client() {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
  });
}

/**
 * Downloads a remote image, optimizes and compresses it to modern WebP,
 * and persists to Cloudflare R2 (if configured) or local server/uploads/ directory.
 *
 * @param {string} sourceUrl - Remote image URL to download & convert
 * @param {Object} options
 * @param {'person'|'poster'|'backdrop'|'general'} options.type - Image category for sizing
 * @param {number} [options.quality=82] - WebP compression quality (1-100)
 * @returns {Promise<{success: boolean, originalUrl: string, optimizedUrl: string, sizeBytes: number, originalBytes: number, savingsPercent: number, storage: 'r2'|'local', width: number, height: number}>}
 */
export async function optimizeAndRehost(sourceUrl, { type = 'person', quality = 82 } = {}) {
  if (!sourceUrl || typeof sourceUrl !== 'string') {
    throw new Error('Invalid or missing sourceUrl');
  }

  const cleanUrl = sourceUrl.trim();

  // If already locally hosted or already hosted on configured R2 public domain
  if (cleanUrl.startsWith('/uploads/')) {
    return {
      success: true,
      originalUrl: cleanUrl,
      optimizedUrl: cleanUrl,
      sizeBytes: 0,
      originalBytes: 0,
      savingsPercent: 0,
      storage: 'local',
      alreadyOptimized: true,
    };
  }

  // 1. Download image from source
  const response = await fetch(cleanUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) CinehubOptimizer/1.0',
      'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch image from ${cleanUrl} (HTTP ${response.status})`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const rawBuffer = Buffer.from(arrayBuffer);
  const originalBytes = rawBuffer.length;

  // 2. Configure Sharp pipeline according to image target type
  let sharpPipeline = sharp(rawBuffer);

  if (type === 'person') {
    sharpPipeline = sharpPipeline
      .resize({
        width: 480,
        height: 640,
        fit: 'cover',
        position: 'top',
        withoutEnlargement: true,
      })
      .webp({ quality: Math.min(quality, 85), effort: 4 });
  } else if (type === 'poster') {
    sharpPipeline = sharpPipeline
      .resize({
        width: 720,
        height: 1080,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: Math.min(quality, 86), effort: 4 });
  } else if (type === 'backdrop') {
    sharpPipeline = sharpPipeline
      .resize({
        width: 1920,
        height: 1080,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: Math.min(quality, 84), effort: 4 });
  } else {
    sharpPipeline = sharpPipeline
      .resize({ width: 1200, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: quality || 80, effort: 4 });
  }

  const { data: webpBuffer, info } = await sharpPipeline.toBuffer({ resolveWithObject: true });
  const sizeBytes = webpBuffer.length;
  const savingsPercent = originalBytes > 0
    ? Math.max(0, Math.round(((originalBytes - sizeBytes) / originalBytes) * 100))
    : 0;

  // 3. Generate unique deterministic file name
  const hash = crypto.createHash('md5').update(cleanUrl).digest('hex').slice(0, 10);
  const timestamp = Date.now().toString(36);
  const filename = `${type}_${hash}_${timestamp}.webp`;

  // 4. Persistence: Cloudflare R2 or Local Fallback
  if (isR2Configured()) {
    try {
      const client = getR2Client();
      await client.send(
        new PutObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME,
          Key: filename,
          Body: webpBuffer,
          ContentType: 'image/webp',
          CacheControl: 'public, max-age=31536000, immutable',
        })
      );

      const r2Domain = (process.env.R2_PUBLIC_DOMAIN || '').replace(/\/+$/, '');
      const optimizedUrl = r2Domain
        ? `${r2Domain}/${filename}`
        : `https://${process.env.R2_BUCKET_NAME}.${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${filename}`;

      return {
        success: true,
        originalUrl: cleanUrl,
        optimizedUrl,
        sizeBytes,
        originalBytes,
        savingsPercent,
        storage: 'r2',
        width: info.width,
        height: info.height,
      };
    } catch (r2Error) {
      console.warn('R2 upload failed, falling back to local storage:', r2Error.message);
    }
  }

  // Local fallback: write to server/uploads/
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  const targetFilePath = path.join(UPLOADS_DIR, filename);
  await fs.writeFile(targetFilePath, webpBuffer);

  const optimizedUrl = `/uploads/${filename}`;

  return {
    success: true,
    originalUrl: cleanUrl,
    optimizedUrl,
    sizeBytes,
    originalBytes,
    savingsPercent,
    storage: 'local',
    width: info.width,
    height: info.height,
  };
}
