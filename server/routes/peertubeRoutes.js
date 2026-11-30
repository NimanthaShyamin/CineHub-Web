// server/routes/peertubeRoutes.js
import { Router } from 'express';
import { assertSafeUpstreamUrl } from './m3u8ProxyRoutes.js';

const router = Router();

const PEERTUBE_TIMEOUT_MS = 9000;
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Extracts PeerTube instance origin and video ID/shortUUID from watch or embed URLs.
 * Supports: /w/<id>, /videos/watch/<id>, /videos/embed/<id>
 */
export function parsePeerTubeUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  const match = parsed.pathname.match(/^\/(?:w|videos\/watch|videos\/embed)\/([a-zA-Z0-9_-]{4,64})(?:\/|$)/i);
  if (!match || !match[1]) return null;

  return {
    parsedUrl: parsed,
    origin: parsed.origin,
    videoId: match[1],
  };
}

function buildProxyUrl(targetUrl) {
  return `/api/v1/m3u8-proxy?url=${encodeURIComponent(targetUrl)}`;
}

function buildCaptionProxyUrl(targetUrl) {
  return `/api/v1/peertube/caption?url=${encodeURIComponent(targetUrl)}`;
}

async function fetchPeerTubeJson(apiUrl) {
  const res = await fetch(apiUrl, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': DEFAULT_USER_AGENT,
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(PEERTUBE_TIMEOUT_MS),
  });
  return res;
}

export function extractPeerTubeMedia(videoData, captionsList, origin) {
  const playlists = Array.isArray(videoData?.streamingPlaylists) ? videoData.streamingPlaylists : [];
  const hlsEntry =
    playlists.find((p) => p?.playlistUrl && (p.type === 1 || String(p.type || '').toLowerCase() === 'hls')) ||
    playlists.find((p) => p?.playlistUrl);

  let hlsUrl = '';
  if (hlsEntry?.playlistUrl) {
    try {
      hlsUrl = new URL(hlsEntry.playlistUrl, origin).toString();
    } catch {}
  }

  // Gather ALL direct MP4 files across video.files and streamingPlaylists[].files sorted highest -> lowest
  const rawFiles = [
    ...(Array.isArray(videoData?.files) ? videoData.files : []),
    ...playlists.flatMap((p) => (Array.isArray(p?.files) ? p.files : [])),
  ];

  const byHeight = new Map();
  const unkeyedMp4s = [];

  for (const f of rawFiles) {
    const candidate = f?.fileUrl || f?.fileDownloadUrl || '';
    if (!candidate) continue;
    const clean = candidate.split('?')[0].toLowerCase();
    const isMp4 = clean.endsWith('.mp4') || String(f?.mimeType || '').toLowerCase().includes('mp4');
    if (!isMp4) continue;

    let absUrl;
    try {
      absUrl = new URL(candidate, origin).toString();
    } catch {
      continue;
    }

    const height = Number(f?.resolution?.id || 0);
    const label = String(f?.resolution?.label || (height > 0 ? `${height}p` : 'MP4')).trim();
    const entry = { label, height, url: absUrl };

    if (height > 0) {
      if (!byHeight.has(height)) {
        byHeight.set(height, entry);
      }
    } else if (!unkeyedMp4s.some((u) => u.url === absUrl)) {
      unkeyedMp4s.push(entry);
    }
  }

  const qualities = [
    ...Array.from(byHeight.values()).sort((a, b) => b.height - a.height),
    ...unkeyedMp4s,
  ];
  const highestMp4Url = qualities[0]?.url || '';

  const rawCaptions = Array.isArray(captionsList) && captionsList.length
    ? captionsList
    : (Array.isArray(videoData?.captions) ? videoData.captions : []);

  const seenUrls = new Set();
  const captions = rawCaptions
    .map((c) => {
      const rawCapPath = c?.fileUrl || c?.captionPath || '';
      if (!rawCapPath) return null;
      try {
        const absCapUrl = new URL(rawCapPath, origin).toString();
        if (seenUrls.has(absCapUrl)) return null;
        seenUrls.add(absCapUrl);
        return {
          label: String(c?.language?.label || c?.label || c?.language?.id || 'Subtitles').trim(),
          lang: String(c?.language?.id || c?.lang || 'en').trim().toLowerCase(),
          url: buildCaptionProxyUrl(absCapUrl),
        };
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  if (hlsUrl) {
    return {
      streamUrl: buildProxyUrl(hlsUrl),
      directUrl: hlsUrl,
      streamType: 'hls',
      qualities,
      captions,
    };
  }

  if (highestMp4Url) {
    return {
      streamUrl: highestMp4Url,
      directUrl: highestMp4Url,
      streamType: 'mp4',
      qualities,
      captions,
    };
  }

  return null;
}

// GET /api/v1/peertube/caption?url=<encodedCaptionUrl>
router.get('/caption', async (req, res) => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl) {
    return res.status(400).json({ error: 'Missing ?url= parameter.' });
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: 'Malformed caption URL.' });
  }

  try {
    await assertSafeUpstreamUrl(parsedUrl);
  } catch (secErr) {
    return res.status(secErr.statusCode || 403).json({ error: secErr.message });
  }

  try {
    const upstream = await fetch(parsedUrl.toString(), {
      method: 'GET',
      headers: {
        Accept: 'text/vtt,text/plain,*/*',
        'User-Agent': DEFAULT_USER_AGENT,
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(PEERTUBE_TIMEOUT_MS),
    });

    res.setHeader('Access-Control-Allow-Origin', '*');
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: `Caption fetch failed (HTTP ${upstream.status})` });
    }

    const body = await upstream.text();
    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send(body);
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      return res.status(504).json({ error: 'Caption request timed out.' });
    }
    return res.status(502).json({ error: `Caption proxy error: ${err.message}` });
  }
});

// GET /api/v1/peertube/resolve?url=<encodedPeerTubeUrl>
router.get('/resolve', async (req, res) => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl) {
    return res.status(400).json({ error: 'Missing ?url= parameter.' });
  }

  const parsed = parsePeerTubeUrl(rawUrl);
  if (!parsed) {
    return res.status(400).json({ error: 'URL is not a recognized PeerTube watch or embed URL.' });
  }

  try {
    await assertSafeUpstreamUrl(parsed.parsedUrl);
  } catch (secErr) {
    return res.status(secErr.statusCode || 403).json({ error: secErr.message });
  }

  const encodedId = encodeURIComponent(parsed.videoId);
  const videoApiUrl = `${parsed.origin}/api/v1/videos/${encodedId}`;
  const captionsApiUrl = `${parsed.origin}/api/v1/videos/${encodedId}/captions`;

  try {
    const [videoResSettled, captionsResSettled] = await Promise.allSettled([
      fetchPeerTubeJson(videoApiUrl),
      fetchPeerTubeJson(captionsApiUrl),
    ]);

    if (videoResSettled.status !== 'fulfilled') {
      const reason = videoResSettled.reason;
      if (reason?.name === 'TimeoutError' || reason?.name === 'AbortError') {
        return res.status(504).json({ error: 'PeerTube metadata request timed out.' });
      }
      return res.status(502).json({ error: `Failed to reach PeerTube instance: ${reason?.message || 'Network error'}` });
    }

    const videoRes = videoResSettled.value;
    if (!videoRes.ok) {
      return res.status(videoRes.status === 404 ? 404 : 502).json({
        error: `PeerTube instance returned HTTP ${videoRes.status}`,
      });
    }

    const videoData = await videoRes.json();
    let captionsData = [];
    if (captionsResSettled.status === 'fulfilled' && captionsResSettled.value.ok) {
      const parsedCaps = await captionsResSettled.value.json().catch(() => null);
      if (Array.isArray(parsedCaps?.data)) captionsData = parsedCaps.data;
      else if (Array.isArray(parsedCaps)) captionsData = parsedCaps;
    }

    const media = extractPeerTubeMedia(videoData, captionsData, parsed.origin);
    if (!media) {
      return res.status(404).json({ error: 'No playable HLS or MP4 stream found for this PeerTube video.' });
    }

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.json(media);
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      return res.status(504).json({ error: 'PeerTube metadata request timed out.' });
    }
    return res.status(502).json({ error: `PeerTube resolve error: ${err.message}` });
  }
});

export default router;
