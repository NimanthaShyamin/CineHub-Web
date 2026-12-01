/**
 * Cinehub Dedicated Movie & Series Page Controller
 * Milestone F2 — Pure Vanilla ES6+ (Rules 1-6 Compliant)
 * Features:
 *   - Robust data loading for MongoDB ObjectIds, slugs, and offline fallbacks
 *   - Full-Screen Cinematic Hero Backdrop with smooth gradient fade
 *   - Play-on-Demand Video Player (zero black box on load, unhides on "Watch Now")
 *   - HLS.js adaptive streaming with bitrate capping & native fallback
 *   - Multi-Server Switcher, TV Series Season/Episode Selector, Trailer player
 *   - Pro keyboard shortcuts (Arrow keys, Space, M, F, Esc) with OSD badges
 *   - Continue Watching auto-resume & Watchlist toggle
 *   - Dark glassmorphic comments form with real-time API persistence
 */

import {
  fetchMoviesCatalog,
  getActiveCatalog,
  MOVIES_CATALOG,
  normalizeMovie,
  dedupeCastEntries,
  getLowResBackdrop,
  getLowResPoster,
  LOW_DATA_POSTER_PLACEHOLDER
} from './catalog.js';
import { initDataMode, isLowDataMode } from './data-mode.js';
import { initSearch } from './search.js';
import { validateCommentFields } from './validation.js';
import { enhanceAllGlassSelects } from './glass-select.js';
import { formatCountryWithFlags } from './countries.js';
import { computeStreamQualityInfo, formatAgeRatingLabel } from './taxonomy.js';
import { normalizeHomePageConfig, normalizeWelcomePopupConfig, formatWelcomeMessageHtml } from './homepage-defaults.js';

let hlsInstance = null;
let currentMovie = null;
let progressTimer = null;
let isSeeking = false;
let osdTimer = null;
let activeServerUrl = null;
let isPlayerActive = false;

const CW_KEY = 'cinehub_watch_progress';
const WL_KEY = 'cinehub_watchlist';
const COMMENTER_KEY = 'cinehub_commenter_info';

// Multi-port / Live Server fallback: if page is loaded outside port 5000, point API calls to localhost:5000
const API_BASE = (typeof window !== 'undefined' && (window.location.protocol === 'file:' || (window.location.port && window.location.port !== '5000')))
  ? 'http://localhost:5000'
  : '';

// ─── Utilities ────────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);

function formatTime(seconds) {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function formatDate(dateString) {
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return 'Recently';
    return d.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Recently';
  }
}

function showPlayerOsd(text) {
  const osd = $('player-osd');
  if (!osd) return;
  osd.textContent = text;
  osd.hidden = false;
  osd.classList.add('is-visible');
  clearTimeout(osdTimer);
  osdTimer = setTimeout(() => {
    osd.classList.remove('is-visible');
    setTimeout(() => {
      if (!osd.classList.contains('is-visible')) osd.hidden = true;
    }, 200);
  }, 650);
}

// ─── Watchlist & Watch Progress (localStorage) ──────────────────────────────
function getWatchProgress() {
  try { return JSON.parse(localStorage.getItem(CW_KEY) || '{}'); } catch { return {}; }
}

function saveWatchProgress(movieId, currentTime, duration) {
  if (!movieId || !duration || duration < 1) return;
  const all = getWatchProgress();
  all[movieId] = { movieId, currentTime, duration, updatedAt: Date.now() };
  localStorage.setItem(CW_KEY, JSON.stringify(all));
}

function getMovieProgress(movieId) {
  return getWatchProgress()[movieId] || null;
}

function getWatchlist() {
  try { return JSON.parse(localStorage.getItem(WL_KEY) || '[]'); } catch { return []; }
}

function isInWatchlist(movieId) {
  return getWatchlist().includes(movieId);
}

function toggleWatchlist(movieId) {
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

function syncCardWatchlistButtons() {
  document.querySelectorAll('.card-watchlist-btn[data-watchlist-id], .search-item__watchlist-btn[data-watchlist-id]').forEach((btn) => {
    const id = btn.dataset.watchlistId;
    if (!id) return;
    const inList = isInWatchlist(id);
    btn.classList.toggle('is-in-watchlist', inList);
    btn.setAttribute('aria-pressed', inList ? 'true' : 'false');
    const title = btn.dataset.movieTitle || 'title';
    btn.setAttribute('aria-label', inList ? `Remove ${title} from watchlist` : `Add ${title} to watchlist`);
    btn.title = inList ? 'In Watchlist' : 'Add to Watchlist';
  });
}

function updateWatchlistBtn(movieId) {
  const btn = $('watchlist-toggle-btn');
  if (!btn) return;
  const inList = isInWatchlist(movieId);
  btn.textContent = inList ? '♥ In Watchlist' : '♡ Add to Watchlist';
  btn.classList.toggle('btn--primary', inList);
  btn.classList.toggle('btn--glass', !inList);
}

// ─── Subtitles / CC ──────────────────────────────────────────────────────────
function applySubtitles(video, subtitles) {
  Array.from(video.querySelectorAll('track')).forEach((t) => t.remove());
  if (!Array.isArray(subtitles) || !subtitles.length) return;

  subtitles.forEach((sub, i) => {
    if (!sub.url) return;
    const track = document.createElement('track');
    track.kind = 'subtitles';
    track.src = sub.url;
    track.srclang = sub.lang || 'en';
    track.label = sub.label || 'English';
    if (i === 0) track.default = true;
    video.appendChild(track);
  });
}

function setupCCButton(video) {
  const ccBtn = $('ctrl-cc-btn');
  if (!ccBtn) return;

  const tracks = video.textTracks;
  let ccOn = false;

  ccBtn.onclick = () => {
    ccOn = !ccOn;
    ccBtn.classList.toggle('is-active', ccOn);
    ccBtn.setAttribute('aria-pressed', String(ccOn));
    for (let i = 0; i < tracks.length; i++) {
      tracks[i].mode = ccOn ? 'showing' : 'hidden';
    }
    showPlayerOsd(ccOn ? 'CC On' : 'CC Off');
  };
}

// ─── Quality Selector ────────────────────────────────────────────────────────
function populateQualitySelector(levels) {
  const select = $('quality-selector');
  if (!select) return;
  select.innerHTML = '<option value="-1">Quality: Auto (HLS)</option>';
  if (!levels || !levels.length) return;
  levels.forEach((level, idx) => {
    const opt = document.createElement('option');
    opt.value = idx;
    opt.textContent = level.height ? `${level.height}p` : `${Math.round(level.bitrate / 1000)}k`;
    select.appendChild(opt);
  });
}

// ─── HLS.js Adaptive Bitrate Engine ──────────────────────────────────────────
function startHls(videoUrl, resumeTime = 0) {
  const video = $('hls-player');
  const overlay = $('player-center-overlay');
  const streamStatus = $('stream-status');
  if (!video || !videoUrl) return;

  if (overlay) overlay.hidden = false;

  if (hlsInstance) {
    try { hlsInstance.destroy(); } catch {}
    hlsInstance = null;
  }

  const isLow = isLowDataMode();

  if (typeof Hls !== 'undefined' && Hls.isSupported()) {
    hlsInstance = new Hls({
      startLevel: isLow ? 0 : -1,
      capLevelToPlayerSize: true,
      autoStartLoad: true,
      maxBufferLength: isLow ? 10 : 30,
    });

    hlsInstance.loadSource(videoUrl);
    hlsInstance.attachMedia(video);

    hlsInstance.on(Hls.Events.MANIFEST_PARSED, (event, data) => {
      if (streamStatus) streamStatus.textContent = isLow ? '360p (Low Data)' : 'Auto (HLS)';
      populateQualitySelector(data.levels || []);
      if (resumeTime > 0) video.currentTime = resumeTime;
      video.play().catch(() => {});
      if (overlay) overlay.hidden = true;
    });

    hlsInstance.on(Hls.Events.LEVEL_SWITCHED, (event, data) => {
      const level = hlsInstance.levels[data.level];
      if (level && streamStatus && !isLow) {
        streamStatus.textContent = level.height ? `${level.height}p` : 'HLS';
      }
    });

    hlsInstance.on(Hls.Events.ERROR, (event, data) => {
      if (data.fatal) {
        switch (data.type) {
          case Hls.ErrorTypes.NETWORK_ERROR:
            hlsInstance.startLoad();
            break;
          case Hls.ErrorTypes.MEDIA_ERROR:
            hlsInstance.recoverMediaError();
            break;
          default:
            hlsInstance.destroy();
            video.src = videoUrl;
            if (resumeTime > 0) video.currentTime = resumeTime;
            video.play().catch(() => {});
            break;
        }
      }
    });

    // Quality selector event
    const select = $('quality-selector');
    if (select) {
      select.onchange = () => {
        const val = parseInt(select.value, 10);
        if (hlsInstance) {
          hlsInstance.currentLevel = val;
          const label = val === -1 ? 'Auto (HLS)' : `${hlsInstance.levels[val]?.height || ''}p`;
          showPlayerOsd(`Quality: ${label}`);
        }
      };
    }
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    // Native Apple HLS (Safari iOS/macOS)
    video.src = videoUrl;
    video.addEventListener('loadedmetadata', () => {
      if (resumeTime > 0) video.currentTime = resumeTime;
      video.play().catch(() => {});
      if (overlay) overlay.hidden = true;
    });
  } else {
    // MP4/direct fallback
    video.src = videoUrl;
    if (resumeTime > 0) video.currentTime = resumeTime;
    video.play().catch(() => {});
    if (overlay) overlay.hidden = true;
  }
}

// ─── Play-on-Demand Video Player Activation ─────────────────────────────────
function openPlayer(resumeTime = 0) {
  const playerSection = $('player-section');
  const video = $('hls-player');
  if (!playerSection || !currentMovie) return;

  isPlayerActive = true;
  playerSection.hidden = false;

  // Set top bar title
  const heading = $('player-movie-heading');
  if (heading) heading.textContent = currentMovie.title;

  // Scroll smoothly to the player
  playerSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

  // Stream selected server or default hlsUrl
  const streamUrl = activeServerUrl || currentMovie.hlsUrl;
  startHls(streamUrl, resumeTime);

  // Focus video for keyboard shortcuts
  video?.focus();
}

function closePlayer() {
  const playerSection = $('player-section');
  const video = $('hls-player');
  const heroSection = $('movie-hero');

  isPlayerActive = false;

  if (video) {
    if (!video.paused) video.pause();
    if (currentMovie && video.currentTime > 2) {
      saveWatchProgress(currentMovie.id || currentMovie._id, video.currentTime, video.duration);
      updateWatchButtonText(currentMovie);
    }
  }

  // Close trailer if open
  const trailerWrap = $('trailer-embed-container');
  const trailerIframe = $('trailer-iframe');
  const trailerToggleBtn = $('trailer-toggle-btn');
  const viewport = $('player-viewport');
  if (trailerWrap && trailerIframe) {
    trailerIframe.src = '';
    trailerWrap.hidden = true;
    if (viewport) viewport.hidden = false;
    if (trailerToggleBtn) {
      trailerToggleBtn.classList.remove('is-active');
      const span = trailerToggleBtn.querySelector('span');
      if (span) span.textContent = 'Trailer';
    }
  }

  if (playerSection) playerSection.hidden = true;

  // Scroll back to hero overview
  if (heroSection) heroSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function updateWatchButtonText(movie) {
  const textSpan = $('hero-watch-btn-text');
  if (!textSpan || !movie) return;

  const prog = getMovieProgress(movie.id || movie._id);
  if (prog && prog.currentTime > 15 && prog.duration && prog.currentTime < prog.duration - 30) {
    textSpan.textContent = `Resume (${formatTime(prog.currentTime)})`;
  } else {
    textSpan.textContent = 'Watch Now';
  }
}

// ─── Multi-Server Switcher ──────────────────────────────────────────────────
function buildServerSwitcher(movie) {
  const container = $('server-switcher');
  if (!container) return;

  const servers = Array.isArray(movie.servers) && movie.servers.length ? movie.servers : [
    { name: 'Server 1 (Primary HLS)', url: movie.hlsUrl, type: 'hls' }
  ];

  if (servers.length <= 1) {
    container.hidden = true;
    activeServerUrl = servers[0]?.url || movie.hlsUrl;
    return;
  }

  container.hidden = false;
  container.innerHTML = `
    <div class="server-label">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect>
        <rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect>
        <line x1="6" y1="6" x2="6.01" y2="6"></line>
        <line x1="6" y1="18" x2="6.01" y2="18"></line>
      </svg>
      <span>Select Streaming Server:</span>
    </div>
    <div class="server-chips" role="radiogroup">
      ${servers.map((s, idx) => `
        <button 
          type="button" 
          class="server-chip ${idx === 0 ? 'is-active' : ''}" 
          data-url="${s.url}" 
          role="radio" 
          aria-checked="${idx === 0 ? 'true' : 'false'}"
        >
          <span class="server-chip__dot"></span>
          <span>${s.name}</span>
        </button>
      `).join('')}
    </div>
  `;

  activeServerUrl = servers[0]?.url || movie.hlsUrl;

  container.querySelectorAll('.server-chip').forEach((btn) => {
    btn.onclick = () => {
      container.querySelectorAll('.server-chip').forEach((b) => {
        b.classList.remove('is-active');
        b.setAttribute('aria-checked', 'false');
      });
      btn.classList.add('is-active');
      btn.setAttribute('aria-checked', 'true');

      activeServerUrl = btn.dataset.url;
      const video = $('hls-player');
      const curTime = video ? video.currentTime : 0;
      startHls(activeServerUrl, curTime);
      showPlayerOsd(`Switched: ${btn.textContent.trim()}`);
    };
  });
}

// ─── TV Series Season & Episode Selector ────────────────────────────────────
function renderEpisodeSelector(movie) {
  const container = $('episode-selector');
  const tabsWrap = $('season-tabs');
  const gridWrap = $('episode-grid');
  if (!container || !tabsWrap || !gridWrap) return;

  const isSeries = movie.contentType === 'series';
  const episodes = Array.isArray(movie.episodes) ? movie.episodes : [];

  if (!isSeries || !episodes.length) {
    container.hidden = true;
    return;
  }

  container.hidden = false;

  // Group by season
  const seasons = {};
  episodes.forEach((ep) => {
    const s = ep.season || 1;
    if (!seasons[s]) seasons[s] = [];
    seasons[s].push(ep);
  });

  const seasonKeys = Object.keys(seasons).sort((a, b) => Number(a) - Number(b));
  let activeSeason = seasonKeys[0] || '1';

  function renderGrid(sNum) {
    const eps = seasons[sNum] || [];
    gridWrap.innerHTML = eps.map((ep, idx) => `
      <button 
        type="button" 
        class="episode-btn ${idx === 0 ? 'is-active' : ''}" 
        data-url="${ep.hlsUrl || ep.videoUrl || movie.hlsUrl}" 
        data-title="S${ep.season || 1}:E${ep.episodeNumber || idx + 1} - ${ep.title || 'Episode ' + (idx + 1)}"
      >
        <span class="ep-num">E${ep.episodeNumber || idx + 1}</span>
        <span class="ep-title">${ep.title || 'Episode ' + (idx + 1)}</span>
        <span class="ep-dur">${ep.duration || ''}</span>
      </button>
    `).join('');

    gridWrap.querySelectorAll('.episode-btn').forEach((btn) => {
      btn.onclick = () => {
        gridWrap.querySelectorAll('.episode-btn').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        const url = btn.dataset.url;
        activeServerUrl = url;

        // Open player if closed
        openPlayer(0);
        startHls(url, 0);

        const heading = $('player-movie-heading');
        if (heading) heading.textContent = `${movie.title} • ${btn.dataset.title}`;
        showPlayerOsd(btn.dataset.title);
      };
    });
  }

  tabsWrap.innerHTML = seasonKeys.map((s, idx) => `
    <button type="button" class="season-tab ${idx === 0 ? 'is-active' : ''}" data-season="${s}">
      Season ${s}
    </button>
  `).join('');

  tabsWrap.querySelectorAll('.season-tab').forEach((tab) => {
    tab.onclick = () => {
      tabsWrap.querySelectorAll('.season-tab').forEach((t) => t.classList.remove('is-active'));
      tab.classList.add('is-active');
      activeSeason = tab.dataset.season;
      renderGrid(activeSeason);
    };
  });

  renderGrid(activeSeason);
}

// ─── Trailer Player ─────────────────────────────────────────────────────────
function setupTrailer(movie) {
  const heroTrailerBtn = $('hero-trailer-btn');
  const toggleBtn = $('trailer-toggle-btn');
  const trailerWrap = $('trailer-embed-container');
  const trailerIframe = $('trailer-iframe');
  const videoViewport = $('player-viewport');
  const video = $('hls-player');

  const trailerUrl = movie.trailerUrl?.trim();

  if (!trailerUrl) {
    if (heroTrailerBtn) heroTrailerBtn.hidden = true;
    if (toggleBtn) toggleBtn.hidden = true;
    if (trailerWrap) trailerWrap.hidden = true;
    return;
  }

  // Convert YouTube link to embed link
  let embedUrl = '';
  const match = trailerUrl.match(/(?:youtube(?:-nocookie)?\.com\/(?:[^\/\n\s]+\/\S+\/|(?:v|e(?:mbed)?|shorts)\/|\S*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i) || trailerUrl.match(/^([a-zA-Z0-9_-]{11})$/);
  if (match && match[1]) {
    embedUrl = `https://www.youtube.com/embed/${match[1]}?autoplay=1&playsinline=1&rel=0`;
  } else {
    embedUrl = trailerUrl;
  }

  if (heroTrailerBtn) {
    heroTrailerBtn.hidden = false;
    heroTrailerBtn.onclick = () => {
      openPlayer(0);
      activateTrailerMode();
    };
  }

  if (toggleBtn) {
    toggleBtn.hidden = false;
    toggleBtn.onclick = () => {
      if (trailerWrap && !trailerWrap.hidden) {
        deactivateTrailerMode();
      } else {
        activateTrailerMode();
      }
    };
  }

  function activateTrailerMode() {
    if (video) video.pause();
    if (trailerIframe) trailerIframe.src = embedUrl;
    if (trailerWrap) trailerWrap.hidden = false;
    if (videoViewport) videoViewport.hidden = true;
    if (toggleBtn) {
      toggleBtn.classList.add('is-active');
      const span = toggleBtn.querySelector('span');
      if (span) span.textContent = 'Back to Stream';
    }
    showPlayerOsd('Trailer Playing');
  }

  function deactivateTrailerMode() {
    if (trailerIframe) trailerIframe.src = '';
    if (trailerWrap) trailerWrap.hidden = true;
    if (videoViewport) videoViewport.hidden = false;
    if (toggleBtn) {
      toggleBtn.classList.remove('is-active');
      const span = toggleBtn.querySelector('span');
      if (span) span.textContent = 'Trailer';
    }
    if (video) video.play().catch(() => {});
  }
}

// ─── Controls & Keyboard Shortcuts ───────────────────────────────────────────
function setupPlayerControls() {
  const video = $('hls-player');
  const playBtn = $('ctrl-play-btn');
  const seekBar = $('player-seek');
  const timeCurrent = $('time-current');
  const timeDuration = $('time-duration');
  const volumeSlider = $('volume-slider');
  const muteBtn = $('ctrl-mute-btn');
  const fullscreenBtn = $('ctrl-fullscreen-btn');
  const viewport = $('player-viewport');
  const playerCloseBtn = $('player-close-btn');

  if (playerCloseBtn) {
    playerCloseBtn.onclick = () => closePlayer();
  }

  if (!video) return;

  const togglePlay = () => {
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  if (playBtn) playBtn.onclick = togglePlay;
  video.addEventListener('click', togglePlay);
  video.addEventListener('play', () => updatePlayPauseUI(true));
  video.addEventListener('pause', () => updatePlayPauseUI(false));

  video.addEventListener('timeupdate', () => {
    if (!isSeeking && seekBar && video.duration) {
      seekBar.value = (video.currentTime / video.duration) * 100;
      if (timeCurrent) timeCurrent.textContent = formatTime(video.currentTime);
      if (timeDuration) timeDuration.textContent = formatTime(video.duration);
    }
  });

  if (seekBar) {
    seekBar.addEventListener('input', () => {
      isSeeking = true;
      if (video.duration && timeCurrent) {
        timeCurrent.textContent = formatTime((seekBar.value / 100) * video.duration);
      }
    });
    seekBar.addEventListener('change', () => {
      if (video.duration) {
        video.currentTime = (seekBar.value / 100) * video.duration;
      }
      isSeeking = false;
    });
  }

  if (volumeSlider) {
    volumeSlider.addEventListener('input', () => {
      video.volume = parseFloat(volumeSlider.value);
      video.muted = video.volume === 0;
    });
  }

  if (muteBtn) {
    muteBtn.onclick = () => {
      video.muted = !video.muted;
      if (volumeSlider) volumeSlider.value = video.muted ? 0 : video.volume;
      showPlayerOsd(video.muted ? 'Muted' : `Volume ${Math.round(video.volume * 100)}%`);
    };
  }

  if (fullscreenBtn) {
    fullscreenBtn.onclick = () => {
      if (!document.fullscreenElement) {
        (viewport || video).requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }

  setupCCButton(video);

  // Periodic watch progress saver
  clearInterval(progressTimer);
  progressTimer = setInterval(() => {
    if (isPlayerActive && video && !video.paused && currentMovie && video.currentTime > 5) {
      saveWatchProgress(currentMovie.id || currentMovie._id, video.currentTime, video.duration);
    }
  }, 5000);

  // Pro Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    // Only capture shortcuts when player is visible and not inside form inputs
    if (!isPlayerActive) return;
    const activeTag = document.activeElement?.tagName?.toLowerCase();
    if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') return;

    switch (e.code) {
      case 'Space':
      case 'KeyK':
        e.preventDefault();
        togglePlay();
        showPlayerOsd(video.paused ? 'Paused' : 'Playing');
        break;
      case 'ArrowLeft':
        e.preventDefault();
        video.currentTime = Math.max(0, video.currentTime - 10);
        showPlayerOsd('◀◀ -10s');
        break;
      case 'ArrowRight':
        e.preventDefault();
        video.currentTime = Math.min(video.duration || 99999, video.currentTime + 10);
        showPlayerOsd('▶▶ +10s');
        break;
      case 'ArrowUp':
        e.preventDefault();
        video.volume = Math.min(1, video.volume + 0.1);
        if (volumeSlider) volumeSlider.value = video.volume;
        showPlayerOsd(`Volume: ${Math.round(video.volume * 100)}%`);
        break;
      case 'ArrowDown':
        e.preventDefault();
        video.volume = Math.max(0, video.volume - 0.1);
        if (volumeSlider) volumeSlider.value = video.volume;
        showPlayerOsd(`Volume: ${Math.round(video.volume * 100)}%`);
        break;
      case 'KeyM':
        e.preventDefault();
        video.muted = !video.muted;
        showPlayerOsd(video.muted ? 'Muted' : 'Unmuted');
        break;
      case 'KeyF':
        e.preventDefault();
        fullscreenBtn?.click();
        break;
      case 'Escape':
        e.preventDefault();
        closePlayer();
        break;
    }
  });
}

function updatePlayPauseUI(isPlaying) {
  const playIcon = $('icon-play');
  const pauseIcon = $('icon-pause');
  if (playIcon) playIcon.hidden = isPlaying;
  if (pauseIcon) pauseIcon.hidden = !isPlaying;
}

// ─── Details & Metadata Renderer ─────────────────────────────────────────────
function renderMovieDetails(movie) {
  const isSeries = movie.contentType === 'series';

  // Breadcrumb
  if ($('bc-category')) $('bc-category').textContent = isSeries ? 'TV Series' : 'Movies';
  if ($('bc-title')) $('bc-title').textContent = movie.title || '';

  // Page Title
  document.title = `${movie.title} — Cinehub Stream`;

  // Hero Backdrop & Poster (Low-Data aware)
  const low = isLowDataMode();
  const backdropImg = $('hero-backdrop-img') || $('movie-hero-backdrop');
  const posterImg = $('movie-poster');

  const highBackdrop = movie.backdropUrl || '';
  const lowBackdrop = movie.backdropLow || getLowResBackdrop(highBackdrop);
  const backdropSrc = low ? lowBackdrop : highBackdrop;
  const posterNormal = movie.posterNormal || LOW_DATA_POSTER_PLACEHOLDER;
  const posterLow = movie.posterLow || getLowResPoster(movie.posterNormal, movie.posterLow);
  const posterSrc = low ? posterLow : posterNormal;

  if (backdropImg) {
    backdropImg.src = backdropSrc || '';
    backdropImg.setAttribute('data-src-normal', highBackdrop || '');
    backdropImg.setAttribute('data-src-low', lowBackdrop || '');
    backdropImg.style.objectPosition = movie.backdropPosition || 'center 20%';
    backdropImg.style.transform = movie.backdropFlip ? 'scaleX(-1)' : '';
    backdropImg.alt = `${movie.title} Backdrop`;
  }
  if (posterImg) {
    posterImg.src = posterSrc || '';
    posterImg.setAttribute('data-src-normal', posterNormal);
    posterImg.setAttribute('data-src-low', posterLow);
    posterImg.alt = `${movie.title} Poster`;
  }

  // Badges & Metadata (Completely hide missing/empty fields)
  const typeBadge = $('badge-content-type');
  if (typeBadge) {
    if (isSeries) {
      typeBadge.textContent = 'TV SERIES';
      typeBadge.hidden = false;
    } else if (movie.isFeatured) {
      typeBadge.textContent = 'FEATURED';
      typeBadge.hidden = false;
    } else {
      typeBadge.hidden = true;
    }
  }

  const certBadge = $('movie-certification');
  if (certBadge) {
    const rawAge = (movie.audienceRating && String(movie.audienceRating).trim())
      || (movie.certification && String(movie.certification).trim())
      || '';
    const formattedAge = formatAgeRatingLabel(rawAge);
    if (formattedAge) {
      certBadge.textContent = formattedAge;
      certBadge.hidden = false;
    } else {
      certBadge.hidden = true;
    }
  }

  const qualityBadge = $('movie-quality');
  if (qualityBadge) {
    const qMeta = computeStreamQualityInfo(movie);
    if (qMeta.detailBadge) {
      qualityBadge.textContent = qMeta.detailBadge;
      qualityBadge.hidden = false;
    } else {
      qualityBadge.hidden = true;
    }
  }

  const ratingBadge = $('movie-rating');
  if (ratingBadge) {
    const r = movie.rating && String(movie.rating).trim();
    if (r && !['NR', 'N/A', '0'].includes(r.toUpperCase())) {
      ratingBadge.textContent = `★ IMDB ${r}`;
      ratingBadge.hidden = false;
    } else {
      ratingBadge.hidden = true;
    }
  }

  const votesBadge = $('movie-imdb-votes');
  if (votesBadge) {
    if (movie.imdbVotes && String(movie.imdbVotes).trim()) {
      votesBadge.textContent = `${movie.imdbVotes.trim()} votes`;
      votesBadge.hidden = false;
    } else {
      votesBadge.hidden = true;
    }
  }

  const yearBadge = $('movie-year');
  if (yearBadge) {
    if (movie.year && String(movie.year).trim() && String(movie.year).trim() !== '0') {
      yearBadge.textContent = String(movie.year).trim();
      yearBadge.hidden = false;
    } else {
      yearBadge.hidden = true;
    }
  }

  const durationBadge = $('movie-duration');
  if (durationBadge) {
    if (movie.duration && movie.duration.trim() && movie.duration.toUpperCase() !== 'N/A') {
      durationBadge.textContent = movie.duration.trim();
      durationBadge.hidden = false;
    } else {
      durationBadge.hidden = true;
    }
  }

  const viewsBadge = $('movie-views');
  if (viewsBadge) {
    const v = Number(movie.views || 0);
    if (v > 0) {
      viewsBadge.textContent = `👁️ ${v.toLocaleString()} plays`;
      viewsBadge.hidden = false;
    } else {
      viewsBadge.hidden = true;
    }
  }

  // Title & Original Title
  if ($('movie-title')) $('movie-title').textContent = movie.title || 'Movie Title';
  const origTitleEl = $('movie-original-title');
  if (origTitleEl) {
    const ot = movie.originalTitle && movie.originalTitle.trim();
    if (ot && ot.toLowerCase() !== (movie.title || '').trim().toLowerCase()) {
      origTitleEl.textContent = `Original: ${ot}`;
      origTitleEl.hidden = false;
    } else {
      origTitleEl.textContent = '';
      origTitleEl.hidden = true;
    }
  }

  // Hero Synopsis Teaser with inline See more... / See less toggle
  const synopsisTeaser = $('movie-synopsis-teaser');
  if (synopsisTeaser) {
    const fullText = movie.synopsis && movie.synopsis.trim() ? movie.synopsis.trim() : '';
    if (fullText) {
      const TEASER_LIMIT = 175;
      const renderSynopsis = (expanded) => {
        synopsisTeaser.innerHTML = '';
        if (fullText.length <= TEASER_LIMIT || expanded) {
          synopsisTeaser.appendChild(document.createTextNode(fullText));
          if (fullText.length > TEASER_LIMIT) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'synopsis-toggle-btn';
            btn.textContent = ' See less';
            btn.addEventListener('click', () => renderSynopsis(false));
            synopsisTeaser.appendChild(btn);
          }
        } else {
          let cut = fullText.slice(0, TEASER_LIMIT);
          const lastSpace = cut.lastIndexOf(' ');
          if (lastSpace > 120) cut = cut.slice(0, lastSpace);
          synopsisTeaser.appendChild(document.createTextNode(`${cut}... `));
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'synopsis-toggle-btn';
          btn.textContent = 'See more...';
          btn.addEventListener('click', () => renderSynopsis(true));
          synopsisTeaser.appendChild(btn);
        }
      };
      renderSynopsis(false);
      synopsisTeaser.hidden = false;
    } else {
      synopsisTeaser.innerHTML = '';
      synopsisTeaser.hidden = true;
    }
  }

  // Genres
  const genresWrap = $('movie-genres');
  if (genresWrap) {
    const genres = Array.isArray(movie.genres) ? movie.genres.filter((g) => g && g.trim()) : [];
    if (genres.length) {
      genresWrap.innerHTML = genres.map((g) => `<span class="badge badge--meta">${g}</span>`).join('');
      genresWrap.hidden = false;
    } else {
      genresWrap.innerHTML = '';
      genresWrap.hidden = true;
    }
  }

  // Watchlist Button
  updateWatchlistBtn(movie.id || movie._id);
  $('watchlist-toggle-btn').onclick = () => {
    toggleWatchlist(movie.id || movie._id);
    updateWatchlistBtn(movie.id || movie._id);
  };

  // Watch Now Button
  updateWatchButtonText(movie);
  const heroWatchBtn = $('hero-watch-btn');
  if (heroWatchBtn) {
    heroWatchBtn.onclick = () => {
      const prog = getMovieProgress(movie.id || movie._id);
      const resumeTime = (prog && prog.currentTime > 15 && prog.duration && prog.currentTime < prog.duration - 30)
        ? prog.currentTime
        : 0;
      openPlayer(resumeTime);
    };
  }

  // Specs Bento Card: Director, Writers, Producers, Country, Language, Release Date, Subtitles
  const dirItem = $('spec-director-item') || $('movie-director')?.closest('.spec-item');
  const dirVal = $('movie-director');
  const hasDirector = Boolean(movie.director && movie.director.trim() && movie.director.toUpperCase() !== 'N/A');
  if (dirItem && dirVal) {
    if (hasDirector) {
      const dirs = movie.director.split(',').map((d) => d.trim()).filter(Boolean);
      dirVal.innerHTML = dirs.map((d) => `<span class="clickable-person" data-person="${d}">${d}</span>`).join(', ');
      dirItem.hidden = false;
    } else {
      dirVal.innerHTML = '';
      dirItem.hidden = true;
    }
  }

  const writersItem = $('spec-writers-item');
  const writersVal = $('movie-writers');
  const writersList = Array.isArray(movie.writers) ? movie.writers.filter((w) => w && String(w).trim()) : [];
  if (writersItem && writersVal) {
    if (writersList.length) {
      writersVal.innerHTML = writersList.map((w) => `<span class="clickable-person" data-person="${w}">${w}</span>`).join(', ');
      writersItem.hidden = false;
    } else {
      writersVal.innerHTML = '';
      writersItem.hidden = true;
    }
  }

  const producersItem = $('spec-producers-item');
  const producersVal = $('movie-producers');
  const producersList = Array.isArray(movie.producers) ? movie.producers.filter((p) => p && String(p).trim()) : [];
  if (producersItem && producersVal) {
    if (producersList.length) {
      producersVal.innerHTML = producersList.map((p) => `<span class="clickable-person" data-person="${p}">${p}</span>`).join(', ');
      producersItem.hidden = false;
    } else {
      producersVal.innerHTML = '';
      producersItem.hidden = true;
    }
  }

  const countryItem = $('spec-country-item') || $('movie-country')?.closest('.spec-item');
  const countryVal = $('movie-country');
  const hasCountry = Boolean(movie.country && movie.country.trim() && movie.country.toUpperCase() !== 'N/A');
  if (countryItem && countryVal) {
    if (hasCountry) {
      countryVal.textContent = formatCountryWithFlags(movie.country) || movie.country.trim();
      countryItem.hidden = false;
    } else {
      countryVal.textContent = '';
      countryItem.hidden = true;
    }
  }

  const langItem = $('spec-language-item') || $('movie-language')?.closest('.spec-item');
  const langVal = $('movie-language');
  const hasLanguage = Boolean(movie.language && movie.language.trim() && movie.language.toUpperCase() !== 'N/A');
  if (langItem && langVal) {
    if (hasLanguage) {
      langVal.textContent = movie.language.trim();
      langItem.hidden = false;
    } else {
      langVal.textContent = '';
      langItem.hidden = true;
    }
  }

  const releaseDateItem = $('spec-release-date-item');
  const releaseDateVal = $('movie-release-date');
  const hasReleaseDate = Boolean(movie.releaseDate && movie.releaseDate.trim());
  if (releaseDateItem && releaseDateVal) {
    if (hasReleaseDate) {
      releaseDateVal.textContent = movie.releaseDate.trim();
      releaseDateItem.hidden = false;
    } else {
      releaseDateVal.textContent = '';
      releaseDateItem.hidden = true;
    }
  }

  const subCreditItem = $('spec-subtitle-item') || $('movie-subtitle-author')?.closest('.spec-item');
  const subCreditVal = $('movie-subtitle-author');
  const hasSubtitle = Boolean(movie.subtitleAuthor && movie.subtitleAuthor.trim() && movie.subtitleAuthor.toUpperCase() !== 'N/A');
  if (subCreditItem && subCreditVal) {
    if (hasSubtitle) {
      subCreditVal.textContent = movie.subtitleAuthor.trim();
      subCreditItem.hidden = false;
    } else {
      subCreditVal.textContent = '';
      subCreditItem.hidden = true;
    }
  }

  // Hide the entire specs bento card if no specs are populated
  const specsCard = $('bento-specs-card') || dirItem?.closest('.bento-card');
  if (specsCard) {
    specsCard.hidden = !(hasDirector || writersList.length || producersList.length || hasCountry || hasLanguage || hasReleaseDate || hasSubtitle);
  }

  // Cast Portrait Cards & Bento Card (Deduplicated by actor, combined characters)
  const castContainer = $('movie-cast');
  const castCard = $('bento-cast-card') || castContainer?.closest('.bento-card');
  if (castContainer) {
    const castList = dedupeCastEntries(movie.cast);
    if (castList.length) {
      const isLow = isLowDataMode();
      castContainer.innerHTML = '';
      const carousel = document.createElement('div');
      carousel.className = 'cast-carousel';
      carousel.setAttribute('role', 'region');
      carousel.setAttribute('aria-label', 'Cast portrait carousel');

      castList.forEach((c) => {
        const name = typeof c === 'object' && c !== null ? String(c.name || '').trim() : String(c).trim();
        const character = typeof c === 'object' && c !== null && c.character ? String(c.character).trim() : '';
        const initial = name.charAt(0).toUpperCase() || '?';
        const rawPhoto = typeof c === 'object' && c !== null && c.profileUrl ? String(c.profileUrl).trim() : '';
        const photoUrl = isLow && rawPhoto ? getLowResPoster(rawPhoto) : rawPhoto;

        const cardBtn = document.createElement('button');
        cardBtn.type = 'button';
        cardBtn.className = 'cast-portrait-card';
        cardBtn.dataset.person = name;
        cardBtn.title = character ? `${name} as ${character}` : `View ${name}`;

        const media = document.createElement('div');
        media.className = 'cast-portrait-card__media';

        const fallback = document.createElement('div');
        fallback.className = 'cast-portrait-card__fallback';
        fallback.setAttribute('aria-hidden', 'true');
        fallback.textContent = initial;

        if (photoUrl) {
          const img = document.createElement('img');
          img.className = 'cast-portrait-card__photo';
          img.src = photoUrl;
          img.setAttribute('data-src-normal', rawPhoto);
          img.setAttribute('data-src-low', getLowResPoster(rawPhoto));
          img.alt = name;
          img.loading = 'lazy';
          fallback.style.display = 'none';
          img.onerror = () => {
            img.style.display = 'none';
            fallback.style.display = 'flex';
          };
          media.append(img, fallback);
        } else {
          media.appendChild(fallback);
        }

        const info = document.createElement('div');
        info.className = 'cast-portrait-card__info';

        const nameEl = document.createElement('div');
        nameEl.className = 'cast-portrait-card__name';
        nameEl.textContent = name;
        info.appendChild(nameEl);

        if (character) {
          const charEl = document.createElement('div');
          charEl.className = 'cast-portrait-card__character';
          charEl.textContent = character;
          info.appendChild(charEl);
        }

        cardBtn.append(media, info);
        cardBtn.addEventListener('click', () => navigateToPerson(name));
        carousel.appendChild(cardBtn);
      });

      castContainer.appendChild(carousel);
      enableModernRailScrolling(carousel);
      if (castCard) castCard.hidden = false;
    } else {
      castContainer.innerHTML = '';
      if (castCard) castCard.hidden = true;
    }
  }

  // Wire all clickable person elements in specs table to Person View
  document.querySelectorAll('.clickable-person').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const person = el.dataset.person;
      if (person) navigateToPerson(person);
    });
  });
}

// ─── Download Links Section ──────────────────────────────────────────────────
function renderDownloadLinks(movie) {
  const section = $('download-section');
  const list = $('download-links-list');
  const heroJumpBtn = $('hero-download-jump-btn');
  if (!section || !list) return;

  const downloads = Array.isArray(movie.downloads) ? movie.downloads.filter((d) => d && d.url) : [];
  if (!downloads.length) {
    section.hidden = true;
    if (heroJumpBtn) heroJumpBtn.hidden = true;
    return;
  }

  section.hidden = false;
  if (heroJumpBtn) {
    heroJumpBtn.hidden = false;
    heroJumpBtn.onclick = () => {
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  }

  list.innerHTML = downloads.map((d) => `
    <div class="download-card">
      <div class="dl-info">
        <div class="dl-badge-wrap">
          <span class="dl-quality">${d.quality || '1080p'}</span>
          <span class="dl-size">${d.size || 'Direct'}</span>
        </div>
        <span class="dl-filename">${d.format || 'MP4'} • High Speed</span>
      </div>
      <a href="${d.url}" class="btn-download-action" target="_blank" rel="noopener noreferrer" download>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="7 10 12 15 17 10"></polyline>
          <line x1="12" y1="15" x2="12" y2="3"></line>
        </svg>
        <span>Download</span>
      </a>
    </div>
  `).join('');
}

// ─── Smart Recommendations Engine (Phase 9 Milestone G2) ───────────────────
function getSmartRecommendations(movie, catalog, maxCount = 10) {
  if (!movie || !Array.isArray(catalog)) return [];
  const currentId = String(movie.id || movie._id || '').toLowerCase();
  const currentTitle = String(movie.title || '').toLowerCase();

  const similarTargets = (Array.isArray(movie.similarTitles) ? movie.similarTitles : [])
    .map((s) => String(s || '').trim().toLowerCase())
    .filter(Boolean);

  const myKeywords = (Array.isArray(movie.keywords) ? movie.keywords : [])
    .map((k) => String(k || '').trim().toLowerCase())
    .filter(Boolean);

  const myGenres = (Array.isArray(movie.genres) ? movie.genres : [])
    .map((g) => String(g || '').trim().toLowerCase())
    .filter(Boolean);

  const myCastNames = (Array.isArray(movie.cast) ? movie.cast : [])
    .map((c) => (typeof c === 'object' && c !== null ? c.name : c))
    .map((n) => String(n || '').trim().toLowerCase())
    .filter(Boolean);

  const myDirector = String(movie.director || '').toLowerCase().trim();
  const myType = movie.contentType || 'movie';

  const scored = [];

  for (const m of catalog) {
    const mId = String(m.id || m._id || '').toLowerCase();
    const mTitle = String(m.title || '').toLowerCase();
    if (mId === currentId || mTitle === currentTitle) continue;

    let score = 0;

    // 1. Similar titles priority match (+50)
    if (similarTargets.some((sim) => mTitle.includes(sim) || sim.includes(mTitle))) {
      score += 50;
    }

    // 2. Keyword overlap (+8 each)
    const mKeywords = (Array.isArray(m.keywords) ? m.keywords : [])
      .map((k) => String(k || '').trim().toLowerCase());
    myKeywords.forEach((k) => {
      if (mKeywords.includes(k)) score += 8;
    });

    // 3. Genre overlap (+6 each)
    const mGenres = (Array.isArray(m.genres) ? m.genres : [])
      .map((g) => String(g || '').trim().toLowerCase());
    myGenres.forEach((g) => {
      if (mGenres.includes(g)) score += 6;
    });

    // 4. Director match (+12)
    if (myDirector && m.director && m.director.toLowerCase().includes(myDirector)) {
      score += 12;
    }

    // 5. Cast overlap (+5 each)
    const mCastNames = (Array.isArray(m.cast) ? m.cast : [])
      .map((c) => (typeof c === 'object' && c !== null ? c.name : c))
      .map((n) => String(n || '').trim().toLowerCase());
    myCastNames.forEach((actor) => {
      if (mCastNames.includes(actor)) score += 5;
    });

    // 6. Same content type (+3)
    if ((m.contentType || 'movie') === myType) {
      score += 3;
    }

    // 7. Rating and views tiebreaker
    const ratingNum = parseFloat(m.rating) || 7.0;
    const viewsNum = Number(m.views || 0);
    score += ratingNum * 0.1 + Math.min(viewsNum * 0.0001, 1);

    scored.push({ movie: m, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxCount).map((s) => s.movie);
}

// ─── Related Movies Rail ─────────────────────────────────────────────────────
function renderRelatedMovies(current, allMovies) {
  const rail = $('related-rail');
  if (!rail || !Array.isArray(allMovies)) return;

  const related = getSmartRecommendations(current, allMovies, 10);

  if (!related.length) {
    $('related-section')?.setAttribute('hidden', '');
    return;
  }
  $('related-section')?.removeAttribute('hidden');

  rail.innerHTML = related.map((m) => {
    const mid = String(m.id || m._id || '');
    const inList = isInWatchlist(mid);
    const posterNormal = m.posterNormal || LOW_DATA_POSTER_PLACEHOLDER;
    const posterLow = m.posterLow || getLowResPoster(m.posterNormal, m.posterLow);
    const posterSrc = isLowDataMode() ? posterLow : posterNormal;
    return `
    <a href="movie.html?id=${encodeURIComponent(mid)}" class="related-card" aria-label="Stream ${m.title}">
      <div class="related-card__poster-wrap">
        <img 
          src="${posterSrc}" 
          data-src-normal="${posterNormal}"
          data-src-low="${posterLow}"
          alt="${m.title}" 
          class="related-card__poster" 
          loading="lazy"
        >
        <button
          type="button"
          class="card-watchlist-btn${inList ? ' is-in-watchlist' : ''}"
          data-watchlist-id="${mid}"
          data-movie-title="${(m.title || 'title').replace(/"/g, '&quot;')}"
          aria-pressed="${inList ? 'true' : 'false'}"
          aria-label="${inList ? `Remove ${m.title} from watchlist` : `Add ${m.title} to watchlist`}"
          title="${inList ? 'In Watchlist' : 'Add to Watchlist'}"
        >
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
          </svg>
        </button>
        <span class="related-card__rating">★ ${m.rating || '8.0'}</span>
      </div>
      <span class="related-card__title">${m.title}</span>
      <span class="related-card__meta">${m.year || ''} • ${m.quality || 'HD'}</span>
    </a>
  `;
  }).join('');

  rail.querySelectorAll('.card-watchlist-btn[data-watchlist-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = btn.dataset.watchlistId;
      if (id) toggleWatchlist(id);
    });
  });

  enableModernRailScrolling(rail);
}

export function enableModernRailScrolling(rail) {
  if (!rail || rail._modernScrollEnabled) return;
  rail._modernScrollEnabled = true;

  let isDown = false;
  let startX = 0;
  let scrollLeft = 0;
  let hasDragged = false;
  let hoverSpeed = 0;
  let animId = null;

  // Momentum / Inertia state
  let lastX = 0;
  let lastTime = 0;
  let velocity = 0;
  let inertiaId = null;

  const stopInertia = () => {
    velocity = 0;
    if (inertiaId) {
      cancelAnimationFrame(inertiaId);
      inertiaId = null;
    }
  };

  const startInertia = (initialVel) => {
    stopInertia();
    velocity = initialVel;
    let prevTime = performance.now();
    rail.style.scrollBehavior = 'auto';

    const step = (now) => {
      const dt = Math.max(1, Math.min(48, now - prevTime));
      prevTime = now;

      const factor = dt / 16.667;
      rail.scrollLeft += velocity * factor;
      velocity *= Math.pow(0.94, factor);

      const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
      const hitStart = velocity < 0 && rail.scrollLeft <= 0;
      const hitEnd = velocity > 0 && rail.scrollLeft >= maxScroll - 0.5;

      if (Math.abs(velocity) < 0.2 || hitStart || hitEnd) {
        stopInertia();
        return;
      }
      inertiaId = requestAnimationFrame(step);
    };

    inertiaId = requestAnimationFrame(step);
  };

  const onMouseDown = (e) => {
    if (e.button !== 0) return;
    stopInertia();
    stopHoverLoop();
    isDown = true;
    hasDragged = false;
    startX = e.clientX;
    lastX = e.clientX;
    lastTime = performance.now();
    scrollLeft = rail.scrollLeft;
    velocity = 0;
    rail.style.scrollBehavior = 'auto';
  };

  const onMouseMove = (e) => {
    const rect = rail.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;

    if (isDown) {
      const now = performance.now();
      const walk = e.clientX - startX;
      if (Math.abs(walk) > 5) {
        hasDragged = true;
        rail.classList.add('is-rail-dragging');
      }
      if (hasDragged) {
        rail.scrollLeft = scrollLeft - walk;
        const dt = Math.max(1, now - lastTime);
        const dx = e.clientX - lastX;
        const instVel = Math.max(-65, Math.min(65, (-dx / dt) * 16.667));
        velocity = velocity * 0.4 + instVel * 0.6;
        lastX = e.clientX;
        lastTime = now;
      }
      return;
    }

    // Edge-hover auto-scrolling (2x zone width, capped for narrow viewports)
    const edgeZone = Math.min(160, rect.width * 0.3);
    if (mouseX >= 0 && mouseX < edgeZone) {
      stopInertia();
      const factor = (edgeZone - mouseX) / edgeZone;
      hoverSpeed = -Math.round(factor * 16);
      startHoverLoop();
    } else if (mouseX <= rect.width && mouseX > rect.width - edgeZone) {
      stopInertia();
      const factor = (mouseX - (rect.width - edgeZone)) / edgeZone;
      hoverSpeed = Math.round(factor * 16);
      startHoverLoop();
    } else {
      stopHoverLoop();
    }
  };

  const stopDrag = () => {
    if (!isDown) return;
    isDown = false;
    const idleMs = performance.now() - lastTime;
    const launchVel = idleMs > 85 ? 0 : velocity;

    if (hasDragged) {
      const preventClick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        window.removeEventListener('click', preventClick, true);
      };
      window.addEventListener('click', preventClick, true);
      setTimeout(() => {
        window.removeEventListener('click', preventClick, true);
        rail.classList.remove('is-rail-dragging');
      }, 60);
      hasDragged = false;

      if (Math.abs(launchVel) > 0.6) {
        startInertia(launchVel);
      }
    } else {
      rail.classList.remove('is-rail-dragging');
    }
  };

  const startHoverLoop = () => {
    if (animId) return;
    rail.style.scrollBehavior = 'auto';
    const step = () => {
      if (hoverSpeed !== 0) {
        rail.scrollLeft += hoverSpeed;
        animId = requestAnimationFrame(step);
      } else {
        animId = null;
      }
    };
    animId = requestAnimationFrame(step);
  };

  const stopHoverLoop = () => {
    hoverSpeed = 0;
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
  };

  rail.addEventListener('mousedown', onMouseDown);
  rail.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', stopDrag);
  rail.addEventListener('wheel', stopInertia, { passive: true });
  rail.addEventListener('touchstart', stopInertia, { passive: true });
  rail.addEventListener('mouseleave', () => {
    stopHoverLoop();
  });
}

// ─── Person Profile View Controller (Phase 9 Milestone G2) ───────────────────
function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

async function navigateToPerson(personNameOrSlug) {
  if (!personNameOrSlug) return;
  const personView = $('view-person');
  const dirView = $('view-people-directory');
  const movieHero = $('movie-hero');
  const contentContainer = document.querySelector('.movie-content-container');
  if (!personView) return;

  const slug = slugify(personNameOrSlug);

  if (movieHero) movieHero.hidden = true;
  if (contentContainer) contentContainer.hidden = true;
  if (dirView) dirView.hidden = true;
  personView.hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });

  // Setup Back Button
  const backBtn = $('person-back-btn');
  if (backBtn) {
    backBtn.onclick = () => {
      personView.hidden = true;
      if (movieHero) movieHero.hidden = false;
      if (contentContainer) contentContainer.hidden = false;
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
  }

  const displayName = String(personNameOrSlug).replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  if ($('person-name')) $('person-name').textContent = displayName;
  if ($('person-movie-count')) $('person-movie-count').textContent = 'Searching...';
  if ($('person-roles')) $('person-roles').innerHTML = '';
  if ($('person-meta-grid')) $('person-meta-grid').hidden = true;
  if ($('person-industry-item')) $('person-industry-item').hidden = true;
  if ($('person-country-item')) $('person-country-item').hidden = true;
  if ($('person-language-item')) $('person-language-item').hidden = true;
  if ($('person-bio')) { $('person-bio').textContent = ''; $('person-bio').hidden = true; }
  const grid = $('person-movies-grid');
  if (grid) grid.innerHTML = '<div class="catalog-loading">Finding filmography on Cinehub...</div>';

  try {
    let person = null;
    try {
      const res = await fetch(`${API_BASE}/api/v1/people/${encodeURIComponent(slug)}`);
      if (res.ok) {
        const json = await res.json();
        person = json.data;
      }
    } catch {}

    const catalog = Array.isArray(window.__cinehub_catalog) ? window.__cinehub_catalog : MOVIES_CATALOG;
    const cleanSearch = String(personNameOrSlug).toLowerCase().replace(/-/g, ' ').trim();

    let matchedMovies = [];
    if (person && Array.isArray(person.movies) && person.movies.length) {
      matchedMovies = person.movies.map((pm) => {
        const found = catalog.find((c) =>
          String(c.id || c._id).toLowerCase() === String(pm.movieId).toLowerCase() ||
          c.title.toLowerCase() === pm.title.toLowerCase() ||
          c.slug === pm.slug
        );
        return found || {
          id: pm.movieId,
          title: pm.title,
          slug: pm.slug,
          year: pm.year,
          quality: 'HD',
          rating: '8.0',
          posterNormal: pm.posterNormal,
          posterLow: pm.posterNormal,
          genres: ['Feature'],
        };
      });
    } else {
      matchedMovies = catalog.filter((m) => {
        const castMatch = (Array.isArray(m.cast) ? m.cast : []).some((c) => {
          const name = typeof c === 'object' && c !== null ? c.name : c;
          return String(name).toLowerCase().includes(cleanSearch);
        });
        const dirMatch = m.director && m.director.toLowerCase().includes(cleanSearch);
        const writerMatch = (Array.isArray(m.writers) ? m.writers : []).some((w) =>
          String(w).toLowerCase().includes(cleanSearch)
        );
        return castMatch || dirMatch || writerMatch;
      });
    }

    const name = person?.name || displayName;
    document.title = `${name} — Cinehub`;

    if ($('person-name')) $('person-name').textContent = name;
    if ($('person-movie-count')) $('person-movie-count').textContent = `${matchedMovies.length} ${matchedMovies.length === 1 ? 'Title' : 'Titles'}`;

    const roles = Array.isArray(person?.roles) && person.roles.length ? person.roles : ['actor'];
    if ($('person-roles')) {
      $('person-roles').innerHTML = roles.map((r) => `<span class="badge badge--quality">${r.toUpperCase()}</span>`).join('');
    }
    if ($('person-primary-role')) {
      $('person-primary-role').textContent = (roles[0] || 'CAST').toUpperCase();
    }

    const industryVal = String(person?.industry || '').trim();
    const countryRaw = String(person?.country || '').trim();
    const languageVal = String(person?.language || '').trim();
    const bioVal = String(person?.bio || '').trim();

    const hasIndustry = Boolean(industryVal && industryVal.toUpperCase() !== 'N/A');
    const hasPersonCountry = Boolean(countryRaw && countryRaw.toUpperCase() !== 'N/A');
    const hasLanguage = Boolean(languageVal && languageVal.toUpperCase() !== 'N/A');

    if ($('person-industry-item') && $('person-industry')) {
      $('person-industry').textContent = hasIndustry ? industryVal : '';
      $('person-industry-item').hidden = !hasIndustry;
    }
    if ($('person-country-item') && $('person-country')) {
      $('person-country').textContent = hasPersonCountry ? (formatCountryWithFlags(countryRaw) || countryRaw) : '';
      $('person-country-item').hidden = !hasPersonCountry;
    }
    if ($('person-language-item') && $('person-language')) {
      $('person-language').textContent = hasLanguage ? languageVal : '';
      $('person-language-item').hidden = !hasLanguage;
    }
    if ($('person-meta-grid')) {
      $('person-meta-grid').hidden = !(hasIndustry || hasPersonCountry || hasLanguage);
    }
    if ($('person-bio')) {
      $('person-bio').textContent = bioVal;
      $('person-bio').hidden = !bioVal;
    }

    const photoImg = $('person-photo');
    const photoFallback = $('person-avatar-fallback');
    let profileUrl = person?.profileUrl;
    if (!profileUrl) {
      for (const m of matchedMovies) {
        if (Array.isArray(m.cast)) {
          const found = m.cast.find((c) => typeof c === 'object' && c.name?.toLowerCase() === name.toLowerCase());
          if (found?.profileUrl) {
            profileUrl = found.profileUrl;
            break;
          }
        }
      }
    }

    if (photoImg && photoFallback) {
      if (profileUrl) {
        photoImg.src = profileUrl;
        photoImg.alt = name;
        photoImg.style.display = 'block';
        photoFallback.style.display = 'none';
        photoImg.onerror = () => {
          photoImg.style.display = 'none';
          photoFallback.textContent = name.charAt(0).toUpperCase();
          photoFallback.style.display = 'flex';
        };
      } else {
        photoImg.style.display = 'none';
        photoFallback.textContent = name.charAt(0).toUpperCase();
        photoFallback.style.display = 'flex';
      }
    }

    if (grid) {
      grid.innerHTML = '';
      if (matchedMovies.length) {
        // Group movies by release year (sorted newest year first)
        const yearMap = new Map();
        matchedMovies.forEach((m) => {
          let y = Number(m.year);
          if (!y && m.releaseDate) {
            y = new Date(m.releaseDate).getFullYear();
          }
          const groupKey = (y && !Number.isNaN(y)) ? y : 'Earlier Works';
          if (!yearMap.has(groupKey)) yearMap.set(groupKey, []);
          yearMap.get(groupKey).push(m);
        });

        // Sort years descending: numeric years first (high to low), non-numeric last
        const sortedYears = Array.from(yearMap.keys()).sort((a, b) => {
          if (typeof a === 'number' && typeof b === 'number') return b - a;
          if (typeof a === 'number') return -1;
          if (typeof b === 'number') return 1;
          return String(a).localeCompare(String(b));
        });

        grid.innerHTML = `
          <div class="filmography-years-container">
            ${sortedYears.map((yearKey) => {
              const yearMovies = yearMap.get(yearKey);
              return `
                <div class="filmography-year-group">
                  <div class="filmography-year-header">
                    <div class="filmography-year-pill-wrap">
                      <span class="filmography-year-pill">${yearKey}</span>
                      <span class="filmography-year-count">${yearMovies.length} ${yearMovies.length === 1 ? 'Title' : 'Titles'}</span>
                    </div>
                    <div class="filmography-year-line"></div>
                  </div>
                  <div class="movies-grid">
                    ${yearMovies.map((m) => `
                      <a href="movie.html?id=${encodeURIComponent(m.id || m._id)}" class="movie-card" aria-label="Stream ${m.title}">
                        <div class="movie-card__media">
                          <img 
                            src="${isLowDataMode() ? (m.posterLow || m.posterNormal) : (m.posterNormal || m.posterLow)}" 
                            data-src-normal="${m.posterNormal || m.posterLow}"
                            data-src-low="${m.posterLow || m.posterNormal}"
                            alt="${m.title}" 
                            class="movie-card__poster" 
                            loading="lazy"
                          >
                          <span class="badge badge--quality movie-card__badge-quality">${computeStreamQualityInfo(m).cardBadge || m.quality || 'HD'}</span>
                        </div>
                        <div class="movie-card__body">
                          <h3 class="movie-card__title">${m.title}</h3>
                          <div class="movie-card__meta">
                            <span>${m.year || ''}</span>
                            <span class="movie-card__rating">★ ${m.rating || '8.0'}</span>
                          </div>
                        </div>
                      </a>
                    `).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
      } else {
        grid.innerHTML = `<div class="catalog-empty">No streaming titles currently in Cinehub starring ${name}.</div>`;
      }
    }
  } catch (err) {
    if (grid) grid.innerHTML = `<div class="catalog-empty">Error loading filmography for ${personNameOrSlug}.</div>`;
  }
}

export async function navigateToPeopleDirectory() {
  const dirView = $('view-people-directory');
  const personView = $('view-person');
  const movieHero = $('movie-hero');
  const contentContainer = document.querySelector('.movie-content-container');

  if (!dirView) return;

  if (movieHero) movieHero.hidden = true;
  if (contentContainer) contentContainer.hidden = true;
  if (personView) personView.hidden = true;
  dirView.hidden = false;
  document.title = 'People Directory — Cinehub';
  window.scrollTo({ top: 0, behavior: 'instant' });

  const backBtn = $('directory-back-btn');
  if (backBtn) {
    backBtn.onclick = () => {
      dirView.hidden = true;
      if (movieHero) movieHero.hidden = false;
      if (contentContainer) contentContainer.hidden = false;
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
  }

  const grid = $('people-directory-grid');
  const countBar = $('directory-count');
  if (!grid) return;

  grid.innerHTML = `<div class="catalog-loading">Loading creators across global cinema...</div>`;

  const q = $('dir-search-input')?.value.trim() || '';
  const role = $('dir-role-select')?.value.trim() || '';
  const industry = $('dir-industry-select')?.value.trim() || '';
  const sort = $('dir-sort-select')?.value || 'name';

  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (role) params.set('role', role);
  if (industry) params.set('industry', industry);
  if (sort) params.set('sort', sort);
  params.set('limit', '100');

  try {
    const res = await fetch(`${API_BASE}/api/v1/people?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const people = Array.isArray(json.data) ? json.data : [];

    if (countBar) {
      countBar.textContent = `Showing ${people.length} cinema personalities`;
    }

    if (!people.length) {
      grid.innerHTML = `<div class="catalog-empty">No people found matching your filters.</div>`;
      return;
    }

    grid.innerHTML = people.map((p) => {
      const initial = (p.name || '?').charAt(0).toUpperCase();
      const count = Array.isArray(p.movies) ? p.movies.length : 1;
      const roles = Array.isArray(p.roles) && p.roles.length ? p.roles.join(', ') : 'actor';
      const industryTag = p.industry || 'Hollywood';

      const photoHtml = p.profileUrl
        ? `<img class="person-dir-avatar-img" src="${p.profileUrl}" alt="${p.name}" loading="lazy" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';">
           <div class="person-dir-avatar-fallback" style="display:none;" aria-hidden="true">${initial}</div>`
        : `<div class="person-dir-avatar-fallback" aria-hidden="true">${initial}</div>`;

      return `
        <div class="person-dir-card" data-slug="${p.slug}" title="${p.name}">
          <div class="person-dir-avatar-wrap">
            ${photoHtml}
          </div>
          <div class="person-dir-name">${p.name}</div>
          <div class="person-dir-roles">${roles.toUpperCase()}</div>
          <div class="person-dir-tags">
            <span class="person-dir-industry-tag">${industryTag}</span>
          </div>
          <div class="person-dir-titles">🎬 ${count} ${count === 1 ? 'Title' : 'Titles'}</div>
        </div>
      `;
    }).join('');

    // Attach click events
    grid.querySelectorAll('.person-dir-card').forEach((card) => {
      card.addEventListener('click', () => {
        const slug = card.dataset.slug;
        if (slug) navigateToPerson(slug);
      });
    });
  } catch (err) {
    grid.innerHTML = `<div class="catalog-empty">Failed to load people directory: ${err.message}</div>`;
  }
}

// ─── Public Comments Section ─────────────────────────────────────────────────
function renderCommentsList(comments) {
  const list = $('comments-list');
  const countBadge = $('comment-count-badge');
  if (!list) return;

  const valid = Array.isArray(comments) ? comments : [];
  if (countBadge) countBadge.textContent = `${valid.length} ${valid.length === 1 ? 'comment' : 'comments'}`;

  if (!valid.length) {
    list.innerHTML = `<p class="comments-empty-state">No comments yet. Be the first to share your review!</p>`;
    return;
  }

  list.innerHTML = valid.map((c) => {
    const initial = (c.name || 'U').trim().charAt(0).toUpperCase();
    return `
      <article class="comment-item">
        <div class="comment-avatar" aria-hidden="true">${initial}</div>
        <div class="comment-body">
          <div class="comment-meta-row">
            <span class="comment-author">${c.name || 'Anonymous User'}</span>
            <span class="comment-date">${formatDate(c.createdAt)}</span>
          </div>
          <p class="comment-content">${c.comment || ''}</p>
        </div>
      </article>
    `;
  }).join('');
}

function setupCommentForm(movie) {
  const form = $('comment-form');
  const nameInput = $('comment-name');
  const emailInput = $('comment-email');
  const textInput = $('comment-text');
  const rememberCheckbox = $('remember-info');
  const feedback = $('comment-feedback');
  const submitBtn = $('comment-submit-btn');

  if (!form || !nameInput || !textInput) return;

  const nameErr = $('comment-name-error');
  const emailErr = $('comment-email-error');
  const textErr = $('comment-text-error');

  const setFieldError = (inputEl, errEl, message = '') => {
    if (inputEl) inputEl.classList.toggle('is-invalid', Boolean(message));
    if (errEl) {
      errEl.textContent = message;
      errEl.hidden = !message;
    }
  };

  const validateAndShow = (onlyField = null) => {
    const { valid, errors } = validateCommentFields({
      name: nameInput.value,
      email: emailInput?.value || '',
      comment: textInput.value,
    });
    if (!onlyField || onlyField === 'name') {
      const showNameErr = onlyField ? (nameInput.value.trim().length > 0 ? errors.name : '') : errors.name;
      setFieldError(nameInput, nameErr, showNameErr || '');
    }
    if (!onlyField || onlyField === 'email') {
      setFieldError(emailInput, emailErr, errors.email || '');
    }
    if (!onlyField || onlyField === 'comment') {
      setFieldError(textInput, textErr, onlyField ? '' : (errors.comment || ''));
    }
    return { valid, errors };
  };

  nameInput.oninput = () => validateAndShow('name');
  nameInput.onblur = () => validateAndShow('name');
  if (emailInput) {
    emailInput.oninput = () => validateAndShow('email');
    emailInput.onblur = () => validateAndShow('email');
  }
  textInput.oninput = () => setFieldError(textInput, textErr, '');

  // Restore saved commenter credentials
  try {
    const saved = JSON.parse(localStorage.getItem(COMMENTER_KEY) || '{}');
    if (saved.name) {
      nameInput.value = saved.name;
      if (emailInput && saved.email) emailInput.value = saved.email;
      if (rememberCheckbox) rememberCheckbox.checked = true;
    }
  } catch {}

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (feedback) feedback.hidden = true;

    const name = nameInput.value.trim();
    const email = emailInput?.value.trim() || '';
    const comment = textInput.value.trim();

    const { valid, errors } = validateAndShow(null);
    if (!valid) {
      if (errors.name) nameInput.focus();
      else if (errors.email) emailInput?.focus();
      else if (errors.comment) textInput.focus();
      if (feedback) {
        feedback.textContent = errors.name || errors.email || errors.comment || 'Please fix the highlighted fields.';
        feedback.classList.remove('is-success');
        feedback.hidden = false;
      }
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Posting…';
    }

    try {
      const endpoint = `${API_BASE}/api/v1/movies/${encodeURIComponent(movie.id || movie._id)}/comments`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, comment }),
      });
      const json = await res.json();

      if (!res.ok) {
        if (json.fieldErrors) {
          if (json.fieldErrors.name) setFieldError(nameInput, nameErr, json.fieldErrors.name);
          if (json.fieldErrors.email) setFieldError(emailInput, emailErr, json.fieldErrors.email);
          if (json.fieldErrors.comment) setFieldError(textInput, textErr, json.fieldErrors.comment);
        }
        throw new Error(json.error || `HTTP ${res.status}`);
      }

      // Save credentials if checked
      if (rememberCheckbox?.checked) {
        localStorage.setItem(COMMENTER_KEY, JSON.stringify({ name, email }));
      } else {
        localStorage.removeItem(COMMENTER_KEY);
      }

      // Add newly posted comment to local array and re-render
      if (!Array.isArray(movie.comments)) movie.comments = [];
      movie.comments.unshift(json.comment || { name, email, comment, createdAt: new Date().toISOString() });
      renderCommentsList(movie.comments);

      textInput.value = '';
      if (feedback) {
        feedback.textContent = 'Comment posted successfully!';
        feedback.classList.add('is-success');
        feedback.hidden = false;
        setTimeout(() => { if (feedback) feedback.hidden = true; }, 3000);
      }
    } catch (err) {
      if (feedback) {
        feedback.textContent = `Could not post comment: ${err.message}`;
        feedback.classList.remove('is-success');
        feedback.hidden = false;
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Post Comment';
      }
    }
  };
}

// ─── Bootstrap & Data Loading ───────────────────────────────────────────────
async function initMoviePage() {
  initDataMode();
  enhanceAllGlassSelects(document);
  setupPlayerControls();
  initSearch();

  const showMoviePageWelcome = (cfg) => {
    const pathLower = String(window.location?.pathname || '').toLowerCase();
    if (pathLower.includes('admin') || document.getElementById('cinehub-adblock-wall')) return;
    const wp = normalizeWelcomePopupConfig(cfg?.welcomePopup);
    if (wp.enabled !== true) return;
    const DISMISS_KEY = 'cinehub_welcome_dismissed_v';
    try {
      if (localStorage.getItem(DISMISS_KEY) === String(wp.version)) return;
    } catch {}
    if (document.getElementById('cinehub-welcome-overlay')) return;
    const overlay = document.createElement('div');
    overlay.id = 'cinehub-welcome-overlay';
    overlay.className = 'welcome-modal-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    const graphicHtml = wp.showGraphic
      ? `<div class="welcome-graphic" aria-hidden="true"><div class="welcome-graphic__bar"><span class="welcome-graphic__back-pill">← Back</span><span class="welcome-graphic__url">https://cinehub.stream</span></div><div class="welcome-graphic__caption">Tap Browser Back if a mirror opens a redirect tab</div></div>`
      : '';
    const proTipHtml = wp.showProTip
      ? `<div class="welcome-protip"><div class="welcome-protip__title"></div><div class="welcome-protip__body"></div></div>`
      : '';
    const neverHtml = wp.showNeverAgain
      ? `<label class="welcome-modal__never"><input type="checkbox" id="welcome-never-checkbox"><span id="welcome-never-label"></span></label>`
      : '';
    overlay.innerHTML = `<div class="welcome-modal__card"><button type="button" id="welcome-close-x" class="welcome-modal__close" aria-label="Close notice">✕</button><div class="welcome-modal__icon" id="welcome-icon" aria-hidden="true"></div><h2 class="welcome-modal__heading"><span id="welcome-title-prefix"></span> <span id="welcome-title-highlight" class="welcome-modal__heading-accent"></span></h2><p id="welcome-message-body" class="welcome-modal__message"></p>${graphicHtml}${proTipHtml}<button type="button" id="welcome-cta-btn" class="btn btn--primary welcome-modal__cta"></button>${neverHtml}</div>`;
    overlay.querySelector('#welcome-icon').textContent = wp.icon;
    overlay.querySelector('#welcome-title-prefix').textContent = wp.titlePrefix;
    overlay.querySelector('#welcome-title-highlight').textContent = wp.titleHighlight;
    overlay.querySelector('#welcome-message-body').innerHTML = formatWelcomeMessageHtml(wp.messageHtml);
    overlay.querySelector('#welcome-cta-btn').textContent = wp.ctaText;
    if (wp.showProTip) {
      overlay.querySelector('.welcome-protip__title').textContent = wp.proTipTitle;
      overlay.querySelector('.welcome-protip__body').textContent = wp.proTipText;
    }
    if (wp.showNeverAgain) overlay.querySelector('#welcome-never-label').textContent = wp.neverAgainLabel;
    const dismiss = () => {
      if (overlay.querySelector('#welcome-never-checkbox')?.checked) {
        try { localStorage.setItem(DISMISS_KEY, String(wp.version)); } catch {}
      }
      document.removeEventListener('keydown', onKey);
      overlay.remove();
    };
    const onKey = (e) => {
      if (document.getElementById('cinehub-adblock-wall')) return;
      if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); dismiss(); }
    };
    overlay.querySelector('#welcome-close-x')?.addEventListener('click', dismiss);
    overlay.querySelector('#welcome-cta-btn')?.addEventListener('click', dismiss);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) dismiss(); });
    document.body.appendChild(overlay);
    document.addEventListener('keydown', onKey);
  };

  const fetchSiteConfig = async () => {
    try {
      const cfgRes = await fetch(`${API_BASE}/api/v1/homepage-config?t=${Date.now()}`, { cache: 'no-store' });
      if (cfgRes.ok) {
        const cfgJson = await cfgRes.json();
        if (cfgJson?.data) return normalizeHomePageConfig(cfgJson.data);
      }
    } catch {}
    return null;
  };
  fetchSiteConfig()
    .then(async (cfg) => {
      if (!cfg) return;
      if (cfg.adBlockWallEnabled === true) {
        try {
          const mod = await import('./client-guard.js?v=1.41.0');
          const blocked = await (mod.initClientGuard || mod.initAdblockDetection)?.({ wallEnabled: true });
          if (!blocked) showMoviePageWelcome(cfg);
        } catch {
          showMoviePageWelcome(cfg);
        }
      } else {
        showMoviePageWelcome(cfg);
      }
    })
    .catch(() => {});

  window.cinehubNavigateToPerson = navigateToPerson;
  window.cinehubNavigateToPeopleDirectory = navigateToPeopleDirectory;
  window.addEventListener('cinehub:navigatetoperson', (e) => {
    if (e.detail?.person) navigateToPerson(e.detail.person);
  });

  // Parse ID or Slug from URL search params
  const params = new URLSearchParams(window.location.search);
  const targetId = (params.get('id') || params.get('slug') || '').trim();
  const targetPerson = (params.get('person') || '').trim();
  const targetView = (params.get('view') || '').trim();

  if (targetView === 'people') {
    navigateToPeopleDirectory();
  } else if (targetPerson) {
    navigateToPerson(targetPerson);
  }

  let matched = null;

  // 1. Try single movie API endpoint if targetId is provided
  if (targetId) {
    try {
      const singleRes = await fetch(`${API_BASE}/api/v1/movies/${encodeURIComponent(targetId)}`);
      if (singleRes.ok) {
        const singleJson = await singleRes.json();
        if (singleJson && singleJson.data) {
          matched = normalizeMovie(singleJson.data);
        }
      }
    } catch {}
  }

  // 2. Load catalog list (MongoDB or local JSON with static fallback)
  let allCatalog = [];
  try {
    allCatalog = await fetchMoviesCatalog();
  } catch {
    allCatalog = MOVIES_CATALOG.map(normalizeMovie).filter(Boolean);
  }
  if (!allCatalog || !allCatalog.length) {
    allCatalog = MOVIES_CATALOG.map(normalizeMovie).filter(Boolean);
  }

  // 3. Match against loaded catalog if not yet found
  if (!matched && targetId) {
    const tLower = targetId.toLowerCase();
    matched = allCatalog.find(
      (m) =>
        (m._id && m._id === targetId) ||
        (m.id && m.id.toLowerCase() === tLower) ||
        (m.slug && m.slug.toLowerCase() === tLower) ||
        (m.imdbId && m.imdbId.toLowerCase() === tLower) ||
        (m.title && m.title.toLowerCase() === decodeURIComponent(targetId).toLowerCase())
    );
  }

  // Fallback to first available title if none matched
  if (!matched) {
    matched = allCatalog[0] || normalizeMovie(MOVIES_CATALOG[0]);
  }

  currentMovie = matched;

  // Render all details, downloads, and related titles
  renderMovieDetails(matched);
  renderDownloadLinks(matched);
  renderRelatedMovies(matched, allCatalog);

  // Apply Subtitles, Server Switcher, TV Series Episodes & Trailer
  applySubtitles($('hls-player'), matched.subtitles || []);
  buildServerSwitcher(matched);
  renderEpisodeSelector(matched);
  setupTrailer(matched);

  // Setup Comments
  renderCommentsList(matched.comments || []);
  setupCommentForm(matched);

  // Trigger view counter on visit
  fetch(`${API_BASE}/api/v1/movies/${encodeURIComponent(matched.id || matched._id)}/view`, {
    method: 'POST',
  }).catch(() => {});

  // Listen for Low Data Mode toggle events to adjust backdrop/posters in real time
  const onDataModeChange = (isLow) => {
    const backdropImg = $('hero-backdrop-img') || $('movie-hero-backdrop');
    const posterImg = $('movie-poster');
    if (matched) {
      if (backdropImg) {
        backdropImg.src = isLow ? (matched.backdropLow || getLowResBackdrop(matched.backdropUrl)) : (matched.backdropUrl || '');
      }
      if (posterImg) {
        posterImg.src = isLow ? (matched.posterLow || getLowResPoster(matched.posterNormal, matched.posterLow)) : (matched.posterNormal || matched.posterLow);
      }
    }
    document.querySelectorAll('img[data-src-normal][data-src-low]').forEach((img) => {
      const targetSrc = isLow ? img.getAttribute('data-src-low') : img.getAttribute('data-src-normal');
      if (targetSrc && img.getAttribute('src') !== targetSrc) {
        img.src = targetSrc;
      }
    });
  };

  window.addEventListener('cinehub:datamode', (e) => onDataModeChange(Boolean(e.detail?.enabled)));
  window.addEventListener('cinehub:datamodechange', (e) => onDataModeChange(Boolean(e.detail?.lowData)));
  window.addEventListener('cinehub:watchlistchange', () => {
    if (currentMovie) updateWatchlistBtn(currentMovie.id || currentMovie._id);
    syncCardWatchlistButtons();
  });

  // Top Navbar: Films, TV Series, People
  $('nav-films-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    window.location.href = 'index.html?type=movie#trending';
  });

  $('nav-series-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    window.location.href = 'index.html?type=series#trending';
  });

  $('nav-people-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    window.location.href = 'index.html?view=people';
  });

  // Brand Logo (Header & Footer): Always navigate to Home
  document.querySelectorAll('#header-brand-logo, .header__brand, #footer-brand-logo, .footer__logo').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      window.location.href = 'index.html';
    });
  });

  // Interactive Breadcrumbs
  $('breadcrumb-home-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    window.location.href = 'index.html';
  });

  $('bc-category')?.addEventListener('click', (e) => {
    e.preventDefault();
    window.location.href = 'index.html#trending';
  });

  $('bc-title')?.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Modern Rail Scrolling & Futuristic Custom Glass Selects
  document.querySelectorAll('.related-rail-scroll, .season-tabs, .cast-carousel, .people-carousel').forEach(enableModernRailScrolling);
  enhanceAllGlassSelects(document);

  // Viewport Vertical Edge-Hover Auto-Scrolling
  if (!window._verticalEdgeScrollEnabled) {
    window._verticalEdgeScrollEnabled = true;
    let vHoverSpeed = 0;
    let vAnimId = null;
    const INTERACTIVE = 'a, button, input, select, textarea, label, summary, [role="button"], [role="link"], [role="switch"], [role="listbox"], [role="option"], [contenteditable="true"], .search-dropdown, #search-results, .filters-popover, #home-filters-popover, .glass-select, .glass-select__trigger, .glass-select__menu, .glass-select__option, #cinehub-floating-player, .floating-player, dialog, .glass-dialog, .adblock-dialog, .server-dropdown-menu';
    const stopVLoop = () => {
      vHoverSpeed = 0;
      if (vAnimId) {
        cancelAnimationFrame(vAnimId);
        vAnimId = null;
      }
      if (document.documentElement.style.scrollBehavior === 'auto') {
        document.documentElement.style.scrollBehavior = '';
      }
    };
    const canVScroll = (s) => (s < 0 ? window.scrollY > 0 : s > 0 ? window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 1 : false);
    const startVLoop = () => {
      if (vAnimId) return;
      document.documentElement.style.scrollBehavior = 'auto';
      const step = () => {
        if (vHoverSpeed !== 0 && canVScroll(vHoverSpeed)) {
          window.scrollBy({ top: vHoverSpeed, left: 0, behavior: 'instant' });
          vAnimId = requestAnimationFrame(step);
        } else {
          stopVLoop();
        }
      };
      vAnimId = requestAnimationFrame(step);
    };
    document.addEventListener('pointermove', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      const searchDropdown = $('search-results');
      if ((e.pointerType && e.pointerType !== 'mouse') || e.buttons !== 0 || document.querySelector('.is-rail-dragging, .is-dragging, dialog[open]') || (target && target.closest(INTERACTIVE)) || (searchDropdown && !searchDropdown.hidden && target && target.closest('#search-wrapper'))) {
        stopVLoop();
        return;
      }
      const vh = window.innerHeight;
      if (vh < 200) { stopVLoop(); return; }
      let next = 0;
      if (e.clientY >= 0 && e.clientY < 112) next = -Math.max(1, Math.round(((112 - e.clientY) / 112) * 16));
      else if (e.clientY <= vh && e.clientY > vh - 128) next = Math.max(1, Math.round(((e.clientY - (vh - 128)) / 128) * 16));
      if (next !== 0 && canVScroll(next)) { vHoverSpeed = next; startVLoop(); } else { stopVLoop(); }
    }, { passive: true });
    document.addEventListener('pointerdown', stopVLoop, { passive: true });
    document.documentElement.addEventListener('mouseleave', stopVLoop);
    window.addEventListener('mouseout', (e) => { if (!e.relatedTarget && !e.toElement) stopVLoop(); });
    window.addEventListener('blur', stopVLoop);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMoviePage);
} else {
  initMoviePage();
}
