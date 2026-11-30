// server/routes/m3u8ProxyRoutes.js
import { Router } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import { Readable } from 'node:stream';

const router = Router();

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UPSTREAM_TIMEOUT_MS = 12000;
const MAX_PLAYLIST_BYTES = 10 * 1024 * 1024;
const ALLOWED_FORWARD_HEADERS = new Set([
  'referer',
  'user-agent',
  'origin',
  'accept',
  'accept-language',
]);

function isPrivateOrLoopbackIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrLoopbackIp(ip) {
  const clean = String(ip || '').trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!clean) return true;
  if (clean === '::1' || clean === '::') return true;
  if (clean.startsWith('::ffff:')) {
    return isPrivateOrLoopbackIpv4(clean.slice(7));
  }
  const ipVer = net.isIP(clean);
  if (ipVer === 4) return isPrivateOrLoopbackIpv4(clean);
  if (ipVer === 6) {
    if (clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) return true;
    return false;
  }
  return true;
}

function isBlockedHostname(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIP(host)) return isPrivateOrLoopbackIp(host);
  return false;
}

export async function assertSafeUpstreamUrl(parsedUrl) {
  if (!parsedUrl || (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:')) {
    throw Object.assign(new Error('Invalid URL scheme. Only http and https URLs are permitted.'), { statusCode: 400 });
  }
  const allowLocal = process.env.ALLOW_LOCAL_PROXY_TEST === 'true';
  if (allowLocal) return;

  const host = parsedUrl.hostname.replace(/^\[|\]$/g, '');
  if (isBlockedHostname(host)) {
    throw Object.assign(new Error('Target host is blocked by proxy SSRF protection.'), { statusCode: 403 });
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length || records.some((r) => isPrivateOrLoopbackIp(r.address))) {
      throw Object.assign(new Error('Resolved target address is blocked by proxy SSRF protection.'), { statusCode: 403 });
    }
  } catch (err) {
    if (err.statusCode) throw err;
    throw Object.assign(new Error(`Unable to resolve target host: ${err.message}`), { statusCode: 502 });
  }
}

function extractTargetAndHeaders(rawUrlParam, rawHeadersParam) {
  let currentUrl = String(rawUrlParam || '').trim();
  let currentHeadersRaw = rawHeadersParam != null ? String(rawHeadersParam).trim() : '';

  // Unwrap pasted nested proxy URLs (e.g. http://localhost:8787/m3u8-proxy?url=...&headers=...)
  for (let depth = 0; depth < 3; depth++) {
    if (!currentUrl) break;
    let maybeProxy = null;
    try {
      maybeProxy = new URL(currentUrl, 'http://localhost');
    } catch {
      break;
    }
    const isProxyPath = /\/(?:api\/v1\/)?m3u8-proxy\/?$/i.test(maybeProxy.pathname) && maybeProxy.searchParams.has('url');
    if (!isProxyPath) break;

    const nestedUrl = maybeProxy.searchParams.get('url') || '';
    const nestedHeaders = maybeProxy.searchParams.get('headers');
    if (!currentHeadersRaw && nestedHeaders) {
      currentHeadersRaw = nestedHeaders;
    }
    currentUrl = nestedUrl.trim();
  }

  return { targetUrl: currentUrl, rawHeaders: currentHeadersRaw };
}

export function parseCustomHeaders(rawHeaders, targetOrigin) {
  const out = {
    'User-Agent': DEFAULT_USER_AGENT,
    Referer: `${targetOrigin}/`,
    Origin: targetOrigin,
    Accept: '*/*',
  };

  if (!rawHeaders) return out;
  let parsedObj = null;
  const trimmed = String(rawHeaders).trim();

  if (trimmed.startsWith('{')) {
    try {
      parsedObj = JSON.parse(trimmed);
    } catch {
      try {
        parsedObj = JSON.parse(decodeURIComponent(trimmed));
      } catch {}
    }
  } else {
    parsedObj = {};
    for (const part of trimmed.split(/[\r\n;&]+/)) {
      const idx = part.indexOf(':') >= 0 ? part.indexOf(':') : part.indexOf('=');
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k && v) parsedObj[k] = v;
    }
  }

  if (parsedObj && typeof parsedObj === 'object' && !Array.isArray(parsedObj)) {
    for (const [k, v] of Object.entries(parsedObj)) {
      const lower = String(k || '').trim().toLowerCase();
      if (!ALLOWED_FORWARD_HEADERS.has(lower) || v == null) continue;
      const cleanVal = String(v).replace(/[\r\n]+/g, '').trim();
      if (!cleanVal) continue;
      const canonical = lower
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join('-');
      out[canonical] = cleanVal;
    }
  }

  return out;
}

function buildProxyHref(resolvedAbsUrl, rawHeaders) {
  const qs = new URLSearchParams();
  qs.set('url', resolvedAbsUrl);
  if (rawHeaders) qs.set('headers', rawHeaders);
  return `/api/v1/m3u8-proxy?${qs.toString()}`;
}

export function rewriteM3u8Playlist(playlistText, baseUrl, rawHeaders = '') {
  const normalizedLines = String(playlistText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');

  const toProxied = (rawRef) => {
    const trimmedRef = String(rawRef || '').trim();
    if (!trimmedRef || trimmedRef.startsWith('data:') || trimmedRef.startsWith('blob:')) {
      return rawRef;
    }
    try {
      const absUrl = new URL(trimmedRef, baseUrl).toString();
      return buildProxyHref(absUrl, rawHeaders);
    } catch {
      return rawRef;
    }
  };

  return normalizedLines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;

      if (trimmed.startsWith('#')) {
        if (/\bURI=/i.test(line)) {
          return line.replace(/(\bURI=)(?:"([^"]+)"|'([^']+)'|([^,\s]+))/gi, (_, prefix, dq, sq, uq) => {
            const rawUri = dq ?? sq ?? uq ?? '';
            return `${prefix}"${toProxied(rawUri)}"`;
          });
        }
        return line;
      }

      return toProxied(trimmed);
    })
    .join('\n');
}

function isLikelyPlaylist(effectiveUrl, contentType, firstChunkText = '') {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('mpegurl') || ct.includes('m3u8')) return true;
  try {
    const u = new URL(effectiveUrl);
    if (u.pathname.toLowerCase().endsWith('.m3u8')) return true;
  } catch {}
  if (String(firstChunkText).trimStart().startsWith('#EXTM3U')) return true;
  return false;
}

router.options('/', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
  res.status(204).end();
});

router.get('/', async (req, res) => {
  const { targetUrl, rawHeaders } = extractTargetAndHeaders(req.query.url, req.query.headers);
  if (!targetUrl) {
    return res.status(400).json({ error: 'Missing required ?url= parameter.' });
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    return res.status(400).json({ error: 'Malformed target URL.' });
  }

  try {
    await assertSafeUpstreamUrl(parsedUrl);
  } catch (secErr) {
    return res.status(secErr.statusCode || 403).json({ error: secErr.message });
  }

  const outboundHeaders = parseCustomHeaders(rawHeaders, parsedUrl.origin);
  if (req.headers.range) {
    outboundHeaders.Range = String(req.headers.range);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  const onClientClose = () => controller.abort();
  req.on('close', onClientClose);

  try {
    const upstream = await fetch(parsedUrl.toString(), {
      method: 'GET',
      headers: outboundHeaders,
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const effectiveUrl = upstream.url || parsedUrl.toString();
    const contentType = upstream.headers.get('content-type') || '';

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Content-Type, Accept-Ranges');

    if (!upstream.ok && upstream.status !== 206) {
      const errSnippet = await upstream.text().catch(() => '');
      return res.status(upstream.status).json({
        error: `Upstream server responded HTTP ${upstream.status}`,
        detail: errSnippet.slice(0, 200),
      });
    }

    const ctLower = contentType.toLowerCase();
    let effectivePath = '';
    try {
      effectivePath = new URL(effectiveUrl).pathname.toLowerCase();
    } catch {}
    const isBinaryMedia = /\.(mp4|m4s|m4v|m4a|ts|aac|webm|mkv)(\?|#|$)/i.test(effectivePath) || ctLower.startsWith('video/') || ctLower.startsWith('audio/');
    const isUrlOrCtM3u8 =
      ctLower.includes('mpegurl') ||
      ctLower.includes('m3u8') ||
      effectivePath.endsWith('.m3u8');
    const isTextCandidate = !isBinaryMedia && (isUrlOrCtM3u8 || ctLower.startsWith('text/') || !contentType);

    if (isTextCandidate) {
      const arrBuf = await upstream.arrayBuffer();
      if (arrBuf.byteLength <= MAX_PLAYLIST_BYTES) {
        const text = Buffer.from(arrBuf).toString('utf8');
        if (isLikelyPlaylist(effectiveUrl, contentType, text)) {
          const rewritten = rewriteM3u8Playlist(text, effectiveUrl, rawHeaders);
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          return res.status(200).send(rewritten);
        }
      }
      // Small non-playlist payload (e.g. AES-128 key or raw bytes)
      res.status(upstream.status);
      if (contentType) res.setHeader('Content-Type', contentType);
      else res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(arrBuf.byteLength));
      const acceptRanges = upstream.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      return res.send(Buffer.from(arrBuf));
    }

    // Stream binary video/audio/key chunks cleanly with Range / 206 Partial Content support
    res.status(upstream.status);
    res.setHeader('Content-Type', contentType || 'application/octet-stream');
    const contentLen = !upstream.headers.get('content-encoding') ? upstream.headers.get('content-length') : null;
    if (contentLen) res.setHeader('Content-Length', contentLen);
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);
    const acceptRanges = upstream.headers.get('accept-ranges');
    res.setHeader('Accept-Ranges', acceptRanges || 'bytes');

    if (!upstream.body) {
      return res.end();
    }
    const nodeStream = Readable.fromWeb(upstream.body);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502);
      res.end();
    });
    return nodeStream.pipe(res);
  } catch (err) {
    clearTimeout(timeoutId);
    if (res.headersSent) return res.end();
    if (err && err.name === 'AbortError') {
      return res.status(504).json({ error: 'Upstream stream request timed out.' });
    }
    return res.status(502).json({ error: `M3U8 proxy upstream error: ${err.message}` });
  } finally {
    req.off('close', onClientClose);
  }
});

export default router;
