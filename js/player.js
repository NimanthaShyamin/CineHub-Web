/**
 * Cinehub Persistent Floating Video Player & Streaming Engine
 * Phase 7 — Pure Vanilla ES6+ (Rules 1-6 Compliant)
 * Features:
 *   - Non-blocking floating player across all views (Home, Movie, etc.)
 *   - Modes: Compact Mini-Mode (PiP in bottom-right), Expanded Theatre, Fullscreen
 *   - Low-Data auto-capping: throttles HLS bitrate in mini-mode to save bandwidth
 *   - Touch & gesture controls: double-tap seek (-10s / +10s), swipe scrub, play/pause
 *   - Keyboard shortcuts with visual OSD feedback
 *   - Multi-Server switching, Subtitle CC, TV series episodes & trailer support
 *   - Strict persistence: continues playing across soft navigation until closed via (X)
 */

import { isLowDataMode } from './data-mode.js';
import {
  getWatchProgress,
  getMovieProgress,
  getEpisodeProgress,
  saveMovieWatchProgress,
  recordEpisodeProgress,
} from './watch-state.js';

export { getWatchProgress, getMovieProgress, recordEpisodeProgress };

const API_BASE =
  (typeof window !== 'undefined' &&
    (window.location.protocol === 'file:' || (window.location.port && window.location.port !== '5000')))
    ? 'http://localhost:5000'
    : '';

let hlsInstance = null;
let currentMovie = null;
let currentServerUrl = null;
let playerMode = 'expanded'; // 'expanded' | 'minimized'
let isPlayerActive = false;
let isSeeking = false;
let progressTimer = null;
let osdTimer = null;
let isTrailerActive = false;
let isEmbedActive = false;
let wasFullscreenBeforeMini = false;
let pendingMiniTransition = false;
let isScreenLocked = false;
let basePlaybackRate = 1;
let brightnessMode = 'auto'; // 'auto' | 0..100
let idleHideTimer = null;
let unlockAutoHideTimer = null;
let suppressClickUntil = 0;
let isPointerOverBars = false;
let hasOpenPlayerMenu = false;
let statePersistTimer = null;
let clickPlayTimer = null;
let streamActivationSeq = 0;
let activeSubtitleIdx = -1;
let activeMp4Qualities = [];
let activeMp4QualityIdx = -1;
let mp4SwitchSeq = 0;
const PEERTUBE_RESOLVE_CACHE = new Map();
const CW_KEY = 'cinehub_watch_progress';
const WL_KEY = 'cinehub_watchlist';
const MINI_POS_KEY = 'cinehub_player_pos_mini';
const LARGE_POS_KEY = 'cinehub_player_pos_large';
const PLAYER_STATE_KEY = 'cinehub_active_player_state';

function isMobileViewport() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches;
}

function persistPlayerState() {
  if (!isPlayerActive || !currentMovie) return;
  try {
    const video = $('floating-video');
    const state = {
      isOpen: true,
      movieId: currentMovie.id || currentMovie._id || '',
      slug: currentMovie.slug || '',
      title: currentMovie.title || '',
      streamUrl: currentServerUrl || currentMovie.hlsUrl || '',
      season: activeEpisodeContext?.season ?? null,
      episode: activeEpisodeContext?.episode ?? null,
      trailerUrl: isTrailerActive ? (currentMovie.trailerUrl || '') : '',
      isTrailer: Boolean(isTrailerActive),
      movieSnapshot: {
        id: currentMovie.id || currentMovie._id || '',
        _id: currentMovie._id || currentMovie.id || '',
        slug: currentMovie.slug || '',
        title: currentMovie.title || 'Untitled',
        hlsUrl: currentMovie.hlsUrl || '',
        trailerUrl: currentMovie.trailerUrl || '',
        servers: Array.isArray(currentMovie.servers) ? currentMovie.servers : [],
        subtitles: Array.isArray(currentMovie.subtitles) ? currentMovie.subtitles : [],
        contentType: currentMovie.contentType || 'movie',
      },
      currentTime: video ? Number(video.currentTime || 0) : 0,
      paused: video ? Boolean(video.paused) : false,
      mode: isMobileViewport() ? 'expanded' : playerMode,
      volume: video ? Number(video.volume ?? 1) : 1,
      muted: video ? Boolean(video.muted) : false,
      speed: basePlaybackRate || 1,
      isFullscreen: Boolean(document.fullscreenElement || document.webkitFullscreenElement),
      savedAt: Date.now(),
    };
    localStorage.setItem(PLAYER_STATE_KEY, JSON.stringify(state));
  } catch {}
}

function clearPersistedPlayerState() {
  try {
    localStorage.removeItem(PLAYER_STATE_KEY);
  } catch {}
}

function readStoredPos(storageKey) {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (raw && Number.isFinite(raw.left) && Number.isFinite(raw.top)) return raw;
  } catch {}
  return null;
}

function saveStoredPos(storageKey, pos) {
  try {
    if (pos && Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
      localStorage.setItem(storageKey, JSON.stringify({ left: Math.round(pos.left), top: Math.round(pos.top) }));
    }
  } catch {}
}

let savedMiniPos = readStoredPos(MINI_POS_KEY);
let savedLargePos = readStoredPos(LARGE_POS_KEY);

// ─── DOM Helpers ─────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);

function formatTime(seconds) {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function showPlayerOsd(text, durationMs = 650) {
  const osd = $('floating-osd');
  if (!osd) return;
  osd.textContent = text;
  osd.hidden = false;
  osd.classList.add('is-visible');
  clearTimeout(osdTimer);
  osdTimer = setTimeout(() => {
    osd.classList.remove('is-visible');
    setTimeout(() => { if (!osd.classList.contains('is-visible')) osd.hidden = true; }, 200);
  }, Math.max(400, Number(durationMs) || 650));
}

// ─── Continue Watching (localStorage) ────────────────────────────────────────
let lastTrackedMediaMeta = { movieId: '', duration: 0, currentTime: 0 };
let activeEpisodeContext = null;

export function saveWatchProgress(movieId, currentTime, duration, episodeCtx = activeEpisodeContext) {
  if (!movieId) return;
  const cleanTime = Number(currentTime);
  let cleanDur = Number(duration);
  if (!Number.isFinite(cleanTime) || cleanTime <= 2) return;

  // Fallback to tracked full stream duration if MSE teardown truncated video.duration
  if (
    lastTrackedMediaMeta.movieId === String(movieId) &&
    Number.isFinite(lastTrackedMediaMeta.duration) &&
    lastTrackedMediaMeta.duration > 1 &&
    (!Number.isFinite(cleanDur) || cleanDur < 1 || lastTrackedMediaMeta.duration > cleanDur * 1.25)
  ) {
    cleanDur = lastTrackedMediaMeta.duration;
  }

  saveMovieWatchProgress(movieId, cleanTime, cleanDur, episodeCtx);
}

// ─── Watchlist (localStorage) ─────────────────────────────────────────────────
export function getWatchlist() {
  try { return JSON.parse(localStorage.getItem(WL_KEY) || '[]'); } catch { return []; }
}

export function isInWatchlist(movieId) {
  return getWatchlist().includes(movieId);
}

export function toggleWatchlist(movieId) {
  let list = getWatchlist();
  if (list.includes(movieId)) {
    list = list.filter((id) => id !== movieId);
  } else {
    list.push(movieId);
  }
  localStorage.setItem(WL_KEY, JSON.stringify(list));
  window.dispatchEvent(new CustomEvent('cinehub:watchlistchange', { detail: { movieId } }));
  return list.includes(movieId);
}

// ─── Subtitles / CC ──────────────────────────────────────────────────────────
function mergeSubtitleTracks(baseSubs = [], extraSubs = []) {
  const combined = [...(Array.isArray(baseSubs) ? baseSubs : []), ...(Array.isArray(extraSubs) ? extraSubs : [])];
  const seen = new Set();
  const out = [];
  for (const sub of combined) {
    const url = String(sub?.url || '').trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({
      url,
      lang: String(sub?.lang || 'en').trim() || 'en',
      label: String(sub?.label || sub?.lang || 'Subtitles').trim() || 'Subtitles',
    });
  }
  return out;
}

function setActiveSubtitleTrack(video, targetIdx) {
  if (!video) return;
  const tracks = video.textTracks;
  activeSubtitleIdx = Number.isInteger(targetIdx) && targetIdx >= 0 && targetIdx < tracks.length ? targetIdx : -1;

  for (let i = 0; i < tracks.length; i++) {
    tracks[i].mode = i === activeSubtitleIdx ? 'showing' : 'hidden';
  }

  const ccBtn = $('floating-cc-btn');
  const ccOn = activeSubtitleIdx >= 0;
  if (ccBtn) {
    ccBtn.classList.toggle('is-active', ccOn);
    ccBtn.setAttribute('aria-pressed', String(ccOn));
  }
  renderCCDropdown(video);
}

function renderCCDropdown(video) {
  const dropdown = $('floating-cc-dropdown');
  if (!dropdown || !video) return;
  const tracks = video.textTracks;
  const count = tracks ? tracks.length : 0;

  let html = `
    <button type="button" class="server-opt-btn ${activeSubtitleIdx < 0 ? 'is-active' : ''}" data-cc-idx="-1">
      ${count ? 'Off' : 'Off (No Subtitles)'}
    </button>
  `;

  for (let i = 0; i < count; i++) {
    const label = tracks[i].label || tracks[i].language || `Track ${i + 1}`;
    html += `
      <button type="button" class="server-opt-btn ${activeSubtitleIdx === i ? 'is-active' : ''}" data-cc-idx="${i}">
        ${label.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))}
      </button>
    `;
  }

  dropdown.innerHTML = html;
  dropdown.querySelectorAll('.server-opt-btn').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const idx = parseInt(btn.dataset.ccIdx, 10);
      setActiveSubtitleTrack(video, idx);
      dropdown.hidden = true;
      if (idx >= 0 && tracks[idx]) {
        showPlayerOsd(`Subtitles: ${tracks[idx].label || tracks[idx].language || 'On'}`);
      } else {
        showPlayerOsd('CC Off');
      }
      resetIdleTimer();
    };
  });
}

function applySubtitles(video, subtitles, { resetSelection = false } = {}) {
  if (!video) return;
  Array.from(video.querySelectorAll('track')).forEach((t) => t.remove());
  if (resetSelection) activeSubtitleIdx = -1;

  if (Array.isArray(subtitles) && subtitles.length) {
    subtitles.forEach((sub) => {
      if (!sub?.url) return;
      const track = document.createElement('track');
      track.kind = 'subtitles';
      track.src = sub.url;
      track.srclang = sub.lang || 'en';
      track.label = sub.label || 'English';
      video.appendChild(track);
    });
  }

  setActiveSubtitleTrack(video, activeSubtitleIdx);
}

function toggleQuickCC(video) {
  if (!video) return;
  if (!video.textTracks.length) {
    showPlayerOsd('No Subtitles Available');
    return;
  }
  const nextIdx = activeSubtitleIdx >= 0 ? -1 : 0;
  setActiveSubtitleTrack(video, nextIdx);
  if (nextIdx >= 0) {
    showPlayerOsd(`Subtitles: ${video.textTracks[0]?.label || 'On'}`);
  } else {
    showPlayerOsd('CC Off');
  }
}

function setupCCButton(video) {
  const ccBtn = $('floating-cc-btn');
  if (!ccBtn) return;

  let wrap = ccBtn.closest('.cc-picker-wrap');
  if (!wrap && ccBtn.parentNode) {
    wrap = document.createElement('div');
    wrap.className = 'cc-picker-wrap';
    ccBtn.parentNode.insertBefore(wrap, ccBtn);
    wrap.appendChild(ccBtn);
  }

  let dropdown = $('floating-cc-dropdown');
  if (!dropdown && wrap) {
    dropdown = document.createElement('div');
    dropdown.id = 'floating-cc-dropdown';
    dropdown.className = 'server-dropdown-menu cc-dropdown-menu';
    dropdown.hidden = true;
    wrap.appendChild(dropdown);
  }

  renderCCDropdown(video);

  ccBtn.onclick = (e) => {
    e.stopPropagation();
    const srvDrop = $('floating-server-dropdown');
    if (srvDrop) srvDrop.hidden = true;
    if (dropdown) {
      renderCCDropdown(video);
      dropdown.hidden = !dropdown.hidden;
    }
    resetIdleTimer();
  };
}

// ─── Quality Selector, Auto-Capping & Real Live Resolution Badge ───────────
function updateLiveResolutionBadge(explicitHeight = 0) {
  if (isEmbedActive || isTrailerActive) return;
  const badge = $('floating-stream-badge');
  const video = $('floating-video');
  const select = $('floating-quality-select');

  const isLow = isLowDataMode();

  if (!hlsInstance && activeMp4Qualities.length > 0) {
    const activeQ = activeMp4Qualities[activeMp4QualityIdx] || activeMp4Qualities[0];
    const h = Number(explicitHeight) || activeQ?.height || (video?.videoHeight || 0);
    const resStr = h > 0 ? `${h}p` : (activeQ?.label || 'MP4');
    if (badge) {
      badge.textContent = isLow ? `Low Data • ${resStr}` : `MP4 • ${resStr}`;
    }
    if (select) {
      if (activeMp4Qualities.length > 1) {
        if (activeMp4QualityIdx >= 0) select.value = String(activeMp4QualityIdx);
        select.disabled = isLow;
      } else {
        select.disabled = true;
      }
      select.title = isLow ? 'Low Data Mode: Auto ABR Locked' : 'Stream Quality Bitrate';
      select._glassSync?.();
    }
    return;
  }

  let liveHeight = Number(explicitHeight) || 0;

  if (!liveHeight && hlsInstance && Array.isArray(hlsInstance.levels)) {
    const idx = hlsInstance.currentLevel >= 0 ? hlsInstance.currentLevel : hlsInstance.loadLevel;
    if (idx >= 0 && hlsInstance.levels[idx]?.height) {
      liveHeight = hlsInstance.levels[idx].height;
    }
  }

  if (!liveHeight && video && video.videoHeight > 0) {
    liveHeight = video.videoHeight;
  }

  const resStr = liveHeight > 0 ? `${liveHeight}p` : '';
  const selectVal = select ? parseInt(select.value, 10) : -1;
  const isAutoMode = isLow || Number.isNaN(selectVal) || selectVal === -1 || (hlsInstance ? hlsInstance.autoLevelEnabled : true);

  if (badge) {
    if (isLow) {
      badge.textContent = resStr ? `Low Data • Auto (${resStr})` : 'Low Data • Auto';
    } else if (isAutoMode) {
      badge.textContent = resStr ? `Auto • ${resStr}` : 'Auto (HLS)';
    } else {
      badge.textContent = resStr || 'HLS';
    }
  }

  if (select) {
    const autoOpt = select.querySelector('option[value="-1"]');
    if (autoOpt) {
      autoOpt.textContent = isLow
        ? (resStr ? `Low Data • Auto (${resStr})` : 'Low Data • Auto')
        : (resStr ? `Auto (${resStr})` : 'Auto (HLS)');
    }
    if (isLow && select.value !== '-1') {
      select.value = '-1';
    }
    select.disabled = isLow;
    select.title = isLow ? 'Low Data Mode: Auto ABR Locked' : 'Stream Quality Bitrate';
    select._glassSync?.();
  }
}

function populateQualitySelector(levels) {
  const select = $('floating-quality-select');
  if (!select) return;
  select.innerHTML = '<option value="-1">Auto (HLS)</option>';
  if (levels && levels.length) {
    // Deduplicate variants sharing the same resolution height (keep highest bitrate per height)
    const uniqueByRes = new Map();
    levels.forEach((level, idx) => {
      const h = Number(level.height) || 0;
      const kbps = Math.round((Number(level.bitrate) || 0) / 1000);
      const key = h > 0 ? `h:${h}` : `b:${kbps}`;
      const existing = uniqueByRes.get(key);
      if (!existing || (Number(level.bitrate) || 0) > existing.bitrate) {
        uniqueByRes.set(key, {
          idx,
          height: h,
          bitrate: Number(level.bitrate) || 0,
          label: h > 0 ? `${h}p` : `${kbps}k`,
        });
      }
    });

    const sortedEntries = Array.from(uniqueByRes.values()).sort((a, b) => {
      if (a.height !== b.height) return a.height - b.height;
      return a.bitrate - b.bitrate;
    });

    sortedEntries.forEach((entry) => {
      const opt = document.createElement('option');
      opt.value = entry.idx;
      opt.textContent = entry.label;
      select.appendChild(opt);
    });
  }
  select.disabled = isLowDataMode();
  select._glassSync?.();
}

function findLowDataMp4QualityIndex(qualities) {
  if (!Array.isArray(qualities) || !qualities.length) return 0;
  // Qualities sorted highest -> lowest: prefer highest quality <= 480p, else lowest available
  const cappedIdx = qualities.findIndex((q) => (Number(q?.height) || 0) > 0 && Number(q.height) <= 480);
  return cappedIdx >= 0 ? cappedIdx : qualities.length - 1;
}

function applyStreamResumeOnMetadata(
  video,
  savedTime = 0,
  autoPlay = true,
  { isCurrent = () => true, labelHint = '', serverLabel = '', onReady = null } = {}
) {
  if (!video || !isCurrent()) return;
  const cleanTime = Number(savedTime) || 0;
  let didResume = false;
  const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : Infinity;

  video.playbackRate = basePlaybackRate || 1;
  if (cleanTime > 1 && cleanTime < dur - 2) {
    try {
      video.currentTime = cleanTime;
      didResume = true;
    } catch {}
  }

  if (typeof onReady === 'function') onReady();
  if (autoPlay) {
    video.play().catch(() => syncPlayIcons(true));
  } else {
    syncPlayIcons(true);
  }

  if (serverLabel) {
    showPlayerOsd(
      didResume
        ? `Switched to ${serverLabel} • Resumed at ${formatTime(cleanTime)}`
        : `Switched to ${serverLabel}`,
      didResume ? 1800 : 950
    );
  } else if (labelHint) {
    showPlayerOsd(`Quality: ${labelHint}`);
  }
}

function loadMp4SourceAtTime(url, resumeTime = 0, autoPlay = true, { labelHint = '', serverLabel = '' } = {}) {
  const video = $('floating-video');
  const overlay = $('floating-overlay');
  if (!video || !url) return;
  const seq = ++mp4SwitchSeq;

  if (overlay) overlay.hidden = false;
  video.src = url;
  video.addEventListener('error', () => {
    if (seq === mp4SwitchSeq && overlay) overlay.hidden = true;
  }, { once: true });
  video.addEventListener('loadedmetadata', () => {
    applyStreamResumeOnMetadata(video, resumeTime, autoPlay, {
      isCurrent: () => seq === mp4SwitchSeq,
      labelHint,
      serverLabel,
      onReady: () => {
        if (overlay) overlay.hidden = true;
        updateLiveResolutionBadge(video.videoHeight || 0);
      },
    });
  }, { once: true });
}

function switchMp4QualityIndex(targetIdx, { silent = false } = {}) {
  const video = $('floating-video');
  const picked = activeMp4Qualities[targetIdx];
  if (!video || !picked || targetIdx === activeMp4QualityIdx) return;

  activeMp4QualityIdx = targetIdx;
  const resumeAt = Number.isFinite(video.currentTime) ? video.currentTime : 0;
  const shouldPlay = !video.paused;
  updateLiveResolutionBadge(picked.height || 0);
  loadMp4SourceAtTime(picked.url, resumeAt, shouldPlay, { labelHint: silent ? '' : picked.label });
}

function applyQualityCapping() {
  if (isEmbedActive || isTrailerActive) return;
  if (!hlsInstance) {
    if (activeMp4Qualities.length > 1 && isLowDataMode()) {
      const targetIdx = findLowDataMp4QualityIndex(activeMp4Qualities);
      if (targetIdx !== activeMp4QualityIdx) {
        switchMp4QualityIndex(targetIdx, { silent: true });
      }
    }
    updateLiveResolutionBadge();
    return;
  }
  const globalLow = isLowDataMode();

  if (globalLow) {
    // Keep Low Data Mode strictly locked to Auto (ABR) mode with sensible max-level cap <= 480p (if multi-level)
    const levels = Array.isArray(hlsInstance.levels) ? hlsInstance.levels : [];
    if (levels.length > 1) {
      let capIdx = 0;
      for (let i = 0; i < levels.length; i++) {
        if (levels[i].height && levels[i].height <= 480) {
          capIdx = i;
        }
      }
      hlsInstance.autoLevelCapping = capIdx;
    } else {
      hlsInstance.autoLevelCapping = -1;
    }
    hlsInstance.currentLevel = -1;
    const select = $('floating-quality-select');
    if (select) {
      if (select.value !== '-1') select.value = '-1';
      select.disabled = true;
    }
  } else if (playerMode === 'minimized' && !isMobileViewport()) {
    const levels = Array.isArray(hlsInstance.levels) ? hlsInstance.levels : [];
    if (levels.length > 1) {
      let capIdx = 0;
      for (let i = 0; i < levels.length; i++) {
        if (levels[i].height && levels[i].height <= 480) capIdx = i;
      }
      hlsInstance.autoLevelCapping = capIdx;
    } else {
      hlsInstance.autoLevelCapping = -1;
    }
    const select = $('floating-quality-select');
    if (select) select.disabled = false;
  } else {
    hlsInstance.autoLevelCapping = -1;
    const select = $('floating-quality-select');
    if (select) select.disabled = false;
  }

  updateLiveResolutionBadge();
}

// ─── Stream Type Resolution & Clean Switching (HLS / MP4 / YouTube / Embed) ─
function normalizeProxyStreamUrl(rawUrl = '') {
  const cleanUrl = String(rawUrl || '').trim();
  if (!cleanUrl) return '';
  // Transparently rewrite localhost:8787/m3u8-proxy or bare /m3u8-proxy links to built-in Express /api/v1/m3u8-proxy
  if (/^https?:\/\/(?:localhost|127\.0\.0\.1):8787\/m3u8-proxy\b/i.test(cleanUrl)) {
    try {
      const u = new URL(cleanUrl);
      return `${API_BASE}/api/v1/m3u8-proxy${u.search}`;
    } catch {}
  }
  if (/^\/(?:api\/v1\/)?m3u8-proxy\b/i.test(cleanUrl)) {
    const qIdx = cleanUrl.indexOf('?');
    const search = qIdx >= 0 ? cleanUrl.slice(qIdx) : '';
    return `${API_BASE}/api/v1/m3u8-proxy${search}`;
  }
  return cleanUrl;
}

function isDirectMediaUrl(url = '') {
  const s = String(url || '').trim();
  return /\/(?:api\/v1\/)?m3u8-proxy\b/i.test(s) || /\.(m3u8|mp4|webm|ogg|mov)(\?|#|$)/i.test(s);
}

function isPeerTubeUrl(url = '') {
  const s = String(url || '').trim();
  if (!s || !/^https?:\/\//i.test(s) || isDirectMediaUrl(s)) return false;
  if (/(youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com|dailymotion\.com|streamtape|dood|mixdrop|ok\.ru|drive\.google\.com)/i.test(s)) {
    return false;
  }
  try {
    const parsed = new URL(s);
    return /^\/(?:w|videos\/watch|videos\/embed)\/[a-zA-Z0-9_-]{4,64}(?:\/|$)/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

async function resolvePeerTubeStream(peerTubeUrl) {
  const key = String(peerTubeUrl || '').trim();
  if (PEERTUBE_RESOLVE_CACHE.has(key)) {
    return PEERTUBE_RESOLVE_CACHE.get(key);
  }
  const res = await fetch(`${API_BASE}/api/v1/peertube/resolve?url=${encodeURIComponent(key)}`, {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload?.streamUrl) {
    throw new Error(payload?.error || `PeerTube resolve failed (${res.status})`);
  }
  PEERTUBE_RESOLVE_CACHE.set(key, payload);
  return payload;
}

function resolveStreamPlayback(url = '', explicitType = '') {
  const cleanUrl = normalizeProxyStreamUrl(url);
  if (/\/(?:api\/v1\/)?m3u8-proxy\b/i.test(cleanUrl)) {
    return { mode: 'video', kind: 'hls', badge: 'Auto (HLS)', src: cleanUrl };
  }

  const ytEmbed = getYouTubeEmbedUrl(cleanUrl);
  if (ytEmbed) {
    return { mode: 'embed', kind: 'youtube', badge: 'YouTube', src: ytEmbed };
  }

  const normalizedType = String(explicitType || '').trim().toLowerCase();
  const looksLikeEmbed = normalizedType === 'embed' ||
    (!isDirectMediaUrl(cleanUrl) && /(\/embed\/|player\.|dailymotion\.com|vimeo\.com|ok\.ru|drive\.google\.com|streamtape|dood|mixdrop)/i.test(cleanUrl));
  if (looksLikeEmbed && cleanUrl) {
    return { mode: 'embed', kind: 'iframe', badge: 'Embed', src: cleanUrl };
  }

  if (/\.mp4(\?|#|$)/i.test(cleanUrl)) {
    return { mode: 'video', kind: 'mp4', badge: 'MP4', src: cleanUrl };
  }
  return { mode: 'video', kind: 'hls', badge: 'Auto (HLS)', src: cleanUrl };
}

function stopVideoElement(saveProgressFlag = false) {
  const video = $('floating-video');
  // Snapshot valid movie/time/duration BEFORE destroying HLS/MediaSource or clearing video.src
  const activeId = currentMovie ? (currentMovie.id || currentMovie._id || '') : '';
  const hasSrc = Boolean(video && (video.currentSrc || video.getAttribute('src') || video.src));
  const snapTime = (video && hasSrc && Number.isFinite(video.currentTime)) ? video.currentTime : 0;
  const snapDur = (video && hasSrc && Number.isFinite(video.duration) && video.duration >= 1)
    ? video.duration
    : (lastTrackedMediaMeta.movieId === String(activeId) ? lastTrackedMediaMeta.duration : 0);

  if (saveProgressFlag && activeId && snapTime > 2 && snapDur >= 1) {
    saveWatchProgress(activeId, snapTime, snapDur);
  }

  activeMp4Qualities = [];
  activeMp4QualityIdx = -1;
  mp4SwitchSeq++;
  if (hlsInstance) {
    try { hlsInstance.destroy(); } catch {}
    hlsInstance = null;
  }
  if (video) {
    try {
      if (!video.paused) video.pause();
      video.playbackRate = 1;
      video.removeAttribute('src');
      video.load();
    } catch {}
  }
}

function stopEmbedIframe() {
  const iframe = $('floating-trailer-iframe');
  if (iframe) {
    try {
      iframe.src = '';
      iframe.hidden = true;
    } catch {}
  }
}

function syncEmbedShellControls(embedActive) {
  const root = $('cinehub-floating-player');
  const headerActions = document.querySelector('.floating-player__header-actions');
  const controlsRight = document.querySelector('#floating-controls .player-controls__group-right');
  const modeBtn = $('floating-mode-btn');
  const watchlistBtn = $('floating-watchlist-btn');
  const fsBtn = $('floating-fs-btn');
  const lockBtn = $('floating-lock-btn');

  if (root) {
    root.classList.toggle('is-embed-source', Boolean(embedActive));
  }

  if (embedActive) {
    if (headerActions && modeBtn) {
      if (watchlistBtn && watchlistBtn.parentNode !== headerActions) {
        headerActions.insertBefore(watchlistBtn, modeBtn);
      }
      if (fsBtn && fsBtn.parentNode !== headerActions) {
        headerActions.insertBefore(fsBtn, modeBtn);
      }
    }
  } else if (controlsRight) {
    if (watchlistBtn && lockBtn && watchlistBtn.parentNode !== controlsRight) {
      controlsRight.insertBefore(watchlistBtn, lockBtn);
    }
    if (fsBtn && fsBtn.parentNode !== controlsRight) {
      controlsRight.appendChild(fsBtn);
    }
  }
}

function startDirectMp4(videoUrl, resumeTime = 0, { autoPlay = true, qualities = [], serverLabel = '' } = {}) {
  const video = $('floating-video');
  const overlay = $('floating-overlay');
  const badge = $('floating-stream-badge');
  const select = $('floating-quality-select');
  if (!video || !videoUrl) return;

  activeMp4Qualities = Array.isArray(qualities) ? qualities.filter((q) => q && q.url) : [];

  if (activeMp4Qualities.length > 1) {
    activeMp4QualityIdx = isLowDataMode()
      ? findLowDataMp4QualityIndex(activeMp4Qualities)
      : Math.max(0, activeMp4Qualities.findIndex((q) => q.url === videoUrl));

    const chosen = activeMp4Qualities[activeMp4QualityIdx] || activeMp4Qualities[0];
    if (select) {
      select.innerHTML = activeMp4Qualities
        .map((q, i) => `<option value="${i}"${i === activeMp4QualityIdx ? ' selected' : ''}>${q.label}</option>`)
        .join('');
      select.disabled = isLowDataMode();
      select.onchange = () => {
        if (isLowDataMode()) {
          const lowIdx = findLowDataMp4QualityIndex(activeMp4Qualities);
          select.value = String(lowIdx);
          select._glassSync?.();
          showPlayerOsd('Low Data Mode: Quality Locked');
          return;
        }
        const idx = parseInt(select.value, 10);
        if (!Number.isNaN(idx)) switchMp4QualityIndex(idx);
      };
      select._glassSync?.();
    }
    if (badge) badge.textContent = chosen.label ? `MP4 • ${chosen.label}` : 'MP4';
    loadMp4SourceAtTime(chosen.url, resumeTime, autoPlay, { serverLabel });
    return;
  }

  activeMp4Qualities = [];
  activeMp4QualityIdx = -1;
  if (overlay) overlay.hidden = true;
  if (select) {
    select.innerHTML = '<option value="-1">Direct MP4</option>';
    select.disabled = true;
    select.onchange = null;
    select._glassSync?.();
  }
  if (badge) badge.textContent = 'MP4';
  loadMp4SourceAtTime(videoUrl, resumeTime, autoPlay, { serverLabel });
}

async function activateStreamSource(url, serverType = '', resumeTime = 0, { autoPlay = true, serverLabel = '' } = {}) {
  const root = $('cinehub-floating-player');
  const video = $('floating-video');
  const iframe = $('floating-trailer-iframe');
  const badge = $('floating-stream-badge');
  const controls = $('floating-controls');
  const overlay = $('floating-overlay');
  const seq = ++streamActivationSeq;
  const baseSubtitles = activeEpisodeContext?.subtitles?.length
    ? activeEpisodeContext.subtitles
    : (Array.isArray(currentMovie?.subtitles) ? currentMovie.subtitles : []);

  if (isPeerTubeUrl(url)) {
    stopEmbedIframe();
    isEmbedActive = false;
    syncEmbedShellControls(false);
    if (video) {
      video.hidden = false;
      video.playbackRate = basePlaybackRate;
    }
    if (controls) {
      controls.hidden = false;
      controls.style.display = 'flex';
    }
    if (overlay) overlay.hidden = false;
    if (badge) badge.textContent = 'Resolving…';

    try {
      const pt = await resolvePeerTubeStream(url);
      if (seq !== streamActivationSeq || !isPlayerActive) return;

      if (video) {
        const mergedSubs = mergeSubtitleTracks(baseSubtitles, pt.captions || []);
        applySubtitles(video, mergedSubs);
      }

      if (pt.streamType === 'mp4') {
        if (hlsInstance) {
          try { hlsInstance.destroy(); } catch {}
          hlsInstance = null;
        }
        startDirectMp4(pt.streamUrl, resumeTime, { autoPlay, qualities: pt.qualities || [], serverLabel });
      } else {
        startHls(pt.streamUrl, resumeTime, { autoPlay, fallbackQualities: pt.qualities || [], serverLabel });
      }
    } catch (err) {
      if (seq !== streamActivationSeq) return;
      if (overlay) overlay.hidden = true;
      if (badge) badge.textContent = 'Error';
      showPlayerOsd(err?.message || 'PeerTube stream unavailable');
    }
    return;
  }

  if (video) {
    applySubtitles(video, baseSubtitles);
  }

  const resolved = resolveStreamPlayback(url, serverType);

  if (resolved.mode === 'embed') {
    stopVideoElement(false);
    isEmbedActive = true;
    if (root) {
      root.classList.remove('is-trailer', 'is-idle-hidden', 'is-screen-locked');
    }
    if (video) video.hidden = true;
    if (overlay) overlay.hidden = true;
    if (controls) { controls.hidden = true; controls.style.display = 'none'; }
    syncEmbedShellControls(true);
    if (badge) badge.textContent = resolved.badge;

    if (iframe) {
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
      iframe.setAttribute('allowfullscreen', 'true');
      iframe.src = resolved.src;
      iframe.hidden = false;
    }
    if (serverLabel) {
      showPlayerOsd(`Switched to ${serverLabel}`, 950);
    }
    return;
  }

  // Video mode (HLS or MP4): tear down any previous iframe first cleanly
  stopEmbedIframe();
  isEmbedActive = false;
  syncEmbedShellControls(false);
  if (video) {
    video.hidden = false;
    video.playbackRate = basePlaybackRate;
  }
  if (controls) {
    controls.hidden = false;
    controls.style.display = 'flex';
  }

  if (resolved.kind === 'mp4') {
    if (hlsInstance) {
      try { hlsInstance.destroy(); } catch {}
      hlsInstance = null;
    }
    startDirectMp4(resolved.src, resumeTime, { autoPlay, serverLabel });
  } else {
    startHls(resolved.src, resumeTime, { autoPlay, serverLabel });
  }
}

// ─── HLS.js Adaptive Bitrate Engine ──────────────────────────────────────────
function startHls(videoUrl, resumeTime = 0, { autoPlay = true, fallbackQualities = [], serverLabel = '' } = {}) {
  const video = $('floating-video');
  const overlay = $('floating-overlay');
  if (!video || !videoUrl) return;
  const hlsSeq = streamActivationSeq;

  activeMp4Qualities = [];
  activeMp4QualityIdx = -1;
  mp4SwitchSeq++;
  if (overlay) overlay.hidden = false;

  if (hlsInstance) {
    try { hlsInstance.destroy(); } catch {}
    hlsInstance = null;
  }

  let fallbackTriggered = false;
  const triggerMp4Fallback = () => {
    if (fallbackTriggered || !Array.isArray(fallbackQualities) || !fallbackQualities.length) return false;
    fallbackTriggered = true;
    const currentResume = Number.isFinite(video.currentTime) && video.currentTime > 0 ? video.currentTime : resumeTime;
    try { hlsInstance?.destroy(); } catch {}
    hlsInstance = null;
    startDirectMp4(fallbackQualities[0].url, currentResume, { autoPlay, qualities: fallbackQualities, serverLabel });
    return true;
  };

  const isLow = isLowDataMode();

  if (typeof Hls !== 'undefined' && Hls.isSupported()) {
    hlsInstance = new Hls({
      startLevel: isLow || playerMode === 'minimized' ? 0 : -1,
      startPosition: resumeTime > 1 ? resumeTime : -1,
      capLevelToPlayerSize: true,
      autoStartLoad: true,
      maxBufferLength: isLow ? 12 : 30,
    });

    hlsInstance.loadSource(videoUrl);
    hlsInstance.attachMedia(video);

    hlsInstance.on(Hls.Events.MANIFEST_PARSED, (event, data) => {
      if (hlsSeq !== streamActivationSeq) return;
      populateQualitySelector(data.levels || []);
      applyQualityCapping();
      if (overlay) overlay.hidden = true;
      updateLiveResolutionBadge();

      const applyOnMetadata = () => {
        applyStreamResumeOnMetadata(video, resumeTime, autoPlay, {
          isCurrent: () => hlsSeq === streamActivationSeq,
          serverLabel,
          onReady: () => updateLiveResolutionBadge(video.videoHeight || 0),
        });
      };

      if (video.readyState >= 1 && Number.isFinite(video.duration) && video.duration > 0) {
        applyOnMetadata();
      } else {
        video.addEventListener('loadedmetadata', applyOnMetadata, { once: true });
      }
    });

    hlsInstance.on(Hls.Events.LEVEL_SWITCHED, (event, data) => {
      const level = hlsInstance.levels?.[data.level];
      updateLiveResolutionBadge(level?.height || 0);
    });

    let netRetries = 0;
    let mediaRetries = 0;
    hlsInstance.on(Hls.Events.ERROR, (event, data) => {
      if (data.fatal) {
        switch (data.type) {
          case Hls.ErrorTypes.NETWORK_ERROR:
            if (netRetries < 1 && !(data.response && data.response.code >= 400)) {
              netRetries++;
              setTimeout(() => hlsInstance?.startLoad(), 500 * netRetries);
            } else if (!triggerMp4Fallback()) {
              if (overlay) overlay.hidden = true;
              showPlayerOsd('Stream unreachable or token expired');
              try { hlsInstance.destroy(); } catch {}
              hlsInstance = null;
            }
            break;
          case Hls.ErrorTypes.MEDIA_ERROR:
            if (mediaRetries < 1) {
              mediaRetries++;
              hlsInstance.recoverMediaError();
            } else if (!triggerMp4Fallback()) {
              if (overlay) overlay.hidden = true;
              showPlayerOsd('Playback error — try switching server');
            }
            break;
          default:
            if (!triggerMp4Fallback()) {
              try { hlsInstance.destroy(); } catch {}
              hlsInstance = null;
              if (video.canPlayType('application/vnd.apple.mpegurl')) {
                video.src = videoUrl;
                video.addEventListener('loadedmetadata', () => {
                  applyStreamResumeOnMetadata(video, resumeTime, autoPlay, {
                    isCurrent: () => hlsSeq === streamActivationSeq,
                    serverLabel,
                    onReady: () => updateLiveResolutionBadge(video.videoHeight || 0),
                  });
                }, { once: true });
              }
              if (overlay) overlay.hidden = true;
            }
            break;
        }
      }
    });

    const select = $('floating-quality-select');
    if (select) {
      select.onchange = () => {
        if (isLowDataMode()) {
          select.value = '-1';
          if (hlsInstance) hlsInstance.currentLevel = -1;
          select._glassSync?.();
          showPlayerOsd('Low Data Mode: Auto ABR Locked');
          updateLiveResolutionBadge();
          return;
        }
        const val = parseInt(select.value, 10);
        if (hlsInstance) {
          hlsInstance.currentLevel = val;
          const label = val === -1 ? 'Auto (HLS)' : `${hlsInstance.levels[val]?.height || ''}p`;
          showPlayerOsd(`Quality: ${label}`);
          updateLiveResolutionBadge(val >= 0 ? (hlsInstance.levels[val]?.height || 0) : 0);
        }
      };
    }
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    // Native Apple HLS (Safari iOS/macOS)
    video.src = videoUrl;
    video.addEventListener('loadedmetadata', () => {
      applyStreamResumeOnMetadata(video, resumeTime, autoPlay, {
        isCurrent: () => hlsSeq === streamActivationSeq,
        serverLabel,
        onReady: () => {
          if (overlay) overlay.hidden = true;
          updateLiveResolutionBadge(video.videoHeight);
        },
      });
    }, { once: true });
  } else {
    // Direct video fallback
    video.src = videoUrl;
    video.addEventListener('loadedmetadata', () => {
      applyStreamResumeOnMetadata(video, resumeTime, autoPlay, {
        isCurrent: () => hlsSeq === streamActivationSeq,
        serverLabel,
        onReady: () => {
          if (overlay) overlay.hidden = true;
          updateLiveResolutionBadge(video.videoHeight);
        },
      });
    }, { once: true });
  }
}

// ─── Multi-Server Switcher inside Floating Player ───────────────────────────
function buildFloatingServerPicker(movie) {
  const wrap = $('floating-server-picker');
  const nameEl = $('floating-server-name');
  const dropdown = $('floating-server-dropdown');
  if (!wrap || !dropdown) return;

  const epServers = activeEpisodeContext?.servers;
  const movieServers = Array.isArray(movie.servers) ? movie.servers : [];
  const servers = Array.isArray(epServers) && epServers.length
    ? epServers
    : (movieServers.length ? movieServers : [{ name: 'Server 1 (Primary)', url: movie.hlsUrl, type: '' }]);

  if (servers.length <= 1) {
    wrap.hidden = true;
    currentServerUrl = servers[0]?.url || movie.hlsUrl;
    return;
  }

  wrap.hidden = false;
  if (!currentServerUrl) currentServerUrl = servers[0].url;
  const activeIdx = Math.max(0, servers.findIndex((s) => s.url === currentServerUrl));
  if (nameEl) nameEl.textContent = servers[activeIdx].name;

  dropdown.innerHTML = servers.map((s, idx) => `
    <button type="button" class="server-opt-btn ${idx === activeIdx ? 'is-active' : ''}" data-url="${s.url}" data-type="${s.type || ''}">
      ${s.name}
    </button>
  `).join('');

  dropdown.querySelectorAll('.server-opt-btn').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const serverLabel = btn.textContent.trim();
      dropdown.querySelectorAll('.server-opt-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      if (nameEl) nameEl.textContent = serverLabel;
      dropdown.hidden = true;

      currentServerUrl = btn.dataset.url;
      const serverType = btn.dataset.type || '';
      const video = $('floating-video');
      const canCaptureVideo = Boolean(video && !isEmbedActive && !isTrailerActive);
      const mid = currentMovie ? String(currentMovie.id || currentMovie._id || '') : '';
      const rawTime = canCaptureVideo && Number.isFinite(video.currentTime) ? video.currentTime : 0;
      const savedTime = rawTime > 0
        ? rawTime
        : (canCaptureVideo && lastTrackedMediaMeta.movieId === mid ? Number(lastTrackedMediaMeta.currentTime || 0) : 0);
      const wasPlaying = canCaptureVideo && video ? !video.paused : true;

      activateStreamSource(currentServerUrl, serverType, savedTime, { autoPlay: wasPlaying, serverLabel });
      persistPlayerState();
    };
  });

  const pickerBtn = $('floating-server-btn');
  if (pickerBtn) {
    pickerBtn.onclick = (e) => {
      e.stopPropagation();
      dropdown.hidden = !dropdown.hidden;
    };
  }
}

function applySavedPosition(root, savedPos, fallbackWidth, fallbackHeight) {
  if (!root || document.fullscreenElement) return;
  if (savedPos && Number.isFinite(savedPos.left) && Number.isFinite(savedPos.top)) {
    const w = root.offsetWidth || fallbackWidth;
    const h = root.offsetHeight || fallbackHeight;
    const maxX = Math.max(8, window.innerWidth - w - 8);
    const maxY = Math.max(8, window.innerHeight - h - 8);
    const posX = Math.min(maxX, Math.max(8, savedPos.left));
    const posY = Math.min(maxY, Math.max(8, savedPos.top));
    root.style.left = `${posX}px`;
    root.style.top = `${posY}px`;
    root.style.bottom = 'auto';
    root.style.right = 'auto';
    root.style.transform = 'none';
  } else {
    root.style.left = '';
    root.style.top = '';
    root.style.bottom = '';
    root.style.right = '';
    root.style.transform = '';
  }
}

function syncModeIcons() {
  const iconExpand = $('icon-expand');
  const iconMinimize = $('icon-minimize');
  const isMini = playerMode === 'minimized' && !document.fullscreenElement;
  if (iconExpand) iconExpand.hidden = !isMini;
  if (iconMinimize) iconMinimize.hidden = isMini;
}

export function syncPlayIcons(pausedOverride) {
  const root = $('cinehub-floating-player');
  const video = $('floating-video');
  const isPaused = typeof pausedOverride === 'boolean'
    ? pausedOverride
    : Boolean(!video || video.paused || video.ended);
  if (root) {
    root.classList.toggle('is-paused', isPaused);
    root.classList.toggle('is-playing', !isPaused);
  }

  const p = $('floating-icon-play');
  const pa = $('floating-icon-pause');
  const cp = $('center-icon-play');
  const cpa = $('center-icon-pause');

  const setVis = (el, visible) => {
    if (!el) return;
    el.hidden = !visible;
    if (visible) el.removeAttribute('hidden');
    else el.setAttribute('hidden', '');
    el.style.display = visible ? 'block' : 'none';
  };

  setVis(p, isPaused);
  setVis(pa, !isPaused);
  setVis(cp, isPaused);
  setVis(cpa, !isPaused);

  const label = isPaused ? 'Play video' : 'Pause video';
  $('floating-play-btn')?.setAttribute('aria-label', label);
  $('floating-center-play-btn')?.setAttribute('aria-label', label);
}

function syncSeekBarVisual(video) {
  const seekBar = $('floating-seek');
  const timeCur = $('floating-time-cur');
  const timeDur = $('floating-time-dur');
  if (!video || !seekBar) return;
  const dur = video.duration;
  const pct = dur ? Math.max(0, Math.min(100, (video.currentTime / dur) * 100)) : 0;
  seekBar.value = pct;
  seekBar.style.setProperty('--seek-pct', `${pct}%`);
  if (timeCur) timeCur.textContent = formatTime(video.currentTime);
  if (timeDur && dur) timeDur.textContent = formatTime(dur);
}

function applySoftwareBrightness(level) {
  const overlay = $('floating-brightness-overlay');
  if (!overlay) return;
  if (level === 'auto' || level == null) {
    brightnessMode = 'auto';
    overlay.style.opacity = '0';
    overlay.hidden = true;
    return;
  }
  const clamped = Math.max(0, Math.min(100, Math.round(level)));
  brightnessMode = clamped;
  overlay.hidden = false;
  overlay.style.opacity = String((((100 - clamped) / 100) * 0.85).toFixed(3));
}

function clearIdleTimer(hideInstead = false) {
  clearTimeout(idleHideTimer);
  idleHideTimer = null;
  if (!hideInstead) {
    $('cinehub-floating-player')?.classList.remove('is-idle-hidden');
  }
}

function isAnyPlayerMenuOpen() {
  const srvDrop = $('floating-server-dropdown');
  const ccDrop = $('floating-cc-dropdown');
  const root = $('cinehub-floating-player');
  return Boolean(
    hasOpenPlayerMenu ||
    (srvDrop && !srvDrop.hidden) ||
    (ccDrop && !ccDrop.hidden) ||
    root?.classList.contains('is-menu-open') ||
    root?.querySelector('.glass-select.is-open')
  );
}

function resetIdleTimer() {
  const root = $('cinehub-floating-player');
  const video = $('floating-video');
  if (!root) return;
  root.classList.remove('is-idle-hidden');
  clearTimeout(idleHideTimer);
  idleHideTimer = null;

  if (isPointerOverBars || isAnyPlayerMenuOpen()) {
    return;
  }

  if (isPlayerActive && document.fullscreenElement && !isTrailerActive && video && !video.paused && !isScreenLocked) {
    idleHideTimer = setTimeout(() => {
      if (
        document.fullscreenElement &&
        video &&
        !video.paused &&
        !isScreenLocked &&
        !isPointerOverBars &&
        !isAnyPlayerMenuOpen()
      ) {
        root.classList.add('is-idle-hidden');
      }
    }, 2500);
  }
}

function flashUnlockBtn() {
  const unlockBtn = $('floating-unlock-btn');
  if (!unlockBtn) return;
  unlockBtn.hidden = false;
  clearTimeout(unlockAutoHideTimer);
  unlockAutoHideTimer = setTimeout(() => {
    if (isScreenLocked) unlockBtn.hidden = true;
  }, 3000);
}

function setScreenLocked(locked) {
  const root = $('cinehub-floating-player');
  const unlockBtn = $('floating-unlock-btn');
  isScreenLocked = Boolean(locked);
  if (root) {
    root.classList.toggle('is-screen-locked', isScreenLocked);
    if (isScreenLocked) {
      root.classList.remove('is-idle-hidden');
    }
  }
  clearTimeout(unlockAutoHideTimer);
  if (unlockBtn) unlockBtn.hidden = !isScreenLocked;
  if (isScreenLocked) {
    flashUnlockBtn();
    showPlayerOsd('Screen Locked');
  } else {
    showPlayerOsd('Screen Unlocked');
    resetIdleTimer();
  }
}

function lockMobileLandscape() {
  const isMobile = window.matchMedia('(max-width: 900px)').matches
    || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
  if (!isMobile) return;
  try {
    if (window.screen?.orientation && typeof window.screen.orientation.lock === 'function') {
      window.screen.orientation.lock('landscape').catch(() => {});
    }
  } catch {}
}

function unlockOrientationSafely() {
  try {
    if (window.screen?.orientation && typeof window.screen.orientation.unlock === 'function') {
      window.screen.orientation.unlock();
    }
  } catch {}
}

function enterFullscreen(root) {
  if (!root) return Promise.resolve();
  const req = root.requestFullscreen?.() || root.webkitRequestFullscreen?.();
  if (req && typeof req.then === 'function') {
    return req.then(() => {
      showPlayerOsd('Fullscreen');
    }).catch(() => {});
  }
  return Promise.resolve();
}

function exitFullscreenSafely() {
  if (!document.fullscreenElement && !document.webkitFullscreenElement) return Promise.resolve();
  const res = document.exitFullscreen?.() || document.webkitExitFullscreen?.();
  if (res && typeof res.then === 'function') {
    return res.then(() => {}).catch(() => {});
  }
  return Promise.resolve();
}

// ─── Player Modes (Mini-Mode on Desktop Only, Expanded Large, Fullscreen) ───
export function setPlayerMode(mode, { silent = false } = {}) {
  const root = $('cinehub-floating-player');
  if (!root) return;

  // Disable Mini-Player on mobile viewports (<= 768px)
  const effectiveMode = (mode === 'minimized' && isMobileViewport()) ? 'expanded' : mode;
  playerMode = effectiveMode;

  if (effectiveMode === 'minimized') {
    root.classList.remove('is-expanded');
    root.classList.add('is-minimized');
    syncModeIcons();
    applySavedPosition(root, savedMiniPos, 360, 202);
    if (!silent) showPlayerOsd('Mini Player');
  } else {
    root.classList.remove('is-minimized');
    root.classList.add('is-expanded');
    syncModeIcons();
    applySavedPosition(root, savedLargePos, Math.min(window.innerWidth * 0.94, 1080), Math.min(window.innerHeight * 0.72, 608));
    if (!silent) showPlayerOsd('Large Player');
  }

  applyQualityCapping();
  persistPlayerState();
}

export function togglePlayerMode() {
  const root = $('cinehub-floating-player');
  const inFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);

  if (isMobileViewport() && !inFs) {
    return;
  }

  if (inFs) {
    if (isMobileViewport()) {
      exitFullscreenSafely().then(() => setPlayerMode('expanded'));
      return;
    }
    wasFullscreenBeforeMini = true;
    pendingMiniTransition = true;
    exitFullscreenSafely().then(() => {
      pendingMiniTransition = false;
      setPlayerMode('minimized');
    });
    return;
  }

  if (playerMode === 'minimized') {
    if (wasFullscreenBeforeMini) {
      wasFullscreenBeforeMini = false;
      setPlayerMode('expanded', { silent: true });
      enterFullscreen(root);
      return;
    }
    setPlayerMode('expanded');
  } else {
    wasFullscreenBeforeMini = false;
    setPlayerMode('minimized');
  }
}

// ─── Play / Stream Activation (Strict Persistence) ──────────────────────────
export function playMovieStream(movie, serverUrlOrOpts = null, resumeTime = 0, options = {}) {
  const root = $('cinehub-floating-player');
  const video = $('floating-video');
  const titleEl = $('floating-player-title');
  if (!root || !movie) return;

  // Support both playMovieStream(movie, serverUrl, resumeTime, options) and playMovieStream(movie, options)
  const secondIsOpts = Boolean(serverUrlOrOpts && typeof serverUrlOrOpts === 'object' && !Array.isArray(serverUrlOrOpts));
  const opts = secondIsOpts ? serverUrlOrOpts : (options && typeof options === 'object' ? options : {});
  const explicitServerUrl = secondIsOpts ? (opts.serverUrl || null) : serverUrlOrOpts;
  const {
    autoPlay = true,
    restoreMode = null,
    season = null,
    episode = null,
    forceStartTime = null,
  } = opts;

  let resolvedResume = Number(secondIsOpts ? (opts.resumeTime ?? 0) : resumeTime) || 0;

  if (isPlayerActive && !isTrailerActive && currentMovie && video && Number.isFinite(video.currentTime) && video.currentTime > 2) {
    const prevId = currentMovie.id || currentMovie._id;
    const prevDur = (Number.isFinite(video.duration) && video.duration >= 1)
      ? video.duration
      : (lastTrackedMediaMeta.movieId === String(prevId) ? lastTrackedMediaMeta.duration : 0);
    if (prevId && prevDur >= 1) {
      saveWatchProgress(prevId, video.currentTime, prevDur, activeEpisodeContext);
    }
  }

  isPlayerActive = true;
  isTrailerActive = false;
  isEmbedActive = false;
  setScreenLocked(false);
  lastTrackedMediaMeta = {
    movieId: String(movie.id || movie._id || ''),
    duration: 0,
    currentTime: 0,
  };

  // Unhide player
  root.hidden = false;
  root.classList.remove('is-hidden', 'is-trailer', 'is-embed-source', 'is-idle-hidden');
  root.style.display = 'block';

  // Set default or restored mode if not fullscreen
  if (!document.fullscreenElement) {
    wasFullscreenBeforeMini = false;
    const targetMode = (restoreMode === 'minimized' && !isMobileViewport()) ? 'minimized' : 'expanded';
    setPlayerMode(targetMode, { silent: true });
  }

  currentMovie = movie;

  // Resolve episode context when season & episode are provided
  let matchedEp = null;
  if (season !== null && season !== undefined && episode !== null && episode !== undefined && Array.isArray(movie.episodes)) {
    matchedEp = movie.episodes.find(
      (ep) => Number(ep.season || 1) === Number(season) && Number(ep.episode || 1) === Number(episode)
    ) || null;
  }

  let serversList = Array.isArray(movie.servers) ? [...movie.servers] : [];
  let activeSubtitles = Array.isArray(movie.subtitles) ? movie.subtitles : [];
  let fallbackUrl = movie.hlsUrl || serversList[0]?.url || '';

  if (matchedEp) {
    const epPrimary = String(matchedEp.streamUrl || matchedEp.hlsUrl || '').trim();
    const epMirrorList = Array.isArray(matchedEp.servers) ? matchedEp.servers.filter((s) => s && s.url) : [];
    const combined = [];
    if (epPrimary && !epMirrorList.some((s) => s.url === epPrimary)) {
      combined.push({ name: 'Server 1 (Primary)', type: '', url: epPrimary });
    }
    combined.push(...epMirrorList);
    serversList = combined.length ? combined : serversList;
    if (Array.isArray(matchedEp.subtitles) && matchedEp.subtitles.length) {
      activeSubtitles = matchedEp.subtitles;
    }
    fallbackUrl = epPrimary || epMirrorList[0]?.url || fallbackUrl;
    activeEpisodeContext = {
      season: Number(matchedEp.season || 1),
      episode: Number(matchedEp.episode || 1),
      title: matchedEp.title || '',
      servers: serversList,
      subtitles: activeSubtitles,
    };
  } else {
    activeEpisodeContext = null;
  }

  currentServerUrl = explicitServerUrl || fallbackUrl;
  const displayTitle = matchedEp
    ? `${movie.title} — S${String(activeEpisodeContext.season).padStart(2, '0')}E${String(activeEpisodeContext.episode).padStart(2, '0')}${matchedEp.title ? `: ${matchedEp.title}` : ''}`
    : movie.title;

  if (titleEl) titleEl.textContent = displayTitle;
  window.dispatchEvent(new CustomEvent('cinehub:playerstatechange', { detail: { movie, episode: activeEpisodeContext } }));

  // Apply Subtitles & Server Picker
  if (video) applySubtitles(video, activeSubtitles, { resetSelection: true });
  buildFloatingServerPicker(movie);

  // Respect explicit forceStartTime first; otherwise auto-resume from Continue Watching / Episode progress
  const hasForcedStart = forceStartTime !== null && forceStartTime !== undefined && Number.isFinite(Number(forceStartTime)) && Number(forceStartTime) >= 0;
  if (hasForcedStart) {
    resolvedResume = Number(forceStartTime);
  } else if (resolvedResume <= 0) {
    if (activeEpisodeContext) {
      const epProg = getEpisodeProgress(movie.id || movie._id, activeEpisodeContext.season, activeEpisodeContext.episode);
      if (epProg && epProg.currentTime > 15 && epProg.duration && epProg.currentTime < epProg.duration - 30) {
        resolvedResume = epProg.currentTime;
      }
    } else {
      const prog = getMovieProgress(movie);
      if (prog && prog.currentTime > 15 && prog.duration && prog.currentTime < prog.duration - 30) {
        resolvedResume = prog.currentTime;
      }
    }
  }

  const matchedSrv = serversList.find((s) => s && s.url === currentServerUrl);
  activateStreamSource(currentServerUrl, matchedSrv?.type || '', resolvedResume, { autoPlay });
  syncPlayIcons(!autoPlay);
  persistPlayerState();
  showPlayerOsd(`Now Playing: ${displayTitle}`);
}

/**
 * Extracts an 11-character YouTube video ID from various formats
 * (watch?v=, youtu.be/, /embed/, /shorts/, /v/, or direct video key).
 */
export function extractYouTubeId(urlOrId) {
  if (!urlOrId || typeof urlOrId !== 'string') return null;
  const str = urlOrId.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(str)) {
    return str;
  }
  const match = str.match(/(?:youtube(?:-nocookie)?\.com\/(?:[^\/\n\s]+\/\S+\/|(?:v|e(?:mbed)?|shorts)\/|\S*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
  return match && match[1] ? match[1] : null;
}

/**
 * Builds a clean, privacy-enhanced embeddable YouTube URL.
 */
export function getYouTubeEmbedUrl(urlOrId) {
  const videoId = extractYouTubeId(urlOrId);
  if (!videoId) return null;
  return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`;
}

export function playTrailer(movie) {
  const root = $('cinehub-floating-player');
  const video = $('floating-video');
  const trailerIframe = $('floating-trailer-iframe');
  const titleEl = $('floating-player-title');
  if (!root || !movie || !movie.trailerUrl) return;

  const embedUrl = getYouTubeEmbedUrl(movie.trailerUrl);
  if (!embedUrl) {
    console.warn('[Cinehub Player] Unsupported or missing trailer URL:', movie.trailerUrl);
    showPlayerOsd('Trailer Unavailable');
    return;
  }

  isPlayerActive = true;
  isTrailerActive = true;
  isEmbedActive = false;
  wasFullscreenBeforeMini = false;
  setScreenLocked(false);
  syncEmbedShellControls(false);
  stopVideoElement(false);
  root.hidden = false;
  root.classList.remove('is-hidden', 'is-embed-source', 'is-idle-hidden');
  root.classList.add('is-trailer');
  root.style.display = 'block';
  setPlayerMode('expanded', { silent: true });

  if (video) {
    video.hidden = true;
  }

  // Hide custom HLS controls bar so only YouTube native controls and floating header are visible
  const controls = $('floating-controls');
  if (controls) {
    controls.hidden = true;
    controls.style.display = 'none';
  }

  if (titleEl) titleEl.textContent = `${movie.title} (Official Trailer)`;

  if (trailerIframe) {
    trailerIframe.referrerPolicy = 'strict-origin-when-cross-origin';
    trailerIframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    trailerIframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
    trailerIframe.setAttribute('allowfullscreen', 'true');
    trailerIframe.src = embedUrl;
    trailerIframe.hidden = false;
  }

  showPlayerOsd('Trailer Playing');
  window.dispatchEvent(new CustomEvent('cinehub:playervisibility', { detail: { open: true, isTrailer: true } }));
}

export function closeFloatingPlayer(options = {}) {
  const { clearSavedState = true } = options;
  const root = $('cinehub-floating-player');
  const video = $('floating-video');
  const trailerIframe = $('floating-trailer-iframe');

  // Snapshot valid playback progress BEFORE mutating active state or tearing down HLS/MediaSource
  const snapMovieId = currentMovie ? (currentMovie.id || currentMovie._id || '') : '';
  const hasMediaSrc = Boolean(video && (video.currentSrc || video.getAttribute('src') || video.src));
  const rawTime = (video && hasMediaSrc && Number.isFinite(video.currentTime)) ? video.currentTime : 0;
  const rawDur = (video && hasMediaSrc && Number.isFinite(video.duration) && video.duration >= 1) ? video.duration : 0;
  const snapTime = rawTime > 2 ? rawTime : (lastTrackedMediaMeta.movieId === String(snapMovieId) ? lastTrackedMediaMeta.currentTime : 0);
  const snapDur = (lastTrackedMediaMeta.movieId === String(snapMovieId) && lastTrackedMediaMeta.duration > Math.max(1, rawDur))
    ? lastTrackedMediaMeta.duration
    : rawDur;
  const shouldSaveOnClose = Boolean(isPlayerActive && !isTrailerActive && snapMovieId && snapTime > 2 && snapDur >= 1);

  streamActivationSeq++;
  isPlayerActive = false;
  isTrailerActive = false;
  isEmbedActive = false;
  const ccDrop = $('floating-cc-dropdown');
  if (ccDrop) ccDrop.hidden = true;
  wasFullscreenBeforeMini = false;
  pendingMiniTransition = false;
  isScreenLocked = false;
  basePlaybackRate = 1;
  clearIdleTimer();
  clearTimeout(unlockAutoHideTimer);
  clearTimeout(clickPlayTimer);
  applySoftwareBrightness('auto');
  syncEmbedShellControls(false);

  if (clearSavedState) {
    clearPersistedPlayerState();
  }

  const speedSel = $('floating-speed-select');
  if (speedSel) speedSel.value = '1';
  const speedPill = $('floating-speed-pill');
  if (speedPill) speedPill.hidden = true;
  const unlockBtn = $('floating-unlock-btn');
  if (unlockBtn) unlockBtn.hidden = true;

  if (document.fullscreenElement || document.webkitFullscreenElement) {
    exitFullscreenSafely();
  }
  unlockOrientationSafely();

  // STEP 1: IMMEDIATELY hide the player root in DOM so UI vanishes at once
  if (root) {
    root.hidden = true;
    root.classList.add('is-hidden');
    root.classList.remove('is-expanded', 'is-minimized', 'is-fullscreen', 'is-trailer', 'is-embed-source', 'is-dragging', 'is-idle-hidden', 'is-screen-locked', 'is-paused', 'is-playing');
    root.style.display = 'none';
    root.style.left = '';
    root.style.top = '';
    root.style.bottom = '';
    root.style.right = '';
    root.style.transform = '';
  }

  // Restore custom controls visibility state
  const controls = $('floating-controls');
  if (controls) {
    controls.hidden = false;
    controls.style.display = '';
  }

  // STEP 2 & 4: Commit pre-teardown watch progress, then safely tear down video + HLS instance
  if (shouldSaveOnClose) {
    saveWatchProgress(snapMovieId, snapTime, snapDur);
  }
  stopVideoElement(false);
  syncPlayIcons(true);
  window.dispatchEvent(new CustomEvent('cinehub:playervisibility', { detail: { open: false, isTrailer: false } }));

  // STEP 3: Safely clear trailer / embed iframe
  stopEmbedIframe();

  currentMovie = null;
  currentServerUrl = null;
  activeEpisodeContext = null;
  lastTrackedMediaMeta = { movieId: '', duration: 0, currentTime: 0 };
}

export function restorePersistentPlayerState(catalog = []) {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(PLAYER_STATE_KEY) || 'null');
  } catch {}
  if (!saved || saved.isOpen !== true) return false;

  const list = Array.isArray(catalog) ? catalog : [];
  const targetId = String(saved.movieId || saved.slug || '').toLowerCase();
  const matched =
    list.find(
      (m) =>
        (m.id && String(m.id).toLowerCase() === targetId) ||
        (m._id && String(m._id).toLowerCase() === targetId) ||
        (m.slug && String(m.slug).toLowerCase() === targetId)
    ) || saved.movieSnapshot;

  if (!matched) return false;

  const video = $('floating-video');
  const volSlider = $('floating-volume');
  const speedSel = $('floating-speed-select');

  basePlaybackRate = Number(saved.speed) || 1;
  if (speedSel) speedSel.value = String(basePlaybackRate);

  if (video) {
    if (Number.isFinite(saved.volume)) {
      video.volume = Math.max(0, Math.min(1, Number(saved.volume)));
    }
    video.muted = Boolean(saved.muted);
    if (volSlider) volSlider.value = video.muted ? 0 : video.volume;
  }

  if (saved.isTrailer && saved.trailerUrl) {
    playTrailer(matched);
    return true;
  }

  playMovieStream(matched, saved.streamUrl || matched.hlsUrl, Number(saved.currentTime || 0), {
    autoPlay: !saved.paused,
    restoreMode: saved.mode || 'expanded',
    season: saved.season ?? null,
    episode: saved.episode ?? null,
  });
  return true;
}

export function isPlayerPlaying() {
  return isPlayerActive;
}

export function getActiveMovie() {
  return currentMovie;
}

// ─── Touch Gestures, Context-Menu Shield & Mobile Fullscreen Controls ───────
function setupTouchGestures(gestureTarget, viewport, video) {
  if (!gestureTarget || !video) return;

  const speedPill = $('floating-speed-pill');
  const volSlider = $('floating-volume');

  // Shield <video>, viewport, and gesture layer from native long-press context menu
  const blockContextMenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    return false;
  };
  gestureTarget.addEventListener('contextmenu', blockContextMenu);
  video.addEventListener('contextmenu', blockContextMenu);
  if (viewport && viewport !== gestureTarget) {
    viewport.addEventListener('contextmenu', blockContextMenu);
  }

  let lastTapTime = 0;
  let lastTapZone = '';
  let touchStartX = 0;
  let touchStartY = 0;
  let gestureMode = null; // null | 'brightness' | 'volume' | 'seek'
  let gestureDidMove = false;
  let speedHoldActivated = false;
  let holdTimer = null;
  let volAtStart = 1;
  let brightAtStart = 100;
  let seekTargetPreview = 0;

  const stopHoldSpeed = () => {
    clearTimeout(holdTimer);
    holdTimer = null;
    if (speedHoldActivated) {
      speedHoldActivated = false;
      video.playbackRate = basePlaybackRate;
      if (speedPill) speedPill.hidden = true;
      suppressClickUntil = Date.now() + 380;
    }
  };

  gestureTarget.addEventListener('touchstart', (e) => {
    if (isTrailerActive) return;

    if (isScreenLocked) {
      flashUnlockBtn();
      return;
    }

    resetIdleTimer();
    if (e.touches.length !== 1) {
      stopHoldSpeed();
      return;
    }

    const touch = e.touches[0];
    const rect = gestureTarget.getBoundingClientRect();
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    gestureMode = null;
    gestureDidMove = false;
    speedHoldActivated = false;
    volAtStart = video.muted ? 0 : video.volume;
    brightAtStart = brightnessMode === 'auto' ? 100 : brightnessMode;
    seekTargetPreview = video.currentTime || 0;

    // Stationary Press & Hold -> temporary 2.0x playback boost (disabled in mini-player)
    clearTimeout(holdTimer);
    if (playerMode !== 'minimized') {
      holdTimer = setTimeout(() => {
        if (!gestureDidMove && !gestureMode && !isScreenLocked && isPlayerActive && !isTrailerActive) {
          speedHoldActivated = true;
          video.playbackRate = 2.0;
          if (speedPill) speedPill.hidden = false;
        }
      }, 320);
    }

    const now = Date.now();
    const relX = (touch.clientX - rect.left) / Math.max(1, rect.width);
    const zone = relX < 0.38 ? 'left' : relX > 0.62 ? 'right' : 'center';

    if (now - lastTapTime < 300 && zone === lastTapZone) {
      clearTimeout(holdTimer);
      e.preventDefault();
      suppressClickUntil = Date.now() + 420;
      lastTapTime = 0;
      lastTapZone = '';

      if (zone === 'left') {
        video.currentTime = Math.max(0, video.currentTime - 10);
        syncSeekBarVisual(video);
        showPlayerOsd('◀◀ -10s');
        createGestureRipple(viewport || gestureTarget, 'left');
      } else if (zone === 'right') {
        video.currentTime = Math.min(video.duration || 99999, video.currentTime + 10);
        syncSeekBarVisual(video);
        showPlayerOsd('▶▶ +10s');
        createGestureRipple(viewport || gestureTarget, 'right');
      } else {
        if (video.paused) {
          video.play().catch(() => {});
          showPlayerOsd('▶ Playing');
        } else {
          video.pause();
          showPlayerOsd('⏸ Paused');
        }
      }
    } else {
      lastTapTime = now;
      lastTapZone = zone;
    }
  }, { passive: false });

  gestureTarget.addEventListener('touchmove', (e) => {
    if (isTrailerActive || isScreenLocked || speedHoldActivated || e.touches.length !== 1) return;
    if (playerMode === 'minimized') return;

    const touch = e.touches[0];
    const deltaX = touch.clientX - touchStartX;
    const deltaY = touch.clientY - touchStartY;
    const rect = gestureTarget.getBoundingClientRect();

    if (!gestureMode && (Math.abs(deltaX) > 14 || Math.abs(deltaY) > 14)) {
      gestureDidMove = true;
      clearTimeout(holdTimer);
      holdTimer = null;

      if (Math.abs(deltaY) > Math.abs(deltaX) * 1.15) {
        gestureMode = (touchStartX - rect.left) < rect.width * 0.5 ? 'brightness' : 'volume';
      } else if (Math.abs(deltaX) > 22 && video.duration) {
        gestureMode = 'seek';
      }
    }

    if (!gestureMode) return;

    if (gestureMode === 'volume') {
      e.preventDefault();
      const spanPx = Math.max(120, rect.height * 0.62);
      const nextVol = Math.max(0, Math.min(1, volAtStart - (deltaY / spanPx)));
      video.volume = Number(nextVol.toFixed(2));
      video.muted = video.volume <= 0.01;
      if (volSlider) volSlider.value = video.muted ? 0 : video.volume;
      showPlayerOsd(video.muted ? 'Volume: 0%' : `Volume: ${Math.round(video.volume * 100)}%`);
    } else if (gestureMode === 'brightness') {
      e.preventDefault();
      const spanPx = Math.max(120, rect.height * 0.62);
      const rawBright = brightAtStart - (deltaY / spanPx) * 105;
      if (rawBright < -6) {
        applySoftwareBrightness('auto');
        showPlayerOsd('Brightness: Auto');
      } else {
        const clamped = Math.max(0, Math.min(100, Math.round(rawBright)));
        applySoftwareBrightness(clamped);
        showPlayerOsd(`Brightness: ${clamped}%`);
      }
    } else if (gestureMode === 'seek' && video.duration) {
      e.preventDefault();
      const scrubSeconds = (deltaX / Math.max(180, gestureTarget.clientWidth)) * 90;
      seekTargetPreview = Math.max(0, Math.min(video.duration, video.currentTime + scrubSeconds));
      showPlayerOsd(`Seek: ${formatTime(seekTargetPreview)}`);
    }
  }, { passive: false });

  gestureTarget.addEventListener('touchend', () => {
    stopHoldSpeed();
    if (gestureMode === 'seek' && video.duration && !isScreenLocked) {
      video.currentTime = seekTargetPreview;
      syncSeekBarVisual(video);
      suppressClickUntil = Date.now() + 360;
    } else if (gestureMode === 'volume' || gestureMode === 'brightness') {
      suppressClickUntil = Date.now() + 360;
    }
    gestureMode = null;
  });

  gestureTarget.addEventListener('touchcancel', () => {
    stopHoldSpeed();
    gestureMode = null;
  });
}

function createGestureRipple(container, side) {
  const ripple = document.createElement('div');
  ripple.className = `gesture-indicator gesture-indicator--${side}`;
  ripple.textContent = side === 'left' ? '-10s' : '+10s';
  container.appendChild(ripple);
  setTimeout(() => ripple.remove(), 520);
}

// ─── Pro Keyboard Shortcuts (With Smooth Continuous Hold-Seeking) ──────────
function setupKeyboardShortcuts(video) {
  let activeSeekKey = null;
  let seekDir = 0;
  let seekStartMs = 0;
  let seekLastFrameMs = 0;
  let seekLastCommitMs = 0;
  let seekVirtualTime = 0;
  let seekRafId = 0;
  let seekContinuous = false;

  const stopContinuousSeek = (commit = true) => {
    if (seekRafId) {
      cancelAnimationFrame(seekRafId);
      seekRafId = 0;
    }
    if (commit && seekContinuous && video) {
      video.currentTime = seekVirtualTime;
      syncSeekBarVisual(video);
    }
    activeSeekKey = null;
    seekContinuous = false;
  };

  const tickContinuousSeek = (now) => {
    if (!activeSeekKey || !isPlayerActive || isTrailerActive) {
      stopContinuousSeek(false);
      return;
    }
    if (now - seekStartMs >= 260) {
      seekContinuous = true;
      const dt = Math.min(0.1, (now - seekLastFrameMs) / 1000);
      const speedPerSec = now - seekStartMs > 1200 ? 34 : 22;
      const dur = video.duration || 99999;
      seekVirtualTime = Math.max(0, Math.min(dur, seekVirtualTime + seekDir * dt * speedPerSec));

      const seekBar = $('floating-seek');
      const timeCur = $('floating-time-cur');
      if (seekBar && dur) {
        const pct = Math.max(0, Math.min(100, (seekVirtualTime / dur) * 100));
        seekBar.value = pct;
        seekBar.style.setProperty('--seek-pct', `${pct}%`);
      }
      if (timeCur) timeCur.textContent = formatTime(seekVirtualTime);
      showPlayerOsd(`${seekDir > 0 ? '▶▶' : '◀◀'} ${formatTime(seekVirtualTime)}`);

      if (now - seekLastCommitMs >= 110) {
        video.currentTime = seekVirtualTime;
        seekLastCommitMs = now;
      }
    }
    seekLastFrameMs = now;
    seekRafId = requestAnimationFrame(tickContinuousSeek);
  };

  document.addEventListener('keydown', (e) => {
    if (!isPlayerActive || isTrailerActive) return;
    if (isScreenLocked) return;
    const activeEl = document.activeElement;
    const tag = activeEl?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || activeEl?.isContentEditable || isAnyPlayerMenuOpen()) {
      return;
    }

    if (isEmbedActive) {
      if (e.code === 'Escape') {
        if (document.fullscreenElement) exitFullscreenSafely();
        else closeFloatingPlayer({ clearSavedState: true });
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        $('floating-fs-btn')?.click();
      } else if (e.code === 'KeyI' && !isMobileViewport()) {
        e.preventDefault();
        togglePlayerMode();
      }
      return;
    }

    resetIdleTimer();

    if (e.key === '<' || (e.shiftKey && e.code === 'Comma')) {
      e.preventDefault();
      const rates = [0.5, 0.75, 1, 1.25, 1.5, 2];
      const curIdx = rates.findIndex((r) => Math.abs(r - (basePlaybackRate || 1)) < 0.05);
      const nextRate = rates[Math.max(0, (curIdx === -1 ? 2 : curIdx) - 1)];
      basePlaybackRate = nextRate;
      video.playbackRate = nextRate;
      if ($('floating-speed-select')) $('floating-speed-select').value = String(nextRate);
      if ($('floating-speed-pill')) $('floating-speed-pill').hidden = nextRate < 2;
      showPlayerOsd(`Speed ${nextRate}x`);
      persistPlayerState();
      return;
    }

    if (e.key === '>' || (e.shiftKey && e.code === 'Period')) {
      e.preventDefault();
      const rates = [0.5, 0.75, 1, 1.25, 1.5, 2];
      const curIdx = rates.findIndex((r) => Math.abs(r - (basePlaybackRate || 1)) < 0.05);
      const nextRate = rates[Math.min(rates.length - 1, (curIdx === -1 ? 2 : curIdx) + 1)];
      basePlaybackRate = nextRate;
      video.playbackRate = nextRate;
      if ($('floating-speed-select')) $('floating-speed-select').value = String(nextRate);
      if ($('floating-speed-pill')) $('floating-speed-pill').hidden = nextRate < 2;
      showPlayerOsd(`Speed ${nextRate}x`);
      persistPlayerState();
      return;
    }

    if (!e.ctrlKey && !e.metaKey && !e.altKey && (/^Digit[0-9]$/.test(e.code) || /^Numpad[0-9]$/.test(e.code))) {
      e.preventDefault();
      const num = parseInt(e.code.slice(-1), 10);
      if (video.duration) {
        const pct = num * 10;
        video.currentTime = (pct / 100) * video.duration;
        syncSeekBarVisual(video);
        showPlayerOsd(`Seek ${pct}%`);
      }
      return;
    }

    switch (e.code) {
      case 'Space':
      case 'KeyK':
        e.preventDefault();
        if (video.paused) {
          video.play().catch(() => {});
          showPlayerOsd('▶ Playing');
        } else {
          video.pause();
          showPlayerOsd('⏸ Paused');
        }
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        e.preventDefault();
        if (!e.repeat) {
          const dir = e.code === 'ArrowRight' ? 1 : -1;
          const nextTime = Math.max(0, Math.min(video.duration || 99999, video.currentTime + dir * 5));
          video.currentTime = nextTime;
          syncSeekBarVisual(video);
          showPlayerOsd(dir > 0 ? '▶▶ +5s' : '◀◀ -5s');

          stopContinuousSeek(false);
          activeSeekKey = e.code;
          seekDir = dir;
          seekStartMs = performance.now();
          seekLastFrameMs = seekStartMs;
          seekLastCommitMs = seekStartMs;
          seekVirtualTime = nextTime;
          seekRafId = requestAnimationFrame(tickContinuousSeek);
        }
        break;
      case 'KeyJ':
        e.preventDefault();
        video.currentTime = Math.max(0, video.currentTime - 10);
        syncSeekBarVisual(video);
        showPlayerOsd('◀◀ -10s');
        break;
      case 'KeyL':
        e.preventDefault();
        video.currentTime = Math.min(video.duration || 99999, video.currentTime + 10);
        syncSeekBarVisual(video);
        showPlayerOsd('▶▶ +10s');
        break;
      case 'ArrowUp':
        e.preventDefault();
        video.volume = Math.min(1, Math.round((video.volume + 0.05) * 100) / 100);
        video.muted = false;
        if ($('floating-volume')) $('floating-volume').value = video.volume;
        showPlayerOsd(`Volume ${Math.round(video.volume * 100)}%`);
        break;
      case 'ArrowDown':
        e.preventDefault();
        video.volume = Math.max(0, Math.round((video.volume - 0.05) * 100) / 100);
        video.muted = video.volume === 0;
        if ($('floating-volume')) $('floating-volume').value = video.volume;
        showPlayerOsd(`Volume ${Math.round(video.volume * 100)}%`);
        break;
      case 'KeyM':
        e.preventDefault();
        video.muted = !video.muted;
        if ($('floating-volume')) $('floating-volume').value = video.muted ? 0 : video.volume;
        showPlayerOsd(video.muted ? 'Muted' : 'Unmuted');
        break;
      case 'KeyC':
        e.preventDefault();
        toggleQuickCC(video);
        break;
      case 'KeyF':
        e.preventDefault();
        $('floating-fs-btn')?.click();
        break;
      case 'KeyI':
        e.preventDefault();
        if (!isMobileViewport()) {
          togglePlayerMode();
        }
        break;
      case 'Escape':
        if (document.fullscreenElement) {
          exitFullscreenSafely();
        } else {
          closeFloatingPlayer({ clearSavedState: true });
        }
        break;
    }
  });

  document.addEventListener('keyup', (e) => {
    if (activeSeekKey && e.code === activeSeekKey) {
      stopContinuousSeek(true);
    }
  });

  window.addEventListener('blur', () => stopContinuousSeek(false));
}

// ─── Player Controls Bar UI Wiring ──────────────────────────────────────────
export function initFloatingPlayer() {
  const root = $('cinehub-floating-player');
  const video = $('floating-video');
  const viewport = $('floating-viewport');
  const playBtn = $('floating-play-btn');
  const seekBar = $('floating-seek');
  const timeCur = $('floating-time-cur');
  const timeDur = $('floating-time-dur');
  const modeBtn = $('floating-mode-btn');
  const fsBtn = $('floating-fs-btn');
  const closeBtn = $('floating-close-btn');
  const muteBtn = $('floating-mute-btn');
  const volSlider = $('floating-volume');

  if (!root || !video) return;

  // Strict initial hidden state (without wiping saved playback persistence on reload)
  closeFloatingPlayer({ clearSavedState: false });

  // Close Button (Direct Click)
  if (closeBtn) {
    closeBtn.onclick = (e) => {
      e?.preventDefault?.();
      e?.stopPropagation?.();
      closeFloatingPlayer({ clearSavedState: true });
    };
  }

  // Global capture click delegate: guarantees close event is NEVER eaten by child SVG or parent containers
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest('#floating-close-btn, .floating-btn--close')) {
      e.preventDefault();
      e.stopPropagation();
      closeFloatingPlayer({ clearSavedState: true });
    }
  }, true);

  // Mode Toggle (Mini vs Large / Fullscreen)
  if (modeBtn) modeBtn.onclick = () => togglePlayerMode();

  // Fullscreen Toggle
  if (fsBtn) {
    fsBtn.onclick = () => {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        wasFullscreenBeforeMini = false;
        enterFullscreen(root);
      } else {
        exitFullscreenSafely().then(() => showPlayerOsd('Exit Fullscreen'));
      }
    };
  }

  // Native Fullscreen Listener: Mobile Landscape Lock, Icon Sync & Idle Auto-Hide
  const handleFullscreenChange = () => {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    const isFs = Boolean(fsEl && (fsEl === root || root.contains(fsEl)));
    root.classList.toggle('is-fullscreen', isFs);
    syncModeIcons();

    if (isFs) {
      lockMobileLandscape();
      resetIdleTimer();
    } else {
      clearIdleTimer();
      unlockOrientationSafely();
      if (isScreenLocked) setScreenLocked(false);
      if (!pendingMiniTransition && playerMode === 'expanded') {
        applySavedPosition(root, savedLargePos, Math.min(window.innerWidth * 0.94, 1080), Math.min(window.innerHeight * 0.72, 608));
      }
    }
  };
  document.addEventListener('fullscreenchange', handleFullscreenChange);
  document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

  // Fullscreen Idle Activity Tracking on Outermost Player Container (Never hide when hovering header, controls, or dropdowns)
  ['mousemove', 'pointermove', 'pointerdown', 'touchstart'].forEach((evt) => {
    root.addEventListener(evt, () => {
      if (document.fullscreenElement && !isScreenLocked) {
        resetIdleTimer();
      }
    }, { passive: true });
  });

  const headerEl = root.querySelector('.floating-player__header');
  const controlsEl = $('floating-controls');
  const srvDropEl = $('floating-server-dropdown');
  [headerEl, controlsEl, srvDropEl].forEach((bar) => {
    if (!bar) return;
    bar.addEventListener('pointerenter', () => {
      isPointerOverBars = true;
      clearIdleTimer(false);
    });
    bar.addEventListener('pointerleave', () => {
      isPointerOverBars = false;
      resetIdleTimer();
    });
  });

  window.addEventListener('cinehub:playermenu', (e) => {
    hasOpenPlayerMenu = Boolean(e.detail?.open);
    if (hasOpenPlayerMenu) {
      clearIdleTimer(false);
    } else {
      resetIdleTimer();
    }
  });

  // Playback Speed Selector & Fullscreen Screen Lock Controls
  const speedSelect = $('floating-speed-select');
  if (speedSelect) {
    speedSelect.onchange = () => {
      const rate = parseFloat(speedSelect.value) || 1;
      basePlaybackRate = rate;
      video.playbackRate = rate;
      showPlayerOsd(`Speed ${rate}x`);
      resetIdleTimer();
    };
  }

  const lockBtn = $('floating-lock-btn');
  const unlockBtn = $('floating-unlock-btn');
  if (lockBtn) {
    lockBtn.onclick = (e) => {
      e.stopPropagation();
      setScreenLocked(true);
    };
  }
  if (unlockBtn) {
    unlockBtn.onclick = (e) => {
      e.stopPropagation();
      suppressClickUntil = Date.now() + 300;
      setScreenLocked(false);
    };
  }

  // Play / Pause + Center Liquid-Glass Overlay
  const centerPlayBtn = $('floating-center-play-btn');
  const watchlistBtn = $('floating-watchlist-btn');

  const syncFloatingWatchlistBtn = () => {
    if (!watchlistBtn) return;
    const movieId = currentMovie?.id || currentMovie?._id || '';
    const saved = Boolean(movieId && isInWatchlist(movieId));
    watchlistBtn.classList.toggle('is-in-watchlist', saved);
    watchlistBtn.setAttribute('aria-pressed', String(saved));
    watchlistBtn.title = saved ? 'Remove from Watchlist' : 'Add to Watchlist';
  };

  if (watchlistBtn) {
    watchlistBtn.onclick = () => {
      const movieId = currentMovie?.id || currentMovie?._id;
      if (!movieId) return;
      const active = toggleWatchlist(movieId);
      syncFloatingWatchlistBtn();
      showPlayerOsd(active ? 'Added to Watchlist ♥' : 'Removed from Watchlist');
    };
  }
  window.addEventListener('cinehub:watchlistchange', syncFloatingWatchlistBtn);
  window.addEventListener('cinehub:playerstatechange', syncFloatingWatchlistBtn);
  syncFloatingWatchlistBtn();

  const togglePlay = () => {
    if (isScreenLocked) {
      flashUnlockBtn();
      return;
    }
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
    resetIdleTimer();
  };

  if (playBtn) playBtn.onclick = togglePlay;
  if (centerPlayBtn) {
    centerPlayBtn.onclick = (e) => {
      e.stopPropagation();
      togglePlay();
    };
  }
  const gestureLayer = $('floating-gesture-layer') || viewport;
  const handleCanvasClick = (e) => {
    if (Date.now() < suppressClickUntil) return;
    if (isScreenLocked) {
      flashUnlockBtn();
      return;
    }
    if (e.pointerType && e.pointerType !== 'mouse' && document.fullscreenElement && root.classList.contains('is-idle-hidden')) {
      resetIdleTimer();
      return;
    }
    if (!e.pointerType || e.pointerType === 'mouse') {
      if (e.detail >= 2) {
        clearTimeout(clickPlayTimer);
        return;
      }
      clearTimeout(clickPlayTimer);
      clickPlayTimer = setTimeout(() => {
        togglePlay();
      }, 210);
      return;
    }
    togglePlay();
  };

  const handleCanvasDblClick = (e) => {
    if (isTrailerActive || isScreenLocked) return;
    e.preventDefault();
    e.stopPropagation();
    clearTimeout(clickPlayTimer);

    const speedPill = $('floating-speed-pill');
    const speedSel = $('floating-speed-select');
    const nextRate = (video.playbackRate >= 2 || basePlaybackRate >= 2) ? 1 : 2;
    basePlaybackRate = nextRate;
    video.playbackRate = nextRate;
    if (speedSel) speedSel.value = String(nextRate);
    if (speedPill) speedPill.hidden = nextRate < 2;
    showPlayerOsd(nextRate === 2 ? '2x ⏩' : 'Speed 1x');
    persistPlayerState();
  };

  if (gestureLayer) {
    gestureLayer.onclick = handleCanvasClick;
    gestureLayer.ondblclick = handleCanvasDblClick;
  }
  syncPlayIcons(video.paused);

  video.addEventListener('play', () => {
    syncPlayIcons(false);
    resetIdleTimer();
    persistPlayerState();
  });
  video.addEventListener('playing', () => {
    syncPlayIcons(false);
    resetIdleTimer();
  });
  video.addEventListener('loadedmetadata', () => {
    video.playbackRate = basePlaybackRate || 1;
    syncSeekBarVisual(video);
    updateLiveResolutionBadge(video.videoHeight);
    if (isPlayerActive && !isTrailerActive && currentMovie && Number.isFinite(video.duration) && video.duration >= 1) {
      const mid = String(currentMovie.id || currentMovie._id || '');
      lastTrackedMediaMeta = {
        movieId: mid,
        duration: Math.max(video.duration, lastTrackedMediaMeta.movieId === mid ? lastTrackedMediaMeta.duration : 0),
        currentTime: Number.isFinite(video.currentTime) ? video.currentTime : 0,
      };
    }
  });
  video.addEventListener('pause', () => {
    syncPlayIcons(true);
    clearIdleTimer();
    persistPlayerState();
    const mid = currentMovie ? String(currentMovie.id || currentMovie._id || '') : '';
    const hasSrc = Boolean(video.currentSrc || video.getAttribute('src') || video.src);
    if (isPlayerActive && !isTrailerActive && mid && hasSrc && Number.isFinite(video.currentTime) && video.currentTime > 5 && Number.isFinite(video.duration) && video.duration >= 1) {
      saveWatchProgress(mid, video.currentTime, video.duration);
    }
  });
  video.addEventListener('ended', () => {
    syncPlayIcons(true);
    clearIdleTimer();
    const mid = currentMovie ? String(currentMovie.id || currentMovie._id || '') : '';
    const dur = (Number.isFinite(video.duration) && video.duration >= 1)
      ? video.duration
      : (lastTrackedMediaMeta.movieId === mid ? lastTrackedMediaMeta.duration : 0);
    if (isPlayerActive && !isTrailerActive && mid && dur >= 1) {
      saveWatchProgress(mid, dur, dur, activeEpisodeContext);
    }
    persistPlayerState();
  });
  video.addEventListener('loadeddata', () => syncPlayIcons(video.paused));
  video.addEventListener('resize', () => updateLiveResolutionBadge(video.videoHeight));
  video.addEventListener('volumechange', () => persistPlayerState());
  video.addEventListener('ratechange', () => persistPlayerState());

  // Time Updates & Liquid-Glass Seek Fill (also self-heals play/pause SVG state)
  video.addEventListener('timeupdate', () => {
    if (isPlayerActive && !isTrailerActive && currentMovie && Number.isFinite(video.duration) && video.duration >= 1 && Number.isFinite(video.currentTime)) {
      const mid = String(currentMovie.id || currentMovie._id || '');
      if (lastTrackedMediaMeta.movieId === mid || !lastTrackedMediaMeta.movieId) {
        lastTrackedMediaMeta = {
          movieId: mid,
          duration: Math.max(video.duration, lastTrackedMediaMeta.duration || 0),
          currentTime: Math.max(video.currentTime, lastTrackedMediaMeta.currentTime || 0),
        };
      }
    }
    if (root.classList.contains('is-paused') !== Boolean(video.paused)) {
      syncPlayIcons(Boolean(video.paused));
    }
    if (!isSeeking && seekBar && video.duration) {
      const pct = Math.max(0, Math.min(100, (video.currentTime / video.duration) * 100));
      seekBar.value = pct;
      seekBar.style.setProperty('--seek-pct', `${pct}%`);
      if (timeCur) timeCur.textContent = formatTime(video.currentTime);
      if (timeDur) timeDur.textContent = formatTime(video.duration);
    }
  });

  if (seekBar) {
    seekBar.addEventListener('input', () => {
      isSeeking = true;
      seekBar.style.setProperty('--seek-pct', `${seekBar.value}%`);
      if (video.duration && timeCur) {
        timeCur.textContent = formatTime((seekBar.value / 100) * video.duration);
      }
    });
    seekBar.addEventListener('change', () => {
      if (video.duration) {
        video.currentTime = (seekBar.value / 100) * video.duration;
      }
      isSeeking = false;
    });
  }

  if (volSlider) {
    volSlider.addEventListener('input', () => {
      video.volume = parseFloat(volSlider.value);
      video.muted = video.volume === 0;
    });
  }

  if (muteBtn) {
    muteBtn.onclick = () => {
      video.muted = !video.muted;
      if (volSlider) volSlider.value = video.muted ? 0 : video.volume;
      showPlayerOsd(video.muted ? 'Muted' : `Volume ${Math.round(video.volume * 100)}%`);
    };
  }

  setupCCButton(video);
  setupTouchGestures($('floating-gesture-layer') || viewport, viewport, video);
  setupKeyboardShortcuts(video);
  setupDraggableFloatingPlayer(root);

  // Close server & CC dropdowns on outside click
  document.addEventListener('click', (e) => {
    const dropdown = $('floating-server-dropdown');
    if (dropdown && !dropdown.hidden && !e.target.closest('#floating-server-picker')) {
      dropdown.hidden = true;
    }
    const ccDrop = $('floating-cc-dropdown');
    if (ccDrop && !ccDrop.hidden && !e.target.closest('.cc-picker-wrap')) {
      ccDrop.hidden = true;
    }
  });

  // Auto-save watch progress
  clearInterval(progressTimer);
  progressTimer = setInterval(() => {
    if (isPlayerActive && video && !video.paused && currentMovie && video.currentTime > 5) {
      saveWatchProgress(currentMovie.id || currentMovie._id, video.currentTime, video.duration);
    }
  }, 5000);

  // Continuously persist active player state for seamless hard-refresh restore
  clearInterval(statePersistTimer);
  statePersistTimer = setInterval(() => {
    if (isPlayerActive) persistPlayerState();
  }, 1000);
  window.addEventListener('pagehide', persistPlayerState);
  window.addEventListener('beforeunload', persistPlayerState);

  // Low data mode listener
  window.addEventListener('cinehub:datamode', () => {
    applyQualityCapping();
  });
  window.addEventListener('cinehub:datamodechange', () => {
    applyQualityCapping();
  });
}

// ─── Free Dragging for BOTH Large & Mini Players with Independent Position Memory ─
function setupDraggableFloatingPlayer(root) {
  if (!root) return;

  let isPointerDown = false;
  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;
  let activeModeAtStart = 'expanded';

  const onPointerDown = (e) => {
    if (document.fullscreenElement) return;
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest('button, a, input, select, textarea, .floating-btn, .server-opt-btn, #floating-server-picker')) {
      return;
    }

    // Large player drags by its top header bar; Mini player can drag by header or anywhere non-control
    if (playerMode !== 'minimized' && !e.target.closest('.floating-player__header')) {
      return;
    }

    const rect = root.getBoundingClientRect();
    startX = e.clientX;
    startY = e.clientY;
    startLeft = rect.left;
    startTop = rect.top;
    activeModeAtStart = playerMode;
    isPointerDown = true;
    isDragging = false;

    try {
      root.setPointerCapture(e.pointerId);
    } catch {}
  };

  const onPointerMove = (e) => {
    if (!isPointerDown || document.fullscreenElement) return;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!isDragging && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
      isDragging = true;
      root.classList.add('is-dragging');
      root.style.bottom = 'auto';
      root.style.right = 'auto';
      root.style.transform = 'none';
      root.style.left = `${startLeft}px`;
      root.style.top = `${startTop}px`;
    }

    if (isDragging) {
      const w = root.offsetWidth || (activeModeAtStart === 'minimized' ? 360 : 800);
      const h = root.offsetHeight || (activeModeAtStart === 'minimized' ? 202 : 450);
      const minX = 8;
      const maxX = Math.max(8, window.innerWidth - w - 8);
      const minY = 8;
      const maxY = Math.max(8, window.innerHeight - h - 8);

      const posX = Math.min(maxX, Math.max(minX, startLeft + dx));
      const posY = Math.min(maxY, Math.max(minY, startTop + dy));

      root.style.left = `${posX}px`;
      root.style.top = `${posY}px`;

      if (activeModeAtStart === 'minimized') {
        savedMiniPos = { left: posX, top: posY };
      } else {
        savedLargePos = { left: posX, top: posY };
      }
    }
  };

  const onPointerUp = (e) => {
    if (!isPointerDown) return;
    isPointerDown = false;

    try {
      if (root.hasPointerCapture(e.pointerId)) {
        root.releasePointerCapture(e.pointerId);
      }
    } catch {}

    if (isDragging) {
      root.classList.remove('is-dragging');
      isDragging = false;
      if (activeModeAtStart === 'minimized') {
        saveStoredPos(MINI_POS_KEY, savedMiniPos);
      } else {
        saveStoredPos(LARGE_POS_KEY, savedLargePos);
      }
    }
  };

  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('pointermove', onPointerMove);
  root.addEventListener('pointerup', onPointerUp);
  root.addEventListener('pointercancel', onPointerUp);

  window.addEventListener('resize', () => {
    if (!isPlayerActive || document.fullscreenElement) return;
    if (playerMode === 'minimized' && savedMiniPos) {
      applySavedPosition(root, savedMiniPos, 360, 202);
    } else if (playerMode === 'expanded' && savedLargePos) {
      applySavedPosition(root, savedLargePos, Math.min(window.innerWidth * 0.94, 1080), Math.min(window.innerHeight * 0.72, 608));
    }
  }, { passive: true });
}
