/**
 * Cinehub Versioned Watch History & Progress Store
 * Manages movie Continue Watching (cinehub_watch_progress) and
 * per-episode series progress (cinehub_episode_progress_v1).
 */

export const CW_STORAGE_KEY = 'cinehub_watch_progress';
export const EP_PROGRESS_STORAGE_KEY = 'cinehub_episode_progress_v1';
export const WATCH_PROGRESS_SCHEMA_VERSION = 1;

export const WATCH_START_PERCENT = 2;
export const WATCH_COMPLETE_PERCENT = 95;

function readStorageJson(key, fallback) {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeStorageJson(key, value) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore private browsing / storage quota exceptions cleanly
  }
}

export function episodeProgressKey(season = 1, episode = 1) {
  const s = Math.max(1, parseInt(season, 10) || 1);
  const e = Math.max(1, parseInt(episode, 10) || 1);
  return `S${s}E${e}`;
}

export function computeWatchPercent(currentTime = 0, duration = 0) {
  const t = Number(currentTime);
  const d = Number(duration);
  if (!Number.isFinite(t) || !Number.isFinite(d) || d <= 0 || t <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((t / d) * 100)));
}

function collectMovieLookupKeys(movieOrId) {
  if (!movieOrId) return [];
  if (typeof movieOrId === 'string' || typeof movieOrId === 'number') {
    const s = String(movieOrId).trim();
    return s ? [s] : [];
  }
  const keys = [movieOrId.id, movieOrId._id, movieOrId.slug]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  return [...new Set(keys)];
}

export function getWatchProgress() {
  return readStorageJson(CW_STORAGE_KEY, {});
}

export function getMovieProgress(movieOrId) {
  const all = getWatchProgress();
  const keys = collectMovieLookupKeys(movieOrId);
  for (const key of keys) {
    if (all[key]) return all[key];
  }
  return null;
}

export function getEpisodeProgressStore() {
  const raw = readStorageJson(EP_PROGRESS_STORAGE_KEY, null);
  if (raw && raw.schemaVersion === WATCH_PROGRESS_SCHEMA_VERSION && raw.series && typeof raw.series === 'object') {
    return raw;
  }
  return {
    schemaVersion: WATCH_PROGRESS_SCHEMA_VERSION,
    series: {},
  };
}

export function getSeriesEpisodeMap(movieOrId) {
  const store = getEpisodeProgressStore();
  const keys = collectMovieLookupKeys(movieOrId);
  const merged = {};
  let latestUpdate = 0;
  for (const key of keys) {
    const entry = store.series?.[key];
    if (entry?.episodes && typeof entry.episodes === 'object') {
      Object.entries(entry.episodes).forEach(([epKey, val]) => {
        if (!val || typeof val !== 'object') return;
        const prev = merged[epKey];
        if (!prev || Number(val.updatedAt || 0) >= Number(prev.updatedAt || 0)) {
          merged[epKey] = val;
        }
      });
      latestUpdate = Math.max(latestUpdate, Number(entry.updatedAt || 0));
    }
  }
  return { episodes: merged, updatedAt: latestUpdate };
}

export function getEpisodeProgress(movieOrId, season = 1, episode = 1) {
  const key = episodeProgressKey(season, episode);
  const { episodes } = getSeriesEpisodeMap(movieOrId);
  const rec = episodes[key];
  if (rec) {
    const percent = computeWatchPercent(rec.currentTime, rec.duration);
    return {
      season: Number(rec.season || season || 1),
      episode: Number(rec.episode || episode || 1),
      currentTime: Number(rec.currentTime || 0),
      duration: Number(rec.duration || 0),
      percent,
      completed: percent >= WATCH_COMPLETE_PERCENT,
      status: percent >= WATCH_COMPLETE_PERCENT ? 'completed' : (percent >= WATCH_START_PERCENT ? 'watching' : 'unwatched'),
      updatedAt: Number(rec.updatedAt || 0),
    };
  }
  return null;
}

function dispatchWatchProgressEvents(detail = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('cinehub:progressupdate', { detail }));
  window.dispatchEvent(new CustomEvent('cinehub:progresschange', { detail }));
}

export function recordEpisodeProgress(movieId, season = 1, episode = 1, currentTime = 0, duration = 0) {
  const cleanId = String(movieId || '').trim();
  const cleanTime = Number(currentTime);
  const cleanDur = Number(duration);
  if (!cleanId || !Number.isFinite(cleanTime) || cleanTime <= 2 || !Number.isFinite(cleanDur) || cleanDur < 1) {
    return null;
  }

  const cleanSeason = Math.max(1, parseInt(season, 10) || 1);
  const cleanEp = Math.max(1, parseInt(episode, 10) || 1);
  const epKey = episodeProgressKey(cleanSeason, cleanEp);

  const store = getEpisodeProgressStore();
  if (!store.series[cleanId]) {
    store.series[cleanId] = { episodes: {}, lastEpisodeKey: epKey, updatedAt: Date.now() };
  }
  const prevEp = store.series[cleanId].episodes?.[epKey];
  if (prevEp && Number.isFinite(prevEp.currentTime) && prevEp.currentTime > 10 && cleanTime < 2) {
    return prevEp;
  }
  const safeDur = prevEp && Number.isFinite(prevEp.duration) && prevEp.duration > cleanDur * 1.25
    ? prevEp.duration
    : cleanDur;
  const percent = computeWatchPercent(cleanTime, safeDur);
  const completed = percent >= WATCH_COMPLETE_PERCENT;
  const now = Date.now();

  const epRecord = {
    season: cleanSeason,
    episode: cleanEp,
    currentTime: cleanTime,
    duration: safeDur,
    percent,
    completed,
    updatedAt: now,
  };
  store.series[cleanId].episodes[epKey] = epRecord;
  store.series[cleanId].lastEpisodeKey = epKey;
  store.series[cleanId].updatedAt = now;
  writeStorageJson(EP_PROGRESS_STORAGE_KEY, store);

  // Sync summary into Continue Watching map cleanly
  const cwAll = getWatchProgress();
  const prevCw = cwAll[cleanId];
  const cwTime = (prevCw && Number(prevCw.season) === cleanSeason && Number(prevCw.episode) === cleanEp && prevCw.currentTime > 10 && cleanTime < 2)
    ? prevCw.currentTime
    : cleanTime;
  cwAll[cleanId] = {
    movieId: cleanId,
    season: cleanSeason,
    episode: cleanEp,
    currentTime: cwTime,
    duration: safeDur,
    percent,
    completed,
    updatedAt: now,
  };
  writeStorageJson(CW_STORAGE_KEY, cwAll);
  dispatchWatchProgressEvents({ movieId: cleanId, season: cleanSeason, episode: cleanEp, percent, completed });
  return epRecord;
}

export function saveMovieWatchProgress(movieId, currentTime, duration, episodeCtx = null) {
  const cleanId = String(movieId || '').trim();
  if (!cleanId) return null;

  if (episodeCtx && episodeCtx.season != null && episodeCtx.episode != null) {
    return recordEpisodeProgress(cleanId, episodeCtx.season, episodeCtx.episode, currentTime, duration);
  }

  const cleanTime = Number(currentTime);
  const cleanDur = Number(duration);
  if (!Number.isFinite(cleanTime) || cleanTime <= 2 || !Number.isFinite(cleanDur) || cleanDur < 1) {
    return null;
  }

  const all = getWatchProgress();
  const prev = all[cleanId];
  if (prev && Number.isFinite(prev.currentTime) && prev.currentTime > 10 && cleanTime < 2) {
    return prev;
  }
  const safeDur = prev && Number.isFinite(prev.duration) && prev.duration > cleanDur * 1.25
    ? prev.duration
    : cleanDur;
  const percent = computeWatchPercent(cleanTime, safeDur);
  const completed = percent >= WATCH_COMPLETE_PERCENT;

  const record = {
    movieId: cleanId,
    currentTime: cleanTime,
    duration: safeDur,
    percent,
    completed,
    updatedAt: Date.now(),
  };
  all[cleanId] = record;
  writeStorageJson(CW_STORAGE_KEY, all);
  dispatchWatchProgressEvents({ movieId: cleanId, percent, completed });
  return record;
}

export function getSeriesWatchSummary(movie) {
  const episodes = Array.isArray(movie?.episodes) ? movie.episodes : [];
  const sorted = [...episodes].sort((a, b) => (
    (Number(a?.season || 1) - Number(b?.season || 1)) ||
    (Number(a?.episode || a?.episodeNumber || 1) - Number(b?.episode || b?.episodeNumber || 1))
  ));

  const totalCount = sorted.length;
  if (!totalCount) {
    return {
      status: 'unwatched',
      activeEpisode: null,
      activePercent: 0,
      activeCurrentTime: 0,
      activeDuration: 0,
      nextEpisode: null,
      hasNextEpisode: false,
      watchedCount: 0,
      totalCount: 0,
      overallPercent: 0,
      updatedAt: 0,
    };
  }

  const { episodes: epMap } = getSeriesEpisodeMap(movie);
  const cwFallback = getMovieProgress(movie);

  let watchedCount = 0;
  let lastTouched = null;
  let lastCompleted = null;
  let inProgressBest = null;

  sorted.forEach((ep, idx) => {
    const s = Number(ep.season || 1);
    const e = Number(ep.episode || ep.episodeNumber || idx + 1);
    const key = episodeProgressKey(s, e);
    let rec = epMap[key] || null;
    if (!rec && cwFallback && Number(cwFallback.season) === s && Number(cwFallback.episode) === e) {
      rec = cwFallback;
    }

    const epPct = rec ? computeWatchPercent(rec.currentTime, rec.duration) : 0;
    const updatedAt = Number(rec?.updatedAt || 0);
    const isComp = epPct >= WATCH_COMPLETE_PERCENT;
    const normalizedEp = { ...ep, season: s, episode: e };

    if (isComp) watchedCount++;
    if (rec && updatedAt >= Number(lastTouched?.updatedAt || 0)) {
      lastTouched = { ep: normalizedEp, idx, rec, percent: epPct, updatedAt, completed: isComp };
    }
    if (isComp && updatedAt >= Number(lastCompleted?.updatedAt || 0)) {
      lastCompleted = { ep: normalizedEp, idx, rec, percent: epPct, updatedAt };
    }
    if (!isComp && (epPct >= WATCH_START_PERCENT || Number(rec?.currentTime || 0) > 10)) {
      if (!inProgressBest || updatedAt >= inProgressBest.updatedAt) {
        inProgressBest = { ep: normalizedEp, idx, rec, percent: epPct, updatedAt };
      }
    }
  });

  // 1. Complete series when every episode is >= 95%
  if (watchedCount >= totalCount) {
    return {
      status: 'completed',
      activeEpisode: lastTouched?.ep || sorted[sorted.length - 1],
      activePercent: 100,
      activeCurrentTime: Number(lastTouched?.rec?.currentTime || 0),
      activeDuration: Number(lastTouched?.rec?.duration || 0),
      nextEpisode: null,
      hasNextEpisode: false,
      watchedCount,
      totalCount,
      overallPercent: 100,
      updatedAt: Number(lastTouched?.updatedAt || 0),
    };
  }

  // Find next unwatched episode after reference index cleanly
  const findNextUnwatchedAfter = (startIdx = -1) => {
    for (let i = startIdx + 1; i < sorted.length; i++) {
      const cand = sorted[i];
      const s = Number(cand.season || 1);
      const e = Number(cand.episode || cand.episodeNumber || i + 1);
      const rec = epMap[episodeProgressKey(s, e)];
      const pct = rec ? computeWatchPercent(rec.currentTime, rec.duration) : 0;
      if (pct < WATCH_COMPLETE_PERCENT) return { ...cand, season: s, episode: e };
    }
    for (let i = 0; i <= startIdx && i < sorted.length; i++) {
      const cand = sorted[i];
      const s = Number(cand.season || 1);
      const e = Number(cand.episode || cand.episodeNumber || i + 1);
      const rec = epMap[episodeProgressKey(s, e)];
      const pct = rec ? computeWatchPercent(rec.currentTime, rec.duration) : 0;
      if (pct < WATCH_COMPLETE_PERCENT) return { ...cand, season: s, episode: e };
    }
    return null;
  };

  // 2. Most recently touched episode finished (>= 95%) while unwatched episodes remain -> queue Next Episode!
  if (lastTouched && lastTouched.completed) {
    const nextEp = findNextUnwatchedAfter(lastTouched.idx);
    const overallPct = Math.max(WATCH_START_PERCENT, Math.min(94, Math.round((watchedCount / totalCount) * 100)));
    return {
      status: 'watching',
      activeEpisode: lastTouched.ep,
      activePercent: 100,
      activeCurrentTime: Number(lastTouched.rec?.currentTime || 0),
      activeDuration: Number(lastTouched.rec?.duration || 0),
      nextEpisode: nextEp,
      hasNextEpisode: Boolean(nextEp),
      watchedCount,
      totalCount,
      overallPercent: overallPct,
      updatedAt: lastTouched.updatedAt,
    };
  }

  // 3. Partially watched episode in progress
  if (inProgressBest) {
    const nextEp = findNextUnwatchedAfter(inProgressBest.idx);
    const weightedPct = Math.max(
      inProgressBest.percent,
      Math.min(94, Math.round(((watchedCount + inProgressBest.percent / 100) / totalCount) * 100))
    );
    return {
      status: 'watching',
      activeEpisode: inProgressBest.ep,
      activePercent: inProgressBest.percent,
      activeCurrentTime: Number(inProgressBest.rec?.currentTime || 0),
      activeDuration: Number(inProgressBest.rec?.duration || 0),
      nextEpisode: nextEp,
      hasNextEpisode: false,
      watchedCount,
      totalCount,
      overallPercent: weightedPct,
      updatedAt: inProgressBest.updatedAt,
    };
  }

  // 4. Fallback if legacy progress completed some episodes
  if (watchedCount > 0 && lastCompleted) {
    const nextEp = findNextUnwatchedAfter(lastCompleted.idx);
    const overallPct = Math.max(WATCH_START_PERCENT, Math.min(94, Math.round((watchedCount / totalCount) * 100)));
    return {
      status: 'watching',
      activeEpisode: lastCompleted.ep,
      activePercent: 100,
      activeCurrentTime: Number(lastCompleted.rec?.currentTime || 0),
      activeDuration: Number(lastCompleted.rec?.duration || 0),
      nextEpisode: nextEp,
      hasNextEpisode: Boolean(nextEp),
      watchedCount,
      totalCount,
      overallPercent: overallPct,
      updatedAt: lastCompleted.updatedAt,
    };
  }

  const firstEp = { ...sorted[0], season: Number(sorted[0].season || 1), episode: Number(sorted[0].episode || sorted[0].episodeNumber || 1) };
  return {
    status: 'unwatched',
    activeEpisode: firstEp,
    activePercent: 0,
    activeCurrentTime: 0,
    activeDuration: 0,
    nextEpisode: firstEp,
    hasNextEpisode: false,
    watchedCount: 0,
    totalCount,
    overallPercent: 0,
    updatedAt: 0,
  };
}

export function getMovieWatchStatus(movie) {
  if (!movie) {
    return { status: 'unwatched', percent: 0, currentTime: 0, duration: 0 };
  }

  if (movie.contentType === 'series' && Array.isArray(movie.episodes) && movie.episodes.length > 0) {
    const summary = getSeriesWatchSummary(movie);
    if (summary.status === 'completed') {
      return {
        status: 'completed',
        percent: 100,
        currentTime: summary.activeCurrentTime,
        duration: summary.activeDuration,
      };
    }
    if (summary.status === 'watching') {
      return {
        status: 'watching',
        percent: summary.hasNextEpisode ? summary.overallPercent : summary.activePercent,
        currentTime: summary.activeCurrentTime,
        duration: summary.activeDuration,
      };
    }
    return { status: 'unwatched', percent: 0, currentTime: 0, duration: 0 };
  }

  const prog = getMovieProgress(movie);
  if (!prog) {
    return { status: 'unwatched', percent: 0, currentTime: 0, duration: 0 };
  }

  const percent = computeWatchPercent(prog.currentTime, prog.duration);
  let status = 'unwatched';
  if (percent >= WATCH_COMPLETE_PERCENT) status = 'completed';
  else if (percent >= WATCH_START_PERCENT || Number(prog.currentTime || 0) > 10) status = 'watching';

  return {
    status,
    percent: status === 'watching' ? Math.max(WATCH_START_PERCENT, Math.min(94, percent)) : (status === 'completed' ? 100 : 0),
    currentTime: Number(prog.currentTime || 0),
    duration: Number(prog.duration || 0),
  };
}

/**
 * Applies left-to-right green water-fill (2%–94%) or full green watched tint (>= 95%)
 * across any movie/series card DOM node cleanly without covering buttons or titles.
 */
export function applyWatchProgressToCardElement(cardEl, movie, { surface = 'card' } = {}) {
  if (!cardEl || typeof document === 'undefined') return;
  const movieId = String(movie?.id || movie?._id || '').trim();
  if (movieId) cardEl.dataset.watchMovieId = movieId;

  const targetContainer = surface === 'search'
    ? cardEl
    : (cardEl.querySelector('.movie-card__media, .imdb-explorer-card__media') || cardEl);

  targetContainer.classList.remove('is-card-watched', 'is-card-water-fill');
  targetContainer.style.removeProperty('--watch-pct');
  const existingWater = targetContainer.querySelector(':scope > .card-watch-water');
  if (existingWater) existingWater.remove();
  const existingBadge = targetContainer.querySelector(':scope > .card-watched-pill');
  if (existingBadge) existingBadge.remove();

  if (!movie) return;

  const isSeries = movie.contentType === 'series' && Array.isArray(movie.episodes) && movie.episodes.length > 0;
  let status = 'unwatched';
  let pct = 0;

  if (isSeries) {
    const summary = getSeriesWatchSummary(movie);
    status = summary.status;
    pct = status === 'completed' ? 100 : (summary.hasNextEpisode ? summary.overallPercent : summary.overallPercent || summary.activePercent);
  } else {
    const st = getMovieWatchStatus(movie);
    status = st.status;
    pct = st.percent;
  }

  if (status === 'completed') {
    targetContainer.classList.add('is-card-watched');
    const waterEl = document.createElement('div');
    waterEl.className = 'card-watch-water card-watch-water--complete';
    waterEl.setAttribute('aria-hidden', 'true');
    targetContainer.appendChild(waterEl);

    if (surface !== 'search') {
      const donePill = document.createElement('span');
      donePill.className = 'card-watched-pill';
      donePill.textContent = isSeries ? '✓ Completed' : '✓ Watched';
      donePill.setAttribute('aria-hidden', 'true');
      targetContainer.appendChild(donePill);
    }
  } else if (status === 'watching' && pct >= WATCH_START_PERCENT) {
    const clampedPct = Math.max(WATCH_START_PERCENT, Math.min(94, pct));
    targetContainer.classList.add('is-card-water-fill');
    targetContainer.style.setProperty('--watch-pct', `${clampedPct}%`);
    const waterEl = document.createElement('div');
    waterEl.className = 'card-watch-water';
    waterEl.setAttribute('aria-hidden', 'true');
    targetContainer.appendChild(waterEl);
  }
}
