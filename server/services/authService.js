// server/services/authService.js
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import AdminAuth from '../models/AdminAuth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JSON_AUTH_PATH = path.join(__dirname, '../data/admin-auth.json');

export const ADMIN_SESSION_COOKIE = 'cinehub_admin_session';
export const UNTRUSTED_TTL_MS = 24 * 60 * 60 * 1000;      // 24 hours
export const TRUSTED_TTL_MS   = 90 * 24 * 60 * 60 * 1000; // 90 days
export const OTP_TTL_MS       = 10 * 60 * 1000;           // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
const MAX_ACTIVE_SESSIONS     = 25;

let jsonWriteQueue = Promise.resolve();

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

// ─── Cryptography Helpers ───────────────────────────────────────────────────
export function hashSecret(plainText) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(plainText), salt, 64).toString('hex');
  return { salt, hash };
}

export function verifySecret(plainText, salt, expectedHashHex) {
  if (!plainText || !salt || !expectedHashHex) return false;
  try {
    const derived = crypto.scryptSync(String(plainText), String(salt), 64);
    const expected = Buffer.from(String(expectedHashHex), 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashSessionToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

function timingSafeHexEqual(aHex, bHex) {
  if (!aHex || !bHex || aHex.length !== bHex.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(aHex, 'hex'), Buffer.from(bHex, 'hex'));
  } catch {
    return false;
  }
}

// ─── Cookie & Request Metadata Helpers ──────────────────────────────────────
export function parseCookies(req) {
  const header = req?.headers?.cookie;
  const out = {};
  if (!header || typeof header !== 'string') return out;
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) return;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  });
  return out;
}

export function isHttpsRequest(req) {
  if (!req) return false;
  if (req.secure) return true;
  const xfProto = String(req.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return xfProto === 'https';
}

export function buildSessionCookieOptions(req, maxAgeMs) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
    secure: isHttpsRequest(req),
  };
}

export function parseDeviceInfo(req) {
  const ua = String(req?.headers?.['user-agent'] || '');
  let browser = 'Unknown Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/curl/i.test(ua)) browser = 'CLI / cURL';

  let os = 'Unknown OS';
  if (/Windows NT 10\.0|Windows NT 11\.0/i.test(ua)) os = 'Windows';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  const rawIp = String(
    req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
    req?.ip ||
    req?.socket?.remoteAddress ||
    ''
  );
  const ip = rawIp.replace(/^::ffff:/i, '').replace(/^::1$/, '127.0.0.1');

  return {
    browser,
    os,
    deviceName: `${browser} on ${os}`,
    ip: ip || '127.0.0.1',
  };
}

// ─── Persistent Storage Abstraction (MongoDB + JSON Fallback) ───────────────
async function readJsonAuth() {
  try {
    const raw = await fs.readFile(JSON_AUTH_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

function writeJsonAuth(docObj) {
  const payload = JSON.stringify(docObj, null, 2) + '\n';
  jsonWriteQueue = jsonWriteQueue.then(async () => {
    await fs.mkdir(path.dirname(JSON_AUTH_PATH), { recursive: true });
    await fs.writeFile(JSON_AUTH_PATH, payload, 'utf8');
  });
  return jsonWriteQueue;
}

function pruneExpiredSessions(sessions = []) {
  const now = Date.now();
  const valid = (Array.isArray(sessions) ? sessions : []).filter(
    (s) => s && s.tokenHash && s.expiresAt && new Date(s.expiresAt).getTime() > now
  );
  valid.sort((a, b) => new Date(b.lastUsedAt || b.createdAt).getTime() - new Date(a.lastUsedAt || a.createdAt).getTime());
  return valid.slice(0, MAX_ACTIVE_SESSIONS);
}

async function loadAuthRecord() {
  if (isDbConnected()) {
    const doc = await AdminAuth.findOne({ key: 'admin' }).lean();
    if (doc) {
      return {
        key: 'admin',
        passwordSalt: doc.passwordSalt,
        passwordHash: doc.passwordHash,
        passwordUpdatedAt: doc.passwordUpdatedAt,
        sessions: pruneExpiredSessions(doc.sessions),
        recoveryCodes: Array.isArray(doc.recoveryCodes) ? doc.recoveryCodes : [],
        otp: doc.otp || null,
      };
    }
  }
  const jsonDoc = await readJsonAuth();
  if (!jsonDoc) return null;
  return {
    key: 'admin',
    passwordSalt: jsonDoc.passwordSalt,
    passwordHash: jsonDoc.passwordHash,
    passwordUpdatedAt: jsonDoc.passwordUpdatedAt,
    sessions: pruneExpiredSessions(jsonDoc.sessions),
    recoveryCodes: Array.isArray(jsonDoc.recoveryCodes) ? jsonDoc.recoveryCodes : [],
    otp: jsonDoc.otp || null,
  };
}

async function saveAuthRecord(record) {
  const clean = {
    key: 'admin',
    passwordSalt: record.passwordSalt,
    passwordHash: record.passwordHash,
    passwordUpdatedAt: record.passwordUpdatedAt || new Date(),
    sessions: pruneExpiredSessions(record.sessions),
    recoveryCodes: Array.isArray(record.recoveryCodes) ? record.recoveryCodes : [],
    otp: record.otp || null,
  };

  if (isDbConnected()) {
    await AdminAuth.findOneAndUpdate(
      { key: 'admin' },
      { $set: clean },
      { upsert: true, new: true }
    );
  }
  await writeJsonAuth(clean);
  return clean;
}

// ─── Startup Seeding ─────────────────────────────────────────────────────────
export async function ensureAdminAuthSeeded() {
  const existing = await loadAuthRecord();
  if (existing && existing.passwordHash && existing.passwordSalt) {
    // Sync JSON -> MongoDB if DB just came online without admin doc yet
    if (isDbConnected()) {
      const dbDoc = await AdminAuth.findOne({ key: 'admin' }).lean();
      if (!dbDoc) {
        await saveAuthRecord(existing);
      }
    }
    return existing;
  }

  const initialPassword = String(
    process.env.ADMIN_DEFAULT_PASSWORD ||
    process.env.ADMIN_API_KEY ||
    'CinehubAdmin@2026'
  ).trim();

  const { salt, hash } = hashSecret(initialPassword);
  const seeded = await saveAuthRecord({
    key: 'admin',
    passwordSalt: salt,
    passwordHash: hash,
    passwordUpdatedAt: new Date(),
    sessions: [],
    recoveryCodes: [],
    otp: null,
  });

  const sourceLabel = process.env.ADMIN_DEFAULT_PASSWORD
    ? 'ADMIN_DEFAULT_PASSWORD'
    : (process.env.ADMIN_API_KEY ? 'ADMIN_API_KEY' : 'built-in dev default');
  console.log(`[Cinehub Auth] Initialized database admin credentials from ${sourceLabel}.`);
  return seeded;
}

// ─── Login & Session Management ─────────────────────────────────────────────
export async function verifyAdminPassword(plainPassword) {
  if (!plainPassword) return false;
  const authDoc = await ensureAdminAuthSeeded();
  return verifySecret(plainPassword, authDoc.passwordSalt, authDoc.passwordHash);
}

export async function createSession(req, trusted = false) {
  const authDoc = await ensureAdminAuthSeeded();
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const dev = parseDeviceInfo(req);
  const now = new Date();
  const maxAgeMs = trusted ? TRUSTED_TTL_MS : UNTRUSTED_TTL_MS;
  const expiresAt = new Date(now.getTime() + maxAgeMs);

  const sessionObj = {
    id: crypto.randomUUID(),
    tokenHash,
    deviceName: dev.deviceName,
    browser: dev.browser,
    os: dev.os,
    ip: dev.ip,
    trusted: Boolean(trusted),
    createdAt: now,
    lastUsedAt: now,
    expiresAt,
  };

  authDoc.sessions = [sessionObj, ...(authDoc.sessions || [])];
  await saveAuthRecord(authDoc);

  return {
    rawToken,
    maxAgeMs,
    session: sanitizeSession(sessionObj),
  };
}

export function sanitizeSession(s) {
  if (!s) return null;
  return {
    id: s.id,
    deviceName: s.deviceName || 'Unknown Device',
    browser: s.browser || 'Browser',
    os: s.os || 'Unknown OS',
    ip: s.ip || '',
    trusted: Boolean(s.trusted),
    createdAt: s.createdAt,
    lastUsedAt: s.lastUsedAt,
    expiresAt: s.expiresAt,
  };
}

export async function verifySessionToken(rawToken, { touch = true } = {}) {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const authDoc = await loadAuthRecord();
  if (!authDoc || !Array.isArray(authDoc.sessions) || !authDoc.sessions.length) {
    return null;
  }

  const candidateHash = hashSessionToken(rawToken);
  const nowMs = Date.now();
  let matched = null;

  for (const s of authDoc.sessions) {
    if (!s || !s.tokenHash) continue;
    if (timingSafeHexEqual(candidateHash, s.tokenHash)) {
      if (new Date(s.expiresAt).getTime() > nowMs) {
        matched = s;
      }
      break;
    }
  }

  if (!matched) return null;

  if (touch) {
    const lastUsedMs = new Date(matched.lastUsedAt || 0).getTime();
    if (nowMs - lastUsedMs > 60 * 1000) {
      matched.lastUsedAt = new Date(nowMs);
      await saveAuthRecord(authDoc).catch(() => {});
    }
  }

  return {
    session: sanitizeSession(matched),
    authDoc,
  };
}

export async function revokeSessionByToken(rawToken) {
  if (!rawToken) return false;
  const authDoc = await loadAuthRecord();
  if (!authDoc) return false;
  const targetHash = hashSessionToken(rawToken);
  const before = (authDoc.sessions || []).length;
  authDoc.sessions = (authDoc.sessions || []).filter((s) => !timingSafeHexEqual(targetHash, s.tokenHash));
  if (authDoc.sessions.length !== before) {
    await saveAuthRecord(authDoc);
    return true;
  }
  return false;
}

export async function revokeSessionById(sessionId) {
  if (!sessionId) return false;
  const authDoc = await loadAuthRecord();
  if (!authDoc) return false;
  const before = (authDoc.sessions || []).length;
  authDoc.sessions = (authDoc.sessions || []).filter((s) => s.id !== sessionId);
  if (authDoc.sessions.length !== before) {
    await saveAuthRecord(authDoc);
    return true;
  }
  return false;
}

export async function revokeAllSessions(exceptSessionId = null) {
  const authDoc = await loadAuthRecord();
  if (!authDoc) return 0;
  const before = (authDoc.sessions || []).length;
  authDoc.sessions = exceptSessionId
    ? (authDoc.sessions || []).filter((s) => s.id === exceptSessionId)
    : [];
  const revokedCount = before - authDoc.sessions.length;
  await saveAuthRecord(authDoc);
  return revokedCount;
}

// ─── Security Management: Change Password & Backup Recovery Codes ───────────
export async function changeAdminPassword(currentPassword, newPassword, currentSessionId = null) {
  const authDoc = await ensureAdminAuthSeeded();
  if (!verifySecret(currentPassword, authDoc.passwordSalt, authDoc.passwordHash)) {
    throw Object.assign(new Error('Current password is incorrect.'), { statusCode: 401 });
  }
  const { salt, hash } = hashSecret(newPassword);
  authDoc.passwordSalt = salt;
  authDoc.passwordHash = hash;
  authDoc.passwordUpdatedAt = new Date();
  authDoc.otp = null;

  const before = (authDoc.sessions || []).length;
  authDoc.sessions = currentSessionId
    ? (authDoc.sessions || []).filter((s) => s.id === currentSessionId)
    : [];
  const revokedOthersCount = before - authDoc.sessions.length;

  await saveAuthRecord(authDoc);
  return { revokedOthersCount };
}

export async function getSecuritySummary(currentSessionId = '') {
  const authDoc = await ensureAdminAuthSeeded();
  const smtpConfigured = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
  const rawEmail = String(process.env.ADMIN_EMAIL || process.env.SMTP_USER || '').trim();
  const maskedEmail = rawEmail
    ? rawEmail.replace(/^(.{1,2})[^@]*(@.*)$/, (_, a, b) => `${a}***${b}`)
    : '';

  return {
    currentSessionId,
    passwordUpdatedAt: authDoc.passwordUpdatedAt,
    remainingBackupCodesCount: Array.isArray(authDoc.recoveryCodes) ? authDoc.recoveryCodes.length : 0,
    emailConfigured: smtpConfigured && Boolean(rawEmail),
    adminEmailMasked: maskedEmail,
    sessions: (authDoc.sessions || []).map(sanitizeSession),
  };
}

function generateFormattedRecoveryCode() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let raw = '';
  const bytes = crypto.randomBytes(12);
  for (let i = 0; i < 12; i++) {
    raw += chars[bytes[i] % chars.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

export async function generateBackupRecoveryCodes(count = 5) {
  const authDoc = await ensureAdminAuthSeeded();
  const plainCodes = [];
  const hashedRecords = [];

  for (let i = 0; i < count; i++) {
    const code = generateFormattedRecoveryCode();
    plainCodes.push(code);
    const normalized = code.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const { salt, hash } = hashSecret(normalized);
    hashedRecords.push({
      id: crypto.randomUUID(),
      salt,
      hash,
      createdAt: new Date(),
    });
  }

  authDoc.recoveryCodes = hashedRecords;
  await saveAuthRecord(authDoc);
  return plainCodes;
}

// ─── Dual Forgot Password: Email OTP & Backup Recovery Codes ────────────────
export async function requestPasswordResetOtp() {
  const authDoc = await ensureAdminAuthSeeded();
  const otpCode = String(crypto.randomInt(100000, 1000000));
  const { salt, hash } = hashSecret(otpCode);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  authDoc.otp = {
    salt,
    hash,
    attempts: 0,
    requestedAt: now,
    expiresAt,
  };
  await saveAuthRecord(authDoc);

  const smtpUser = String(process.env.SMTP_USER || '').trim();
  const smtpPass = String(process.env.SMTP_PASS || '').trim();
  const adminEmail = String(process.env.ADMIN_EMAIL || smtpUser || '').trim();

  if (!smtpUser || !smtpPass || !adminEmail) {
    console.log('\n============================================================');
    console.log(`[Cinehub Auth] Local Dev OTP: ${otpCode} (expires in 10 minutes)`);
    console.log('============================================================\n');
    return {
      devFallback: true,
      message: 'SMTP is not configured in .env. Check the Node.js server terminal for your 6-digit OTP.',
    };
  }

  const smtpHost = String(process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const smtpPort = Number(process.env.SMTP_PORT) || 465;

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  await transporter.sendMail({
    from: `"Cinehub Admin Security" <${smtpUser}>`,
    to: adminEmail,
    subject: 'Cinehub Admin Password Reset OTP',
    text: `Your Cinehub Admin password reset code is: ${otpCode}\n\nThis code expires in 10 minutes. If you did not request this, ignore this email.`,
    html: `
      <div style="background:#0a0d14;color:#f8fafc;padding:28px;font-family:Segoe UI,Arial,sans-serif;border-radius:16px;border:1px solid rgba(251,146,2,0.4);max-width:480px;margin:auto;">
        <h2 style="margin:0 0 8px;color:#fb9202;">Cinehub CMS Security</h2>
        <p style="margin:0 0 18px;color:#cbd5e1;font-size:14px;">Use this one-time 6-digit verification code to reset your Admin password. It expires in <strong>10 minutes</strong>.</p>
        <div style="background:#121622;border:1px solid #fb9202;border-radius:12px;padding:16px;text-align:center;font-size:28px;font-weight:800;letter-spacing:8px;color:#fff;margin-bottom:18px;">
          ${otpCode}
        </div>
        <p style="margin:0;color:#94a3b8;font-size:12px;">If you did not initiate this recovery request, your current password remains unchanged.</p>
      </div>
    `,
  });

  const masked = adminEmail.replace(/^(.{1,2})[^@]*(@.*)$/, (_, a, b) => `${a}***${b}`);
  return {
    devFallback: false,
    message: `A 6-digit verification code has been sent to ${masked}.`,
  };
}

export async function resetPasswordWithOtp(otpInput, newPassword) {
  const authDoc = await ensureAdminAuthSeeded();
  const otp = authDoc.otp;

  if (!otp || !otp.hash || !otp.salt || !otp.expiresAt) {
    throw Object.assign(new Error('No active OTP request found. Please request a new code.'), { statusCode: 400 });
  }

  if (new Date(otp.expiresAt).getTime() <= Date.now()) {
    authDoc.otp = null;
    await saveAuthRecord(authDoc);
    throw Object.assign(new Error('This OTP has expired. Please request a new 6-digit code.'), { statusCode: 400 });
  }

  if ((otp.attempts || 0) >= OTP_MAX_ATTEMPTS) {
    authDoc.otp = null;
    await saveAuthRecord(authDoc);
    throw Object.assign(new Error('Too many invalid OTP attempts. Please request a new code.'), { statusCode: 429 });
  }

  const cleanOtp = String(otpInput || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanOtp) || !verifySecret(cleanOtp, otp.salt, otp.hash)) {
    authDoc.otp.attempts = (authDoc.otp.attempts || 0) + 1;
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - authDoc.otp.attempts);
    if (remaining === 0) authDoc.otp = null;
    await saveAuthRecord(authDoc);
    throw Object.assign(
      new Error(remaining > 0 ? `Invalid 6-digit OTP (${remaining} attempts remaining).` : 'Too many invalid OTP attempts. Please request a new code.'),
      { statusCode: 401 }
    );
  }

  const { salt, hash } = hashSecret(newPassword);
  authDoc.passwordSalt = salt;
  authDoc.passwordHash = hash;
  authDoc.passwordUpdatedAt = new Date();
  authDoc.otp = null;
  authDoc.sessions = []; // Revoke all old sessions

  await saveAuthRecord(authDoc);
  return { ok: true };
}

export async function resetPasswordWithBackupCode(codeInput, newPassword) {
  const authDoc = await ensureAdminAuthSeeded();
  const codes = Array.isArray(authDoc.recoveryCodes) ? authDoc.recoveryCodes : [];
  if (!codes.length) {
    throw Object.assign(new Error('No backup recovery codes are available.'), { statusCode: 400 });
  }

  const normalized = String(codeInput || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  if (!normalized || normalized.length < 8) {
    throw Object.assign(new Error('Invalid recovery code format.'), { statusCode: 400 });
  }

  let matchedIdx = -1;
  for (let i = 0; i < codes.length; i++) {
    const entry = codes[i];
    if (verifySecret(normalized, entry.salt, entry.hash)) {
      matchedIdx = i;
      break;
    }
  }

  if (matchedIdx === -1) {
    throw Object.assign(new Error('Invalid or already used backup recovery code.'), { statusCode: 401 });
  }

  // Burn the used code permanently, update password, clear OTP, and revoke all active sessions
  codes.splice(matchedIdx, 1);
  const { salt, hash } = hashSecret(newPassword);
  authDoc.passwordSalt = salt;
  authDoc.passwordHash = hash;
  authDoc.passwordUpdatedAt = new Date();
  authDoc.recoveryCodes = codes;
  authDoc.otp = null;
  authDoc.sessions = [];

  await saveAuthRecord(authDoc);
  return { remainingBackupCodesCount: codes.length };
}
