// server/middleware/auth.js
import { ADMIN_SESSION_COOKIE, parseCookies, verifySessionToken } from '../services/authService.js';

/**
 * requireAdminAuth — Strict database-backed HttpOnly cookie session enforcement.
 * Rejects any request without an active, non-expired session in MongoDB / JSON store.
 */
export async function requireAdminAuth(req, res, next) {
  try {
    const cookies = parseCookies(req);
    const rawToken = cookies[ADMIN_SESSION_COOKIE];
    if (!rawToken) {
      return res.status(401).json({ error: 'Unauthorized: admin login required.' });
    }

    const result = await verifySessionToken(rawToken, { touch: true });
    if (!result || !result.session) {
      return res.status(401).json({ error: 'Unauthorized: session expired or revoked.' });
    }

    req.adminSession = result.session;
    req.adminRawToken = rawToken;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized: authentication failed.' });
  }
}

/**
 * Check session cookie cleanly without mutating or failing — used by rate-limit skip logic.
 */
export async function hasValidAdminCookie(req) {
  try {
    const cookies = parseCookies(req);
    const rawToken = cookies[ADMIN_SESSION_COOKIE];
    if (!rawToken) return false;
    const result = await verifySessionToken(rawToken, { touch: false });
    return Boolean(result && result.session);
  } catch {
    return false;
  }
}

// Keep existing named export intact so all existing route imports work cleanly
export const requireApiKey = requireAdminAuth;
