// server/routes/authRoutes.js
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  ADMIN_SESSION_COOKIE,
  parseCookies,
  buildSessionCookieOptions,
  verifyAdminPassword,
  createSession,
  verifySessionToken,
  revokeSessionByToken,
  revokeSessionById,
  revokeAllSessions,
  changeAdminPassword,
  getSecuritySummary,
  generateBackupRecoveryCodes,
  requestPasswordResetOtp,
  resetPasswordWithOtp,
  resetPasswordWithBackupCode,
} from '../services/authService.js';
import { requireAdminAuth } from '../middleware/auth.js';

const router = Router();

// Strict brute-force rate limiters on authentication & password recovery
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many login attempts. Please wait 15 minutes before trying again.' },
});

const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many OTP requests. Please wait 15 minutes before trying again.' },
});

function validateNewPassword(newPassword, confirmPassword) {
  const pw = String(newPassword || '');
  if (pw.length < 6) return 'New password must be at least 6 characters long.';
  if (pw.length > 128) return 'New password cannot exceed 128 characters.';
  if (confirmPassword !== undefined && pw !== String(confirmPassword)) {
    return 'New password and confirmation do not match.';
  }
  return '';
}

// ─── GET /api/v1/auth/session ────────────────────────────────────────────────
router.get('/session', async (req, res) => {
  try {
    const cookies = parseCookies(req);
    const rawToken = cookies[ADMIN_SESSION_COOKIE];
    if (!rawToken) {
      return res.json({ authenticated: false });
    }
    const verified = await verifySessionToken(rawToken, { touch: true });
    if (!verified) {
      res.clearCookie(ADMIN_SESSION_COOKIE, { path: '/' });
      return res.json({ authenticated: false });
    }
    return res.json({
      authenticated: true,
      session: verified.session,
    });
  } catch (err) {
    res.status(500).json({ authenticated: false, error: err.message });
  }
});

// ─── POST /api/v1/auth/login ─────────────────────────────────────────────────
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const password = String(req.body?.password || '');
    const trustDevice = Boolean(req.body?.trustDevice);

    if (!password) {
      return res.status(400).json({ ok: false, error: 'Password is required.' });
    }

    const ok = await verifyAdminPassword(password);
    if (!ok) {
      return res.status(401).json({ ok: false, error: 'Incorrect admin password.' });
    }

    const { rawToken, maxAgeMs, session } = await createSession(req, trustDevice);
    res.cookie(ADMIN_SESSION_COOKIE, rawToken, buildSessionCookieOptions(req, maxAgeMs));

    return res.json({
      ok: true,
      session,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── POST /api/v1/auth/logout ────────────────────────────────────────────────
router.post('/logout', async (req, res) => {
  try {
    const cookies = parseCookies(req);
    const rawToken = cookies[ADMIN_SESSION_COOKIE];
    if (rawToken) {
      await revokeSessionByToken(rawToken);
    }
    res.clearCookie(ADMIN_SESSION_COOKIE, { path: '/' });
    return res.json({ ok: true });
  } catch (err) {
    res.clearCookie(ADMIN_SESSION_COOKIE, { path: '/' });
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── GET /api/v1/auth/security (Protected) ───────────────────────────────────
router.get('/security', requireAdminAuth, async (req, res) => {
  try {
    const summary = await getSecuritySummary(req.adminSession?.id || '');
    return res.json({ data: summary });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/v1/auth/change-password (Protected) ──────────────────────────
router.post('/change-password', requireAdminAuth, async (req, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = req.body?.confirmPassword;

    if (!currentPassword) {
      return res.status(400).json({ error: 'Current password is required.' });
    }
    const validationErr = validateNewPassword(newPassword, confirmPassword);
    if (validationErr) {
      return res.status(400).json({ error: validationErr });
    }

    const { revokedOthersCount } = await changeAdminPassword(
      currentPassword,
      newPassword,
      req.adminSession?.id || null
    );

    return res.json({
      ok: true,
      message: `Password updated successfully.${revokedOthersCount > 0 ? ` Signed out ${revokedOthersCount} other device(s).` : ''}`,
      revokedOthersCount,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// ─── DELETE /api/v1/auth/sessions/:id (Protected) ────────────────────────────
router.delete('/sessions/:id', requireAdminAuth, async (req, res) => {
  try {
    const targetId = String(req.params.id || '').trim();
    if (!targetId) return res.status(400).json({ error: 'Session ID is required.' });

    const isCurrent = targetId === req.adminSession?.id;
    const removed = await revokeSessionById(targetId);
    if (!removed) return res.status(404).json({ error: 'Session not found.' });

    if (isCurrent) {
      res.clearCookie(ADMIN_SESSION_COOKIE, { path: '/' });
    }

    return res.json({ ok: true, revokedCurrent: isCurrent });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/v1/auth/sessions/revoke-others (Protected) ───────────────────
router.post('/sessions/revoke-others', requireAdminAuth, async (req, res) => {
  try {
    const count = await revokeAllSessions(req.adminSession?.id || null);
    return res.json({ ok: true, revokedCount: count });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/v1/auth/backup-codes/generate (Protected) ─────────────────────
router.post('/backup-codes/generate', requireAdminAuth, async (req, res) => {
  try {
    const codes = await generateBackupRecoveryCodes(5);
    return res.json({
      ok: true,
      codes,
      remainingBackupCodesCount: codes.length,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/v1/auth/forgot/request-otp ────────────────────────────────────
router.post('/forgot/request-otp', otpRequestLimiter, async (req, res) => {
  try {
    const result = await requestPasswordResetOtp();
    return res.json({
      ok: true,
      devFallback: result.devFallback,
      message: result.message,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: `Could not generate/send OTP: ${err.message}` });
  }
});

// ─── POST /api/v1/auth/forgot/reset-otp ──────────────────────────────────────
router.post('/forgot/reset-otp', loginLimiter, async (req, res) => {
  try {
    const otp = String(req.body?.otp || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = req.body?.confirmPassword;

    const validationErr = validateNewPassword(newPassword, confirmPassword);
    if (validationErr) {
      return res.status(400).json({ ok: false, error: validationErr });
    }

    await resetPasswordWithOtp(otp, newPassword);
    res.clearCookie(ADMIN_SESSION_COOKIE, { path: '/' });
    return res.json({
      ok: true,
      message: 'Password reset via OTP! All previous sessions were signed out.',
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

// ─── POST /api/v1/auth/forgot/reset-backup ───────────────────────────────────
router.post('/forgot/reset-backup', loginLimiter, async (req, res) => {
  try {
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = req.body?.confirmPassword;

    const validationErr = validateNewPassword(newPassword, confirmPassword);
    if (validationErr) {
      return res.status(400).json({ ok: false, error: validationErr });
    }

    const { remainingBackupCodesCount } = await resetPasswordWithBackupCode(code, newPassword);
    res.clearCookie(ADMIN_SESSION_COOKIE, { path: '/' });
    return res.json({
      ok: true,
      remainingBackupCodesCount,
      message: `Password reset using backup code! (${remainingBackupCodesCount} backup code(s) remaining.)`,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

export default router;
