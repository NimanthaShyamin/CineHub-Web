#!/usr/bin/env node
/**
 * Cinehub Multi-Bitrate HLS Transcoder (FFmpeg)
 * Rules 1 & 6 Compliant
 *
 * Converts input video (.mp4, .mkv, .mov) into an adaptive HLS stream with:
 * - 360p  (Low Data Mode / Capped bitrate: ~800 kbps)
 * - 720p  (Standard HD: ~2800 kbps)
 * - 1080p (Full HD: ~5000 kbps)
 *
 * Usage:
 *   node server/scripts/convert-to-hls.js <input-file> [movie-slug]
 * Example:
 *   node server/scripts/convert-to-hls.js sample.mp4 dune-part-two
 */

import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const inputFile = process.argv[2];
let slug = process.argv[3];

if (!inputFile) {
  console.error('\x1b[31m[Error]\x1b[0m Please provide an input video file.');
  console.log('Usage: node server/scripts/convert-to-hls.js <input-file> [movie-slug]');
  process.exit(1);
}

const resolvedInput = path.resolve(process.cwd(), inputFile);
if (!fs.existsSync(resolvedInput)) {
  console.error(`\x1b[31m[Error]\x1b[0m Input file does not exist: ${resolvedInput}`);
  process.exit(1);
}

if (!slug) {
  const base = path.basename(resolvedInput, path.extname(resolvedInput));
  slug = base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

// Media output directory: <project-root>/media/<movie-slug>
const outputDir = path.resolve(__dirname, '../../media', slug);
fs.mkdirSync(outputDir, { recursive: true });

console.log('\x1b[33m%s\x1b[0m', '================================================');
console.log(`[Cinehub HLS Transcoder]`);
console.log(` Input:      ${resolvedInput}`);
console.log(` Slug:       ${slug}`);
console.log(` Output Dir: ${outputDir}`);
console.log('\x1b[33m%s\x1b[0m', '================================================');

/**
 * FFmpeg Multi-Variant HLS Transcoding Arguments
 */
const ffmpegArgs = [
  '-hide_banner',
  '-y',
  '-i', resolvedInput,

  // Stream mapping: 1 video + 1 audio for each variant (360p, 720p, 1080p)
  '-filter_complex',
  '[0:v]split=3[v1][v2][v3];' +
  '[v1]scale=w=640:h=360:force_original_aspect_ratio=decrease,pad=640:360:(ow-iw)/2:(oh-ih)/2[v360];' +
  '[v2]scale=w=1280:h=720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2[v720];' +
  '[v3]scale=w=1920:h=1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2[v1080]',

  // Map 360p variant
  '-map', '[v360]',
  '-c:v:0', 'libx264',
  '-b:v:0', '800k',
  '-maxrate:v:0', '856k',
  '-bufsize:v:0', '1200k',
  '-map', '0:a:0?',
  '-c:a:0', 'aac',
  '-b:a:0', '96k',

  // Map 720p variant
  '-map', '[v720]',
  '-c:v:1', 'libx264',
  '-b:v:1', '2800k',
  '-maxrate:v:1', '2996k',
  '-bufsize:v:1', '4200k',
  '-map', '0:a:0?',
  '-c:a:1', 'aac',
  '-b:a:1', '128k',

  // Map 1080p variant
  '-map', '[v1080]',
  '-c:v:2', 'libx264',
  '-b:v:2', '5000k',
  '-maxrate:v:2', '5350k',
  '-bufsize:v:2', '7500k',
  '-map', '0:a:0?',
  '-c:a:2', 'aac',
  '-b:a:2', '192k',

  // HLS Packaging settings
  '-preset', 'fast',
  '-g', '48',
  '-sc_threshold', '0',
  '-f', 'hls',
  '-hls_time', '6',
  '-hls_playlist_type', 'vod',
  '-hls_flags', 'independent_segments',
  '-hls_segment_type', 'mpegts',
  '-hls_segment_filename', path.join(outputDir, '%v_%03d.ts'),
  '-master_pl_name', 'master.m3u8',
  '-var_stream_map', 'v:0,a:0 v:1,a:1 v:2,a:2',
  path.join(outputDir, '%v.m3u8'),
];

console.log(`Starting FFmpeg transcoding...`);
const ffmpeg = spawn('ffmpeg', ffmpegArgs, { stdio: 'inherit' });

ffmpeg.on('error', (err) => {
  if (err.code === 'ENOENT') {
    console.error('\x1b[31m[Error]\x1b[0m FFmpeg is not installed or not in PATH.');
    console.error('Install FFmpeg or run inside the Cinehub Docker container.');
  } else {
    console.error('\x1b[31m[Error]\x1b[0m FFmpeg process error:', err.message);
  }
  process.exit(1);
});

ffmpeg.on('close', (code) => {
  if (code === 0) {
    const masterPath = path.join(outputDir, 'master.m3u8');
    console.log('\n\x1b[32m%s\x1b[0m', '✅ HLS Transcoding Completed Successfully!');
    console.log(`Master playlist generated at: ${masterPath}`);
    console.log(`Stream URL for Cinehub: /media/${slug}/master.m3u8`);
  } else {
    console.error(`\n\x1b[31m[Error]\x1b[0m FFmpeg exited with status code ${code}`);
    process.exit(code || 1);
  }
});
