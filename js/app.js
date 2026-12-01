/**
 * Cinehub Master Application Coordinator & Zero-Reload SPA Router
 * Phase 7 — Pure Vanilla ES6+ (Rules 1-6 Compliant)
 * Features:
 *   - Zero-Reload Soft Navigation between Home View & Movie Details View
 *   - Strict persistence for non-blocking floating player across views
 *   - In-memory catalog & movie caching for instant (0ms) data loading
 *   - Dynamic rendering of Hero Spotlight, Carousels, Continue Watching, Watchlist
 *   - Complete Movie Details View with Synopsis, Specs, Cast, Downloads, Comments
 *   - PWA Service Worker & Native App Install prompts
 */

import { initDataMode, isLowDataMode, applyDataModeToImages } from './data-mode.js';
import { initSearch } from './search.js';
import {
  initFloatingPlayer,
  closeFloatingPlayer,
  playMovieStream,
  playTrailer,
  setPlayerMode,
  getActiveMovie,
  getWatchProgress,
  getWatchlist,
  toggleWatchlist,
  isInWatchlist,
  isPlayerPlaying,
  restorePersistentPlayerState
} from './player.js';
import {
  fetchMoviesCatalog,
  getActiveCatalog,
  getCatalogFetchState,
  getCachedCatalogSnapshot,
  getCanonicalMoviePoster,
  getCanonicalPosterPair,
  normalizeMovie,
  dedupeCastEntries,
  getLowResBackdrop,
  getLowResPoster,
  LOW_DATA_POSTER_PLACEHOLDER,
  MOVIES_CATALOG
} from './catalog.js';
import {
  normalizeStoryGenres,
  matchesTaxonomyFilters,
  mergeCustomTaxonomy,
  collectCatalogFilterPools,
  collectPeoplePools,
  movieMatchesQuickFilter,
  personMatchesFilter,
  computeStreamQualityInfo,
  formatAgeRatingLabel
} from './taxonomy.js';
import { validateCommentFields } from './validation.js';
import { enhanceAllGlassSelects } from './glass-select.js';
import { formatCountryWithFlags } from './countries.js';
import {
  cloneDefaultHomePageConfig,
  normalizeHomePageConfig,
  normalizeHeroSpotlightConfig,
  resolveHeroSpotlightMovies,
  normalizeQuickFilterPill,
  quickFilterPillKey,
  getUniqueSortedAllCatalog,
  DEFAULT_FOOTER_LINKS,
  SOCIAL_PLATFORMS,
  DEFAULT_SOCIAL_LINKS,
  buildSocialPlatformSvg,
  normalizeWelcomePopupConfig,
  formatWelcomeMessageHtml
} from './homepage-defaults.js';
import {
  atomicSwapChildren,
  decodedImageCache,
  escapeHtml,
  loadAndDecodeImage,
  syncImageDecodedState,
  formatDate,
  slugify,
  populateSelectWithOptions
} from './ui-utils.js';
import {
  getMovieWatchStatus,
  getSeriesWatchSummary,
  getEpisodeProgress,
  applyWatchProgressToCardElement,
  WATCH_START_PERCENT,
  WATCH_COMPLETE_PERCENT
} from './watch-state.js';
import {
  initDownloadModal,
  openDownloadModal,
  buildDownloadOptionAnchor
} from './ui-downloads.js';
import {
  enableModernRailScrolling,
  enableVerticalEdgeAutoScroll
} from './ui-scroll.js';

export { enableModernRailScrolling, enableVerticalEdgeAutoScroll };

const SVG_NS = 'http://www.w3.org/2000/svg';
const COMMENTER_KEY = 'cinehub_commenter_info';

// Multi-port fallback (e.g. Live Server on port 5500 pointing to backend on 5000)
const API_BASE = (typeof window !== 'undefined' && (window.location.protocol === 'file:' || (window.location.port && window.location.port !== '5000')))
  ? 'http://localhost:5000'
  : '';

// In-Memory Movie Cache for 0ms Instant Loading (Requirement 3: Low-Data Efficiency)
const movieCache = new Map();
let currentViewedMovie = null;
let heroCarouselIndex = 0;
let heroCarouselTimer = null;
let heroHydrationState = {
  moviesResolved: false,
  moviesOk: false,
  configResolved: false,
  renderedNonEmptyHero: false,
};
let activeContentType = 'all';
const homeFilters = {
  genre: 'all',
  formatMedium: '',
  filmIndustry: '',
  audienceRating: '',
  productionScale: '',
  subGenre: '',
  language: '',
  releaseYear: '',
  resolution: '',
  videoSource: ''
};

function isHomeViewActive() {
  const homeView = $('view-home');
  return Boolean(homeView && !homeView.hidden);
}

function isContentFiltered() {
  return (
    activeContentType === 'movie' ||
    activeContentType === 'series' ||
    (homeFilters.genre && homeFilters.genre !== 'all') ||
    Boolean(homeFilters.formatMedium || homeFilters.filmIndustry || homeFilters.audienceRating || homeFilters.productionScale || homeFilters.subGenre || homeFilters.language || homeFilters.releaseYear || homeFilters.resolution || homeFilters.videoSource) ||
    Boolean($('nav-films-btn')?.classList.contains('active')) ||
    Boolean($('nav-series-btn')?.classList.contains('active'))
  );
}

const $ = (id) => document.getElementById(id);

function buildPersonSkeletonFragment(count = 6, isDirectory = false) {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const card = document.createElement('div');
    card.className = isDirectory ? 'skeleton-person-dir-card' : 'skeleton-person-card';
    card.setAttribute('aria-hidden', 'true');
    card.innerHTML = `
      <div class="skeleton-person-card__avatar skeleton-shimmer"></div>
      <div class="skeleton-person-card__line skeleton-shimmer"></div>
      <div class="skeleton-person-card__line skeleton-person-card__line--short skeleton-shimmer"></div>
    `;
    frag.appendChild(card);
  }
  return frag;
}

function createSvgIcon(width, height, pathD) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute(
    'd',
    pathD && pathD.includes('M')
      ? pathD
      : 'M7.64 4.18C6.31 3.39 4.63 4.35 4.63 5.9V18.1C4.63 19.65 6.31 20.61 7.64 19.82L18.02 13.72C19.33 12.95 19.33 11.05 18.02 10.28L7.64 4.18Z'
  );
  svg.appendChild(path);
  return svg;
}

// ─── Zero-Reload Soft Navigation Router ─────────────────────────────────────
export function navigateToMovie(movieId, pushHistory = true) {
  if (!movieId) return;

  const homeView = $('view-home');
  const movieView = $('view-movie');
  if (!movieView) return;

  // Persistent player remains active across navigation until explicit Close (X);
  // auto-dock to desktop mini-player only when switching to another movie detail page on large viewports
  const activeMovie = getActiveMovie();
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  if (activeMovie && isPlayerPlaying() && !isMobile) {
    const curId = activeMovie.id || activeMovie._id || activeMovie.slug;
    if (curId && String(curId).toLowerCase() !== String(movieId).toLowerCase()) {
      setPlayerMode('minimized');
    }
  }

  // Retrieve from in-memory cache or find in active catalog
  const cached = movieCache.get(movieId.toLowerCase()) ||
                 getActiveCatalog().find((m) => (m.id && m.id.toLowerCase() === movieId.toLowerCase()) ||
                                                (m._id && m._id === movieId) ||
                                                (m.slug && m.slug.toLowerCase() === movieId.toLowerCase()));

  if (pushHistory) {
    history.pushState({ movieId }, '', `movie.html?id=${encodeURIComponent(movieId)}`);
  }

  // Pause Hero auto-swipe cleanly before leaving Home view (prevents transition freeze inside display:none)
  $('hero-banner')?._heroController?.onBackgroundPause?.();

  // Smooth View Transition without page reload
  const personView = $('view-person');
  const dirView = $('view-people-directory');
  if (homeView) homeView.hidden = true;
  if (personView) personView.hidden = true;
  if (dirView) dirView.hidden = true;
  movieView.hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });

  if (cached) {
    currentViewedMovie = cached;
    renderMovieDetailsView(cached);
  } else {
    // Background fetch if not yet in memory
    fetch(`${API_BASE}/api/v1/movies/${encodeURIComponent(movieId)}`)
      .then((r) => r.json())
      .then((json) => {
        if (json && json.data) {
          const norm = normalizeMovie(json.data);
          cacheMovie(norm);
          currentViewedMovie = norm;
          renderMovieDetailsView(norm);
        }
      })
      .catch(() => {
        const fallback = getActiveCatalog()[0];
        if (fallback) {
          currentViewedMovie = fallback;
          renderMovieDetailsView(fallback);
        } else {
          navigateToHome(false);
        }
      });
  }
}

export function navigateToHome(pushHistory = true) {
  const homeView = $('view-home');
  const movieView = $('view-movie');
  const personView = $('view-person');
  if (!homeView) return;

  if (pushHistory) {
    history.pushState(null, '', 'index.html');
  }

  // Dock to mini-player on desktop so Home page is not blocked (mobile keeps floating mode)
  if (isPlayerPlaying() && !window.matchMedia('(max-width: 768px)').matches) {
    setPlayerMode('minimized');
  }

  const dirView = $('view-people-directory');
  if (movieView) movieView.hidden = true;
  if (personView) personView.hidden = true;
  if (dirView) dirView.hidden = true;
  homeView.hidden = false;
  document.title = 'Cinehub — High Performance Streaming';
  window.scrollTo({ top: 0, behavior: 'instant' });

  // Restore & re-snap Hero Spotlight cleanly after returning from SPA Movie view or Back history
  ensureHomeHeroVisibleAndHydrated();
  setTimeout(() => {
    if (isHomeViewActive()) ensureHomeHeroVisibleAndHydrated();
  }, 150);

  renderContinueWatchingRail();
  renderWatchlistNavbar();
}

function ensureHomeHeroVisibleAndHydrated() {
  const heroBanner = $('hero-banner');
  if (heroBanner) heroBanner.style.opacity = '';
  const track = $('hero-track');
  const hasRealSlides = Boolean(track && track.querySelector('.hero__slide:not(#hero-initial-slide)'));
  const catalog = getActiveCatalog();
  if ((!heroHydrationState.renderedNonEmptyHero || !hasRealSlides) && catalog.length) {
    renderHeroSpotlight({ movies: catalog, config: activeHomePageConfig });
  } else if (heroBanner?._heroController) {
    heroBanner._heroController.onForegroundResume?.();
  }
  const activeSlide = $('hero-track')?.querySelector('.hero__slide.is-active-slide');
  if (activeSlide) {
    activeSlide.style.opacity = '';
    const bw = activeSlide.querySelector('.hero__backdrop-wrapper');
    const hc = activeSlide.querySelector('.hero__content');
    if (bw && parseFloat(getComputedStyle(bw).opacity || '1') < 0.9) bw.style.opacity = '1';
    if (hc && parseFloat(getComputedStyle(hc).opacity || '1') < 0.9) hc.style.opacity = '1';
  }
}

function handlePopState() {
  const params = new URLSearchParams(window.location.search);
  const movieId = params.get('id') || params.get('slug');
  const person = params.get('person');
  const view = params.get('view');
  const type = params.get('type');
  const lang = params.get('lang');

  if (view === 'people') {
    navigateToPeopleDirectory(false, lang ? { language: lang } : {});
  } else if (person) {
    navigateToPerson(person, false);
  } else if (movieId) {
    navigateToMovie(movieId, false);
  } else {
    navigateToHome(false);
    if (type === 'movie' || type === 'series') {
      applyContentTypeFilter(type);
    }
    if (lang) {
      homeFilters.language = lang;
      applyHomeFilters();
    }
  }
}

function cacheMovie(movie) {
  if (!movie) return;
  if (movie.id) movieCache.set(movie.id.toLowerCase(), movie);
  if (movie._id) movieCache.set(movie._id.toLowerCase(), movie);
  if (movie.slug) movieCache.set(movie.slug.toLowerCase(), movie);
  if (movie.imdbId) movieCache.set(movie.imdbId.toLowerCase(), movie);
}

// ─── Movie Details View Renderer ─────────────────────────────────────────────
function renderMovieDetailsView(movie) {
  if (!movie) return;
  document.title = `${movie.title} — Cinehub Stream`;

  const isSeries = movie.contentType === 'series';

  // Breadcrumbs
  if ($('bc-category')) $('bc-category').textContent = isSeries ? 'TV Series' : 'Movies';
  if ($('bc-title')) $('bc-title').textContent = movie.title;

  // Hero Backdrop & Poster
  const low = isLowDataMode();
  const backdropImg = $('movie-hero-backdrop') || $('hero-backdrop-img');
  const posterImg = $('movie-poster');

  const highBackdrop = movie.backdropUrl || '';
  const lowBackdrop = movie.backdropLow || getLowResBackdrop(highBackdrop);
  const backdropSrc = low ? lowBackdrop : highBackdrop;
  const { posterNormal, posterLow } = getCanonicalPosterPair(movie);
  const posterSrc = getCanonicalMoviePoster(movie, low);

  if (backdropImg) {
    const picSource = backdropImg.parentElement?.querySelector('source');
    if (picSource) picSource.srcset = backdropSrc || '';
    backdropImg.src = backdropSrc || '';
    backdropImg.decoding = 'async';
    backdropImg.setAttribute('fetchpriority', 'high');
    backdropImg.setAttribute('data-src-normal', highBackdrop || '');
    backdropImg.setAttribute('data-src-low', lowBackdrop || '');
    backdropImg.style.objectPosition = movie.backdropPosition || 'center 20%';
    backdropImg.style.transform = movie.backdropFlip ? 'scaleX(-1)' : '';
    backdropImg.alt = `${movie.title} Backdrop`;
    syncImageDecodedState(backdropImg);
  }
  if (posterImg) {
    if (posterSrc) {
      posterImg.src = posterSrc;
      posterImg.decoding = 'async';
      posterImg.loading = 'eager';
      posterImg.setAttribute('fetchpriority', 'high');
      posterImg.setAttribute('data-src-normal', posterNormal);
      posterImg.setAttribute('data-src-low', posterLow);
      posterImg.alt = `${movie.title} Poster`;
      posterImg.hidden = false;
      syncImageDecodedState(posterImg, LOW_DATA_POSTER_PLACEHOLDER);
    } else {
      posterImg.hidden = true;
    }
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
      ratingBadge.dataset.rating = r;
      ratingBadge.onclick = () => openImdbExplorerModal(r);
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
  if ($('movie-title')) $('movie-title').textContent = movie.title;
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

  // Hero Synopsis Teaser with inline Facebook-style See more... / See less toggle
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

  // Genre Tags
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

  // Actions: Watch Now Button (Liquid Water-Fill / Watched / Next Episode)
  const watchBtn = $('hero-watch-btn');
  if (watchBtn) {
    applyWatchButtonProgressUI(watchBtn, $('hero-watch-btn-text'), movie);
    watchBtn.onclick = () => playMovieHeroTarget(movie);
  }

  // Actions: Trailer Button
  const trailerBtn = $('hero-trailer-btn');
  if (trailerBtn) {
    if (movie.trailerUrl?.trim()) {
      trailerBtn.hidden = false;
      trailerBtn.onclick = () => playTrailer(movie);
    } else {
      trailerBtn.hidden = true;
    }
  }

  // Actions: Download Button (Movies -> open modal; Series -> scroll to Episodes & pulse)
  const dlJumpBtn = $('hero-download-jump-btn');
  const dlSection = $('download-section');
  const downloads = Array.isArray(movie.downloads) ? movie.downloads.filter((d) => d && d.url) : [];
  const isSeriesTitle = movie.contentType === 'series';
  const anyEpisodeDownloads = isSeriesTitle && Array.isArray(movie.episodes) && movie.episodes.some(
    (ep) => Array.isArray(ep?.downloads) && ep.downloads.some((d) => d && String(d.url || '').trim())
  );

  if (dlJumpBtn) {
    if (isSeriesTitle) {
      if (anyEpisodeDownloads || downloads.length > 0) {
        dlJumpBtn.hidden = false;
        dlJumpBtn.onclick = () => {
          const targetSection = anyEpisodeDownloads ? ($('episode-selector') || dlSection) : dlSection;
          if (!targetSection) return;
          targetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
          targetSection.classList.remove('is-highlight-pulse');
          void targetSection.offsetWidth;
          targetSection.classList.add('is-highlight-pulse');
          clearTimeout(targetSection._pulseTimer);
          targetSection._pulseTimer = setTimeout(() => {
            targetSection.classList.remove('is-highlight-pulse');
          }, 1250);
        };
      } else {
        dlJumpBtn.hidden = true;
      }
    } else if (downloads.length > 0) {
      dlJumpBtn.hidden = false;
      dlJumpBtn.onclick = () => openDownloadModal(movie.title, downloads);
    } else {
      dlJumpBtn.hidden = true;
    }
  }

  if (dlSection) {
    dlSection.dataset.hasDownloads = downloads.length ? '1' : '';
    if (downloads.length) {
      dlSection.hidden = false;
      dlSection.style.display = 'flex';
      const dlList = $('download-links-list');
      if (dlList) {
        const frag = document.createDocumentFragment();
        downloads.forEach((d) => {
          const anchor = buildDownloadOptionAnchor(d);
          if (anchor) frag.appendChild(anchor);
        });
        dlList.replaceChildren(frag);
      }
    } else {
      dlSection.hidden = true;
      dlSection.style.display = 'none';
    }
  }

  // Actions: Watchlist Button
  const wlBtn = $('watchlist-toggle-btn');
  if (wlBtn) {
    const inList = isInWatchlist(movie.id || movie._id);
    wlBtn.textContent = inList ? '♥ In Watchlist' : '♡ Add to Watchlist';
    wlBtn.classList.toggle('btn--primary', inList);
    wlBtn.classList.toggle('btn--glass', !inList);
    wlBtn.onclick = () => {
      const active = toggleWatchlist(movie.id || movie._id);
      wlBtn.textContent = active ? '♥ In Watchlist' : '♡ Add to Watchlist';
      wlBtn.classList.toggle('btn--primary', active);
      wlBtn.classList.toggle('btn--glass', !active);
    };
  }

  // TV Series Episode Selector
  renderTvEpisodes(movie);

  // Related Movies Rail (Clicking any related card triggers Zero-Reload soft navigation!)
  renderRelatedMoviesRail(movie);

  // Public Community Discussion (Comments)
  renderMovieComments(movie);

  // Trigger view counter on visit
  fetch(`${API_BASE}/api/v1/movies/${encodeURIComponent(movie.id || movie._id)}/view`, { method: 'POST' }).catch(() => {});
}

// ─── Shared Watch-Button Progress & Hero Playback Helpers ────────────────────
function playMovieHeroTarget(movie) {
  if (!movie) return;
  if (movie.contentType === 'series' && Array.isArray(movie.episodes) && movie.episodes.length > 0) {
    const summary = getSeriesWatchSummary(movie);
    if (summary.hasNextEpisode && summary.nextEpisode) {
      playMovieStream(movie, {
        season: summary.nextEpisode.season,
        episode: summary.nextEpisode.episode,
        forceStartTime: 0,
        autoPlay: true,
      });
      return;
    }
    if (summary.activeEpisode) {
      playMovieStream(movie, {
        season: summary.activeEpisode.season,
        episode: summary.activeEpisode.episode,
        autoPlay: true,
      });
      return;
    }
    const first = movie.episodes[0];
    playMovieStream(movie, {
      season: Number(first?.season || 1),
      episode: Number(first?.episode || first?.episodeNumber || 1),
      autoPlay: true,
    });
    return;
  }
  playMovieStream(movie);
}

function applyWatchButtonProgressUI(btn, labelEl, movie) {
  if (!btn || !movie) return;
  const movieId = String(movie.id || movie._id || '').trim();
  if (movieId) btn.dataset.watchBtnMovieId = movieId;

  btn.classList.remove('is-water-filling', 'is-watched-complete', 'is-next-episode');
  btn.style.removeProperty('--watch-pct');
  const txtTarget = labelEl || btn.querySelector('span');

  const isSeries = movie.contentType === 'series' && Array.isArray(movie.episodes) && movie.episodes.length > 0;
  if (isSeries) {
    const summary = getSeriesWatchSummary(movie);
    if (summary.status === 'completed') {
      btn.classList.add('is-watched-complete');
      if (txtTarget) txtTarget.textContent = 'Completed ✓';
      return;
    }
    if (summary.hasNextEpisode && summary.nextEpisode) {
      btn.classList.add('is-next-episode');
      if (txtTarget) txtTarget.textContent = `Next: S${summary.nextEpisode.season} E${summary.nextEpisode.episode}`;
      return;
    }
    if (summary.status === 'watching' && summary.activePercent >= WATCH_START_PERCENT && summary.activePercent < WATCH_COMPLETE_PERCENT) {
      const pct = Math.max(WATCH_START_PERCENT, Math.min(94, summary.activePercent));
      btn.classList.add('is-water-filling');
      btn.style.setProperty('--watch-pct', `${pct}%`);
      const epTag = summary.activeEpisode ? `S${summary.activeEpisode.season} E${summary.activeEpisode.episode}` : '';
      if (txtTarget) txtTarget.textContent = epTag ? `Resume ${epTag} • ${pct}%` : `Resume • ${pct}%`;
      return;
    }
    if (txtTarget) txtTarget.textContent = 'Watch Now';
    return;
  }

  const st = getMovieWatchStatus(movie);
  if (st.status === 'completed') {
    btn.classList.add('is-watched-complete');
    if (txtTarget) txtTarget.textContent = 'Watched ✓';
  } else if (st.status === 'watching' && st.percent >= WATCH_START_PERCENT) {
    btn.classList.add('is-water-filling');
    btn.style.setProperty('--watch-pct', `${st.percent}%`);
    if (txtTarget) txtTarget.textContent = `Resume • ${st.percent}%`;
  } else {
    if (txtTarget) txtTarget.textContent = 'Watch Now';
  }
}

function syncAllVisibleWatchProgressUI() {
  const catalog = getActiveCatalog();
  if (currentViewedMovie) {
    applyWatchButtonProgressUI($('hero-watch-btn'), $('hero-watch-btn-text'), currentViewedMovie);
    if (!$('view-movie')?.hidden && currentViewedMovie.contentType === 'series') {
      syncTvEpisodeGridProgressUI(currentViewedMovie);
    }
  }
  document.querySelectorAll('#hero-track .btn--play[data-watch-btn-movie-id]').forEach((btn) => {
    const m = findWatchlistMovie(catalog, btn.dataset.watchBtnMovieId);
    if (m) applyWatchButtonProgressUI(btn, btn.querySelector('span'), m);
  });
  document.querySelectorAll('[data-watch-movie-id]').forEach((cardEl) => {
    if (cardEl.closest('#continue-watching-rail')) return;
    const m = findWatchlistMovie(catalog, cardEl.dataset.watchMovieId);
    if (!m) return;
    const surface = cardEl.classList.contains('search-item') ? 'search' : 'card';
    applyWatchProgressToCardElement(cardEl, m, { surface });
  });
}

function syncTvEpisodeGridProgressUI(movie) {
  const gridWrap = $('episode-grid');
  if (!gridWrap || !movie) return;
  const movieId = movie.id || movie._id;
  gridWrap.querySelectorAll('.episode-btn').forEach((epCard) => {
    const sNum = Number(epCard.dataset.season || 1);
    const eNum = Number(epCard.dataset.episode || 1);
    const epProg = getEpisodeProgress(movieId, sNum, eNum);
    epCard.classList.remove('is-ep-watched', 'is-ep-watching');
    epCard.style.removeProperty('--ep-watch-pct');
    const progPill = epCard.querySelector('.ep-progress-badge');
    if (epProg && epProg.percent >= WATCH_COMPLETE_PERCENT) {
      epCard.classList.add('is-ep-watched');
      if (progPill) { progPill.textContent = '✓'; progPill.hidden = false; }
    } else if (epProg && epProg.percent >= WATCH_START_PERCENT) {
      epCard.classList.add('is-ep-watching');
      epCard.style.setProperty('--ep-watch-pct', `${epProg.percent}%`);
      if (progPill) { progPill.textContent = `${epProg.percent}%`; progPill.hidden = false; }
    } else if (progPill) {
      progPill.hidden = true;
    }
  });
}

// ─── TV Series Episode Grid ──────────────────────────────────────────────────
function renderTvEpisodes(movie) {
  const container = $('episode-selector');
  const tabsWrap = $('season-tabs');
  const gridWrap = $('episode-grid');
  if (!container || !tabsWrap || !gridWrap) return;

  const isSeries = movie.contentType === 'series';
  const episodes = Array.isArray(movie.episodes) ? movie.episodes : [];
  container.dataset.hasEpisodes = isSeries && episodes.length ? '1' : '';

  if (!isSeries || !episodes.length) {
    container.hidden = true;
    container.style.display = 'none';
    return;
  }

  container.hidden = false;
  container.style.display = 'flex';

  const seasons = {};
  episodes.forEach((ep, idx) => {
    const s = Math.max(1, Number(ep.season || 1));
    if (!seasons[s]) seasons[s] = [];
    seasons[s].push({ ...ep, season: s, episode: Math.max(1, Number(ep.episode || ep.episodeNumber || idx + 1)) });
  });

  const seasonKeys = Object.keys(seasons).sort((a, b) => Number(a) - Number(b));
  seasonKeys.forEach((sKey) => {
    seasons[sKey].sort((a, b) => a.episode - b.episode);
  });

  const summary = getSeriesWatchSummary(movie);
  const preferredEp = summary.hasNextEpisode && summary.nextEpisode
    ? summary.nextEpisode
    : (summary.activeEpisode || null);
  let activeSeason = preferredEp && seasons[String(preferredEp.season)]
    ? String(preferredEp.season)
    : (seasonKeys[0] || '1');

  function renderGrid(sNum) {
    const eps = seasons[sNum] || [];
    const frag = document.createDocumentFragment();
    const movieId = movie.id || movie._id;

    eps.forEach((ep, idx) => {
      const s = Number(ep.season || sNum || 1);
      const e = Number(ep.episode || idx + 1);
      const epDownloads = Array.isArray(ep.downloads) ? ep.downloads.filter((d) => d && String(d.url || '').trim()) : [];
      const epProg = getEpisodeProgress(movieId, s, e);
      const isHighlighted = preferredEp ? (Number(preferredEp.season) === s && Number(preferredEp.episode) === e) : idx === 0;

      const card = document.createElement('div');
      card.className = `episode-btn${isHighlighted ? ' is-active' : ''}`;
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
      card.dataset.season = String(s);
      card.dataset.episode = String(e);
      card.setAttribute('aria-label', `Play Season ${s} Episode ${e}: ${ep.title || `Episode ${e}`}`);

      const epTitleText = ep.title || `Episode ${e}`;
      const dlButtonHtml = epDownloads.length > 0
        ? `<button type="button" class="episode-dl-icon-btn" aria-label="Download ${escapeHtml(movie.title)} S${s} E${e}" title="Download S${s} E${e} (${epDownloads.length} mirror${epDownloads.length === 1 ? '' : 's'})"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg></button>`
        : '';

      card.innerHTML = `
        <span class="ep-num">E${e}</span>
        <span class="ep-title">${escapeHtml(epTitleText)}</span>
        <span class="ep-progress-badge" hidden></span>
        ${ep.duration ? `<span class="ep-dur">${escapeHtml(ep.duration)}</span>` : ''}
        ${dlButtonHtml}
      `;

      if (epProg && epProg.percent >= WATCH_COMPLETE_PERCENT) {
        card.classList.add('is-ep-watched');
        const pill = card.querySelector('.ep-progress-badge');
        if (pill) { pill.textContent = '✓'; pill.hidden = false; }
      } else if (epProg && epProg.percent >= WATCH_START_PERCENT) {
        card.classList.add('is-ep-watching');
        card.style.setProperty('--ep-watch-pct', `${epProg.percent}%`);
        const pill = card.querySelector('.ep-progress-badge');
        if (pill) { pill.textContent = `${epProg.percent}%`; pill.hidden = false; }
      }

      const activateEpisode = () => {
        gridWrap.querySelectorAll('.episode-btn').forEach((b) => b.classList.remove('is-active'));
        card.classList.add('is-active');
        playMovieStream(movie, { season: s, episode: e });
      };

      card.addEventListener('click', (evt) => {
        if (evt.target.closest('.episode-dl-icon-btn')) return;
        activateEpisode();
      });
      card.addEventListener('keydown', (evt) => {
        if (evt.target.closest('.episode-dl-icon-btn')) return;
        if (evt.key === 'Enter' || evt.key === ' ') {
          evt.preventDefault();
          activateEpisode();
        }
      });

      const dlIconBtn = card.querySelector('.episode-dl-icon-btn');
      if (dlIconBtn) {
        dlIconBtn.addEventListener('click', (evt) => {
          evt.stopPropagation();
          openDownloadModal(`${movie.title} — S${s} E${e}`, epDownloads);
        });
      }

      frag.appendChild(card);
    });

    gridWrap.replaceChildren(frag);
  }

  tabsWrap.innerHTML = seasonKeys.map((s) => `
    <button type="button" class="season-tab ${s === activeSeason ? 'is-active' : ''}" data-season="${s}">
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

// ─── Smart Recommendations Engine (Phase 9 Milestone G2) ───────────────────
export function getSmartRecommendations(movie, catalog, maxCount = 10) {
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
function renderRelatedMoviesRail(movie) {
  const rail = $('related-rail');
  if (!rail) return;

  const catalog = getActiveCatalog();
  const related = getSmartRecommendations(movie, catalog, 10);

  if (!related.length) {
    $('related-section')?.setAttribute('hidden', '');
    return;
  }
  $('related-section')?.removeAttribute('hidden');

  rail.innerHTML = '';
  const fragment = document.createDocumentFragment();
  related.forEach((m, idx) => fragment.appendChild(buildMovieCard(m, { eager: idx < 8, highPriority: idx < 4 })));
  rail.appendChild(fragment);
}

// ─── Person Profile View Controller (Phase 9 Milestone G2) ───────────────────
export async function navigateToPerson(personNameOrSlug, pushHistory = true) {
  if (!personNameOrSlug) return;
  const personView = $('view-person');
  const homeView = $('view-home');
  const movieView = $('view-movie');
  if (!personView) return;

  const slug = slugify(personNameOrSlug);
  if (pushHistory) {
    history.pushState({ person: slug }, '', `index.html?person=${encodeURIComponent(slug)}`);
  }

  // Auto-dock playing video so user can browse filmographies uninterrupted
  if (isPlayerPlaying()) {
    setPlayerMode('minimized');
  }

  const dirView = $('view-people-directory');
  if (homeView) homeView.hidden = true;
  if (movieView) movieView.hidden = true;
  if (dirView) dirView.hidden = true;
  personView.hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });

  // Setup Back Button
  const backBtn = $('person-back-btn');
  if (backBtn) {
    backBtn.onclick = () => {
      if (currentViewedMovie) {
        navigateToMovie(currentViewedMovie.id || currentViewedMovie._id);
      } else {
        navigateToHome();
      }
    };
  }

  // Temporary skeleton UI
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

    const catalog = getActiveCatalog();
    const cleanSearch = String(personNameOrSlug).toLowerCase().replace(/-/g, ' ').trim();

    let matchedMovies = [];
    if (person && Array.isArray(person.movies) && person.movies.length) {
      matchedMovies = person.movies.map((pm) => {
        const found = catalog.find((c) =>
          String(c.id || c._id).toLowerCase() === String(pm.movieId).toLowerCase() ||
          c.title.toLowerCase() === pm.title.toLowerCase() ||
          c.slug === pm.slug
        );
        const { posterNormal, posterLow } = getCanonicalPosterPair(pm);
        return found || {
          id: pm.movieId,
          title: pm.title,
          slug: pm.slug,
          year: pm.year,
          quality: 'HD',
          rating: '8.0',
          posterNormal,
          posterLow,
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

        const container = document.createElement('div');
        container.className = 'filmography-years-container';

        sortedYears.forEach((yearKey) => {
          const yearMovies = yearMap.get(yearKey);
          const yearGroup = document.createElement('div');
          yearGroup.className = 'filmography-year-group';

          const yearHeader = document.createElement('div');
          yearHeader.className = 'filmography-year-header';
          yearHeader.innerHTML = `
            <div class="filmography-year-pill-wrap">
              <span class="filmography-year-pill">${yearKey}</span>
              <span class="filmography-year-count">${yearMovies.length} ${yearMovies.length === 1 ? 'Title' : 'Titles'}</span>
            </div>
            <div class="filmography-year-line"></div>
          `;
          yearGroup.appendChild(yearHeader);

          const yearGrid = document.createElement('div');
          yearGrid.className = 'movies-grid';
          yearMovies.forEach((m) => yearGrid.appendChild(buildMovieCard(m)));
          yearGroup.appendChild(yearGrid);

          container.appendChild(yearGroup);
        });

        grid.appendChild(container);
      } else {
        grid.innerHTML = `<div class="catalog-empty">No streaming titles currently in Cinehub starring ${name}.</div>`;
      }
    }
  } catch (err) {
    if (grid) grid.innerHTML = `<div class="catalog-empty">Error loading filmography for ${personNameOrSlug}.</div>`;
  }
}

// ─── PHASE 10: Home People Discovery Rail & Directory Router ─────────────────
function getFallbackPeople(filter = 'all', query = '', sort = 'name', language = '') {
  const catalog = getActiveCatalog();
  const map = new Map();

  const KNOWN_ACTRESSES = new Set([
    'zendaya', 'anne hathaway', 'ana de armas', 'charlize theron', 'rebecca ferguson',
    'jessica chastain', 'emily blunt', 'zoe kravitz', 'hailee steinfeld', 'jennifer connelly'
  ]);

  catalog.forEach((m) => {
    // Cast members
    if (Array.isArray(m.cast)) {
      m.cast.forEach((c) => {
        const name = typeof c === 'object' && c !== null ? c.name : c;
        if (!name || String(name).trim().length < 2) return;
        const cleanName = String(name).trim();
        const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        const isActress = KNOWN_ACTRESSES.has(cleanName.toLowerCase());
        const role = isActress ? 'actress' : 'actor';

        if (!map.has(slug)) {
          map.set(slug, {
            name: cleanName,
            slug,
            roles: [role],
            profileUrl: (typeof c === 'object' && c !== null && c.profileUrl) ? c.profileUrl : '',
            movies: [m],
            industry: 'Hollywood',
          });
        } else {
          const p = map.get(slug);
          if (!p.profileUrl && typeof c === 'object' && c?.profileUrl) {
            p.profileUrl = c.profileUrl;
          }
          if (!p.movies.some((x) => (x.id || x._id) === (m.id || m._id))) {
            p.movies.push(m);
          }
        }
      });
    }

    // Directors
    if (m.director && m.director.trim() && m.director.toUpperCase() !== 'N/A') {
      m.director.split(',').forEach((d) => {
        const cleanName = d.trim();
        if (!cleanName || cleanName.length < 2) return;
        const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        if (!map.has(slug)) {
          map.set(slug, {
            name: cleanName,
            slug,
            roles: ['director'],
            profileUrl: '',
            movies: [m],
            industry: 'Hollywood',
          });
        } else {
          const p = map.get(slug);
          if (!p.roles.includes('director')) p.roles.push('director');
          if (!p.movies.some((x) => (x.id || x._id) === (m.id || m._id))) {
            p.movies.push(m);
          }
        }
      });
    }
  });

  let list = Array.from(map.values());

  if (query) {
    const q = query.toLowerCase().trim();
    list = list.filter((p) => p.name.toLowerCase().includes(q));
  }

  if (language) {
    const langLower = language.toLowerCase().trim();
    list = list.filter((p) =>
      p.movies.some((m) => String(m.language || '').toLowerCase().includes(langLower))
    );
  }

  if (filter && filter !== 'all') {
    const fLower = filter.toLowerCase();
    if (fLower.startsWith('role:')) {
      const r = fLower.replace('role:', '').trim();
      list = list.filter((p) => p.roles.some((role) => role.toLowerCase() === r));
    } else if (fLower.startsWith('industry:')) {
      const ind = fLower.replace('industry:', '').trim();
      list = list.filter((p) => (p.industry || 'hollywood').toLowerCase() === ind);
    } else if (fLower === 'actor' || fLower === 'actress' || fLower === 'director') {
      list = list.filter((p) => p.roles.some((role) => role.toLowerCase() === fLower));
    }
  }

  if (sort === 'movies') {
    list.sort((a, b) => b.movies.length - a.movies.length);
  } else {
    list.sort((a, b) => a.name.localeCompare(b.name));
  }

  return list;
}

function applyElementOffset(el, item) {
  if (!el) return;
  const ox = Number(item?.offsetX) || 0;
  const oy = Number(item?.offsetY) || 0;
  if (ox !== 0 || oy !== 0) {
    el.style.translate = `${Math.round(ox)}px ${Math.round(oy)}px`;
  } else {
    el.style.translate = '';
  }
}

let activeHomePageConfig = cloneDefaultHomePageConfig();
let activePeopleHomeFilter = 'all';
let publicPeopleList = [];

function getActiveQuickFilterSelection() {
  if (homeFilters.genre && homeFilters.genre !== 'all') return { category: 'storyGenre', value: homeFilters.genre };
  if (homeFilters.formatMedium) return { category: 'formatMedium', value: homeFilters.formatMedium };
  if (homeFilters.filmIndustry) return { category: 'filmIndustry', value: homeFilters.filmIndustry };
  if (homeFilters.audienceRating) return { category: 'ageRating', value: homeFilters.audienceRating };
  if (homeFilters.productionScale) return { category: 'productionScale', value: homeFilters.productionScale };
  if (homeFilters.subGenre) return { category: 'subGenre', value: homeFilters.subGenre };
  if (homeFilters.language) return { category: 'language', value: homeFilters.language };
  if (homeFilters.releaseYear) return { category: 'releaseYear', value: String(homeFilters.releaseYear) };
  if (homeFilters.resolution) return { category: 'resolution', value: homeFilters.resolution };
  if (homeFilters.videoSource) return { category: 'videoSource', value: homeFilters.videoSource };
  return { category: 'all', value: 'all' };
}

function renderHomeGenrePills(config = activeHomePageConfig, movies = getActiveCatalog()) {
  const container = document.querySelector('.genre-rail__container');
  if (!container) return;

  const catalog = Array.isArray(movies) ? movies : [];
  const rawPills = Array.isArray(config?.genrePills) ? config.genrePills : [];
  const pillOffsets = config?.genrePillOffsets && typeof config.genrePillOffsets === 'object'
    ? config.genrePillOffsets
    : {};

  // Auto-prune any pinned pill that matches 0 published titles so dead filters never appear
  const livePills = rawPills
    .map(normalizeQuickFilterPill)
    .filter((pill) => pill && catalog.some((m) => movieMatchesQuickFilter(m, pill)));

  const activeSel = getActiveQuickFilterSelection();
  const activeKey = `${activeSel.category.toLowerCase()}:${String(activeSel.value || 'all').toLowerCase()}`;

  const frag = document.createDocumentFragment();

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = 'genre-pill';
  allBtn.dataset.category = 'all';
  allBtn.dataset.value = 'all';
  allBtn.setAttribute('data-genre', 'all');
  allBtn.textContent = 'All';
  if (activeSel.category === 'all') allBtn.classList.add('active');
  frag.appendChild(allBtn);

  livePills.forEach((pill) => {
    const pillKey = quickFilterPillKey(pill);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'genre-pill';
    btn.dataset.category = pill.category;
    btn.dataset.value = pill.value;
    if (pill.category === 'storyGenre') btn.setAttribute('data-genre', pill.value);
    btn.textContent = pill.category === 'ageRating'
      ? formatAgeRatingLabel(pill.label || pill.value)
      : (pill.label || pill.value);
    applyElementOffset(btn, pillOffsets[pillKey] || pillOffsets[pill.label]);
    if (pillKey === activeKey) {
      btn.classList.add('active');
    }
    frag.appendChild(btn);
  });

  atomicSwapChildren(container, frag, { preserveHeight: true, fade: false });
}

function buildSectionHeaderEl(titleText, subtitleText, headingId = '', isTrending = false, extraRightEl = null) {
  const header = document.createElement('div');
  header.className = 'catalog-section__header';

  const titleGroup = document.createElement('div');
  titleGroup.className = 'catalog-section__title-wrap';
  const titleRow = document.createElement('div');
  titleRow.className = 'catalog-section__title-group';

  const indicator = document.createElement('span');
  indicator.className = 'section-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  titleRow.appendChild(indicator);

  const h2 = document.createElement('h2');
  if (headingId) h2.id = headingId;

  if (isTrending) {
    h2.className = 'catalog-section__title catalog-section__title--trending';
    h2.setAttribute('aria-label', 'Trending');
    h2.innerHTML = `
      <span class="trending-lockup">
        <svg class="trending-lockup__flame" viewBox="0 0 36 42" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="trending-flame-main" x1="18" y1="2" x2="18" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#ff5e3a" />
              <stop offset="50%" stop-color="#eb121b" />
              <stop offset="100%" stop-color="#9e0008" />
            </linearGradient>
            <linearGradient id="trending-core-main" x1="18" y1="16" x2="18" y2="39" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#ff9138" />
              <stop offset="100%" stop-color="#f22916" />
            </linearGradient>
          </defs>
          <path d="M22.2 2.2C20.5 7.4 15.6 10.6 12.2 15.8C8.6 21.4 8.8 27.6 11.4 31.8C8.7 30 6.8 26.5 6.8 22C6.8 18.8 7.8 15.8 9.2 13.8C4.4 17 2 22.4 2 27.4C2 35.4 8.9 40.4 17.8 40.4C26.7 40.4 33.6 35.1 33.6 26.8C33.6 21.2 31 16 26.6 12.8C27.5 16.5 26.8 19.6 24.4 21.6C25.2 15.5 24 8.6 22.2 2.2Z" fill="url(#trending-flame-main)" />
          <path d="M18.8 17.2C17.2 20.6 14 23.2 14 27.6C14 31.8 16.8 35.2 20.8 36.2C17.2 37.8 12.8 35.6 12.2 30.8C11.6 26.4 14.8 22.1 18.8 17.2Z" fill="url(#trending-core-main)" />
        </svg>
        <span class="trending-lockup__text">Trending</span>
      </span>
    `;
  } else {
    h2.className = 'catalog-section__title';
    h2.textContent = titleText;
  }

  titleRow.appendChild(h2);
  titleGroup.appendChild(titleRow);

  if (subtitleText) {
    const sub = document.createElement('span');
    sub.className = 'catalog-section__subtitle';
    sub.textContent = subtitleText;
    titleGroup.appendChild(sub);
  }

  header.appendChild(titleGroup);

  if (extraRightEl) {
    header.appendChild(extraRightEl);
  }

  return header;
}

export async function initPeopleDiscoveryRail() {
  const rail = $('people-discovery-rail');
  const pillsWrap = $('home-people-pills');
  const exploreBtn = $('explore-all-people-btn');

  if (!rail) return;

  if (exploreBtn) {
    exploreBtn.onclick = () => navigateToPeopleDirectory();
  }

  // Ensure we know the live DB people pool so dead pinned pills are pruned automatically
  if (!publicPeopleList.length) {
    try {
      const res = await fetch(`${API_BASE}/api/v1/people?limit=1000`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.data)) publicPeopleList = json.data;
      }
    } catch {}
  }

  const rawConfigured = Array.isArray(activeHomePageConfig?.peoplePills) ? activeHomePageConfig.peoplePills : [];
  const livePeoplePills = rawConfigured.filter(
    (p) => p && p.filter && p.filter !== 'all' && publicPeopleList.some((person) => personMatchesFilter(person, p.filter))
  );
  const configuredPills = [{ label: 'All Stars', filter: 'all' }, ...livePeoplePills];

  if (!configuredPills.some((p) => p.filter === activePeopleHomeFilter)) {
    activePeopleHomeFilter = 'all';
  }

  if (pillsWrap) {
    const pillsFrag = document.createDocumentFragment();
    configuredPills.forEach((pillCfg) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `people-pill${pillCfg.filter === activePeopleHomeFilter ? ' is-active' : ''}`;
      btn.dataset.filter = pillCfg.filter;
      btn.textContent = pillCfg.label;
      btn.addEventListener('click', () => {
        pillsWrap.querySelectorAll('.people-pill').forEach((p) => p.classList.remove('is-active'));
        btn.classList.add('is-active');
        activePeopleHomeFilter = pillCfg.filter || 'all';
        renderHomePeople();
      });
      pillsFrag.appendChild(btn);
    });
    atomicSwapChildren(pillsWrap, pillsFrag, { preserveHeight: true, fade: false });
    enableModernRailScrolling(pillsWrap);
  }

  const renderPeopleCardsIntoRail = (people) => {
    if (!people.length) {
      const empty = document.createElement('div');
      empty.className = 'catalog-empty';
      empty.style.padding = '16px';
      empty.textContent = publicPeopleList.length ? 'No stars found for this category.' : 'No people profiles published yet.';
      atomicSwapChildren(rail, [empty], { preserveHeight: true, fade: true });
      return;
    }

    const tpl = document.createElement('template');
    tpl.innerHTML = people.map((p) => {
      const initial = (p.name || '?').charAt(0).toUpperCase();
      const count = Array.isArray(p.movies) ? p.movies.length : 1;
      const role = (p.roles?.[0] || 'actor').toUpperCase();
      const photoHtml = p.profileUrl
        ? `<img class="person-discovery-avatar-img" src="${p.profileUrl}" alt="${p.name}" loading="lazy" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';">
           <div class="person-discovery-avatar-fallback" style="display:none;" aria-hidden="true">${initial}</div>`
        : `<div class="person-discovery-avatar-fallback" aria-hidden="true">${initial}</div>`;

      return `
        <div class="person-discovery-card" data-slug="${p.slug}" title="${p.name} (${role})">
          <div class="person-discovery-avatar-wrap">
            ${photoHtml}
          </div>
          <div class="person-discovery-name">${p.name}</div>
          <div class="person-discovery-role">${role}</div>
          <div class="person-discovery-titles">${count} ${count === 1 ? 'title' : 'titles'}</div>
        </div>
      `;
    }).join('');

    tpl.content.querySelectorAll('.person-discovery-card').forEach((card) => {
      card.addEventListener('click', () => {
        const slug = card.dataset.slug;
        if (slug) navigateToPerson(slug);
      });
    });
    atomicSwapChildren(rail, tpl.content, { preserveHeight: true, fade: true });
    enableModernRailScrolling(rail);
  };

  const renderHomePeople = async () => {
    // Zero-CLS Instant In-Memory Path when people pool is already cached
    if (publicPeopleList.length > 0) {
      const matched = publicPeopleList
        .filter((person) => activePeopleHomeFilter === 'all' || personMatchesFilter(person, activePeopleHomeFilter))
        .slice(0, 25);
      renderPeopleCardsIntoRail(matched);
      return;
    }

    // Async Network Path: lock height + pure-CSS skeleton cards matching exact card geometry
    atomicSwapChildren(rail, buildPersonSkeletonFragment(6, false), { preserveHeight: true, fade: false });

    const params = new URLSearchParams();
    if (activePeopleHomeFilter.startsWith('role:')) {
      params.set('role', activePeopleHomeFilter.replace('role:', ''));
    } else if (activePeopleHomeFilter.startsWith('industry:')) {
      params.set('industry', activePeopleHomeFilter.replace('industry:', ''));
    }
    params.set('limit', '25');

    let people = [];
    try {
      const res = await fetch(`${API_BASE}/api/v1/people?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.data) && json.data.length) people = json.data;
      }
    } catch {}

    if (!people.length) {
      people = getFallbackPeople(activePeopleHomeFilter);
    }

    renderPeopleCardsIntoRail(people);
  };

  renderHomePeople();
}

export async function navigateToPeopleDirectory(pushHistory = true, options = {}) {
  const dirView = $('view-people-directory');
  const homeView = $('view-home');
  const movieView = $('view-movie');
  const personView = $('view-person');

  if (!dirView) return;

  const langVal = typeof options?.language === 'string' ? options.language.trim() : '';

  if (pushHistory) {
    const targetUrl = langVal
      ? `index.html?view=people&language=${encodeURIComponent(langVal)}`
      : 'index.html?view=people';
    history.pushState({ directory: true, language: langVal }, '', targetUrl);
  }

  // Auto-dock playing video so user can browse directory uninterrupted
  if (isPlayerPlaying()) {
    setPlayerMode('minimized');
  }

  if (homeView) homeView.hidden = true;
  if (movieView) movieView.hidden = true;
  if (personView) personView.hidden = true;
  dirView.hidden = false;
  document.title = langVal ? `${langVal} People Directory — Cinehub` : 'People Directory — Cinehub';
  window.scrollTo({ top: 0, behavior: 'instant' });

  // Back button
  const backBtn = $('directory-back-btn');
  if (backBtn) {
    backBtn.onclick = () => navigateToHome();
  }

  // Bind directory controls
  const searchInput = $('dir-search-input');
  const roleSelect = $('dir-role-select');
  const industrySelect = $('dir-industry-select');
  const langSelect = $('dir-language-select');
  const sortSelect = $('dir-sort-select');

  if (langSelect && typeof options?.language === 'string') {
    langSelect.value = langVal;
  }

  let debounceTimer;
  if (searchInput && !searchInput._bound) {
    searchInput._bound = true;
    searchInput.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => loadPeopleDirectory(), 250);
    });
  }
  if (roleSelect && !roleSelect._bound) {
    roleSelect._bound = true;
    roleSelect.addEventListener('change', () => loadPeopleDirectory());
  }
  if (industrySelect && !industrySelect._bound) {
    industrySelect._bound = true;
    industrySelect.addEventListener('change', () => loadPeopleDirectory());
  }
  if (langSelect && !langSelect._bound) {
    langSelect._bound = true;
    langSelect.addEventListener('change', () => loadPeopleDirectory());
  }
  if (sortSelect && !sortSelect._bound) {
    sortSelect._bound = true;
    sortSelect.addEventListener('change', () => loadPeopleDirectory());
  }

  loadPeopleDirectory();
}

async function loadPeopleDirectory() {
  const grid = $('people-directory-grid');
  const countBar = $('directory-count');
  if (!grid) return;

  const q = $('dir-search-input')?.value.trim() || '';
  const role = $('dir-role-select')?.value.trim() || '';
  const industry = $('dir-industry-select')?.value.trim() || '';
  const language = $('dir-language-select')?.value.trim() || '';
  const sort = $('dir-sort-select')?.value || 'name';
  const hasActiveDirFilter = Boolean(q || role || industry || language);

  grid.style.minHeight = '';
  atomicSwapChildren(grid, buildPersonSkeletonFragment(hasActiveDirFilter ? 4 : 8, true), { preserveHeight: false, fade: false });

  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (role) params.set('role', role);
  if (industry) params.set('industry', industry);
  if (language) params.set('language', language);
  if (sort) params.set('sort', sort);
  params.set('limit', '100');

  try {
    let people = [];
    try {
      const res = await fetch(`${API_BASE}/api/v1/people?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.data) && json.data.length) people = json.data;
      }
    } catch {}

    if (!people.length) {
      people = getFallbackPeople(role || industry || 'all', q, sort, language);
    }

    if (countBar) {
      countBar.textContent = `Showing ${people.length} cinema personalities`;
    }

    if (!people.length) {
      const empty = document.createElement('div');
      empty.className = 'catalog-empty';
      empty.textContent = 'No people found matching your filters.';
      atomicSwapChildren(grid, [empty], { preserveHeight: false, fade: true });
      return;
    }

    const tpl = document.createElement('template');
    tpl.innerHTML = people.map((p) => {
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

    tpl.content.querySelectorAll('.person-dir-card').forEach((card) => {
      card.addEventListener('click', () => {
        const slug = card.dataset.slug;
        if (slug) navigateToPerson(slug);
      });
    });

    atomicSwapChildren(grid, tpl.content, { preserveHeight: !hasActiveDirFilter, fade: true });
  } catch (err) {
    const errDiv = document.createElement('div');
    errDiv.className = 'catalog-empty';
    errDiv.textContent = `Failed to load people directory: ${err.message}`;
    atomicSwapChildren(grid, [errDiv], { preserveHeight: false, fade: true });
  }
}

// ─── Comments Form & Dynamic List ───────────────────────────────────────────
function renderMovieComments(movie) {
  const list = $('comments-list');
  const countBadge = $('comment-count-badge');
  const form = $('comment-form');
  const nameInput = $('comment-name');
  const emailInput = $('comment-email');
  const textInput = $('comment-text');
  const rememberCheckbox = $('remember-info');
  const feedback = $('comment-feedback');
  const submitBtn = $('comment-submit-btn');

  if (!list || !form) return;

  const valid = Array.isArray(movie.comments) ? movie.comments : [];
  if (countBadge) countBadge.textContent = `${valid.length} ${valid.length === 1 ? 'comment' : 'comments'}`;

  if (!valid.length) {
    list.innerHTML = `<p class="comments-empty-state">No comments yet. Be the first to share your review!</p>`;
  } else {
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

  setFieldError(nameInput, nameErr, '');
  setFieldError(emailInput, emailErr, '');
  setFieldError(textInput, textErr, '');

  const validateAndShow = (onlyField = null) => {
    const { valid, errors } = validateCommentFields({
      name: nameInput?.value || '',
      email: emailInput?.value || '',
      comment: textInput?.value || '',
    });
    if (!onlyField || onlyField === 'name') {
      const showNameErr = onlyField ? ((nameInput?.value || '').trim().length > 0 ? errors.name : '') : errors.name;
      setFieldError(nameInput, nameErr, showNameErr || '');
    }
    if (!onlyField || onlyField === 'email') {
      setFieldError(emailInput, emailErr, errors.email || '');
    }
    if (!onlyField || onlyField === 'comment') {
      const showCommentErr = onlyField ? '' : errors.comment;
      setFieldError(textInput, textErr, showCommentErr || '');
    }
    return { valid, errors };
  };

  if (nameInput) {
    nameInput.oninput = () => validateAndShow('name');
    nameInput.onblur = () => validateAndShow('name');
  }
  if (emailInput) {
    emailInput.oninput = () => validateAndShow('email');
    emailInput.onblur = () => validateAndShow('email');
  }
  if (textInput) textInput.oninput = () => setFieldError(textInput, textErr, '');

  // Restore saved credentials
  try {
    const saved = JSON.parse(localStorage.getItem(COMMENTER_KEY) || '{}');
    if (saved.name && nameInput) {
      nameInput.value = saved.name;
      if (emailInput && saved.email) emailInput.value = saved.email;
      if (rememberCheckbox) rememberCheckbox.checked = true;
    }
  } catch {}

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (feedback) feedback.hidden = true;

    const name = nameInput?.value.trim() || '';
    const email = emailInput?.value.trim() || '';
    const comment = textInput?.value.trim() || '';

    const { valid, errors } = validateAndShow(null);
    if (!valid) {
      if (errors.name) nameInput?.focus();
      else if (errors.email) emailInput?.focus();
      else if (errors.comment) textInput?.focus();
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

      if (rememberCheckbox?.checked) {
        localStorage.setItem(COMMENTER_KEY, JSON.stringify({ name, email }));
      } else {
        localStorage.removeItem(COMMENTER_KEY);
      }

      if (!Array.isArray(movie.comments)) movie.comments = [];
      movie.comments.unshift(json.comment || { name, email, comment, createdAt: new Date().toISOString() });
      renderMovieComments(movie);

      if (textInput) textInput.value = '';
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

function createWatchlistHeartSvg() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.1');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z');
  svg.appendChild(path);
  return svg;
}

function updateCardWatchlistButtonState(btn, movieTitle = '') {
  if (!btn) return;
  const movieId = btn.dataset.watchlistId;
  if (!movieId) return;
  const active = isInWatchlist(movieId);
  btn.classList.toggle('is-in-watchlist', active);
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  const labelTitle = movieTitle || btn.dataset.movieTitle || 'title';
  btn.setAttribute('aria-label', active ? `Remove ${labelTitle} from watchlist` : `Add ${labelTitle} to watchlist`);
  btn.title = active ? 'In Watchlist' : 'Add to Watchlist';
}

function createCardWatchlistButton(movie) {
  const movieId = movie?.id || movie?._id || '';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'card-watchlist-btn';
  btn.dataset.watchlistId = movieId;
  btn.dataset.movieTitle = movie?.title || 'title';
  btn.appendChild(createWatchlistHeartSvg());
  updateCardWatchlistButtonState(btn, movie?.title || '');
  btn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (movieId) toggleWatchlist(movieId);
  };
  return btn;
}

function syncAllCardWatchlistButtons() {
  document.querySelectorAll('.card-watchlist-btn[data-watchlist-id], .search-item__watchlist-btn[data-watchlist-id]').forEach((btn) => {
    updateCardWatchlistButtonState(btn);
  });
}

// ─── Home Page Rails & Hero Carousel ─────────────────────────────────────────
function buildMovieCard(movie, { eager = false, highPriority = false } = {}) {
  const isLow = isLowDataMode();
  const { posterNormal, posterLow } = getCanonicalPosterPair(movie);
  const posterSrc = getCanonicalMoviePoster(movie, isLow);
  const genres = Array.isArray(movie.genres) ? movie.genres : [];

  const article = document.createElement('article');
  article.className = 'movie-card';
  article.setAttribute('data-id', movie.id || movie._id);
  article.setAttribute('data-genre', genres.join(','));

  const media = document.createElement('div');
  media.className = 'movie-card__media';

  const img = document.createElement('img');
  img.src = posterSrc;
  img.setAttribute('data-src-normal', posterNormal);
  img.setAttribute('data-src-low', posterLow);
  img.alt = `${movie.title} movie poster`;
  img.className = 'movie-card__poster';
  img.decoding = 'async';
  img.loading = eager ? 'eager' : 'lazy';
  if (highPriority) img.setAttribute('fetchpriority', 'high');
  syncImageDecodedState(img, LOW_DATA_POSTER_PLACEHOLDER);

  const overlay = document.createElement('div');
  overlay.className = 'movie-card__overlay';

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'btn-play-card';
  playBtn.setAttribute('aria-label', `Play ${movie.title}`);
  playBtn.dataset.movieId = movie.id || movie._id;
  playBtn.appendChild(createSvgIcon(28, 28, '5 3 19 12 5 21 5 3'));
  overlay.appendChild(playBtn);

  media.append(img, overlay, createCardWatchlistButton(movie));

  const cardQualLabel = computeStreamQualityInfo(movie).cardBadge || (movie.quality && movie.quality.trim()) || '';
  if (cardQualLabel) {
    const badge = document.createElement('span');
    badge.className = 'movie-card__badge-quality';
    badge.textContent = cardQualLabel;
    media.appendChild(badge);
  }

  const info = document.createElement('div');
  info.className = 'movie-card__info';

  const titleEl = document.createElement('h3');
  titleEl.className = 'movie-card__title';
  titleEl.textContent = movie.title;
  info.appendChild(titleEl);

  const meta = document.createElement('div');
  meta.className = 'movie-card__meta';

  if (movie.year && String(movie.year).trim() && String(movie.year).trim() !== '0') {
    const yearEl = document.createElement('span');
    yearEl.className = 'meta-year';
    yearEl.textContent = String(movie.year).trim();
    meta.appendChild(yearEl);
  }

  const r = movie.rating && String(movie.rating).trim();
  if (r && !['NR', 'N/A', '0'].includes(r.toUpperCase())) {
    const ratingEl = document.createElement('span');
    ratingEl.className = 'meta-rating';
    ratingEl.appendChild(createSvgIcon(12, 12, '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2'));
    ratingEl.appendChild(document.createTextNode(` ${r}`));
    meta.appendChild(ratingEl);
  }

  if (movie.duration && movie.duration.trim() && movie.duration.toUpperCase() !== 'N/A') {
    const durationEl = document.createElement('span');
    durationEl.className = 'meta-duration';
    durationEl.textContent = movie.duration.trim();
    meta.appendChild(durationEl);
  }

  if (meta.children.length > 0) {
    info.appendChild(meta);
  }
  article.append(media, info);
  applyWatchProgressToCardElement(article, movie, { surface: 'card' });

  // Clicking card triggers soft navigation!
  article.onclick = (e) => {
    if (e.target.closest('.card-watchlist-btn')) return;
    e.preventDefault();
    navigateToMovie(movie.id || movie._id);
  };

  return article;
}

function renderRail(railOrId, movies) {
  const rail = typeof railOrId === 'string' ? $(railOrId) : railOrId;
  if (!rail) return;
  rail.scrollLeft = 0;

  if (!Array.isArray(movies) || !movies.length) {
    rail._lazyQueue = [];
    const empty = document.createElement('div');
    empty.className = 'catalog-rail-empty';
    empty.style.cssText = 'padding: 1.5rem 0; color: var(--text-muted); font-size: 0.9rem;';
    empty.textContent = getActiveCatalog().length ? 'No titles match the active filters.' : 'No titles published yet.';
    atomicSwapChildren(rail, [empty], { preserveHeight: true, fade: true });
    return;
  }

  // Data-saving lazy horizontal loading: render initial visible batch only
  const initialBatchSize = isLowDataMode() ? 6 : 8;
  const scrollBatchSize = 6;

  const initialMovies = movies.slice(0, initialBatchSize);
  const fragment = document.createDocumentFragment();
  initialMovies.forEach((m, idx) => fragment.appendChild(buildMovieCard(m, { eager: idx < 8, highPriority: idx < 4 })));
  atomicSwapChildren(rail, fragment, { preserveHeight: true, fade: true });
  applyDataModeToImages(rail);
  rail._lazyQueue = movies.slice(initialBatchSize);

  const appendBatch = (batchMovies) => {
    if (!batchMovies.length) return;
    const batchFrag = document.createDocumentFragment();
    batchMovies.forEach((m) => batchFrag.appendChild(buildMovieCard(m)));
    rail.appendChild(batchFrag);
    applyDataModeToImages(rail);
  };

  if (!rail._lazyScrollBound) {
    rail._lazyScrollBound = true;
    rail.addEventListener(
      'scroll',
      () => {
        if (!Array.isArray(rail._lazyQueue) || !rail._lazyQueue.length) return;
        if (rail.scrollLeft <= 2) return;
        const nearEnd = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 360;
        if (nearEnd) {
          const next = rail._lazyQueue.splice(0, scrollBatchSize);
          appendBatch(next);
        }
      },
      { passive: true }
    );
  }

  enableModernRailScrolling(rail);
}

function collectCatalogLanguages(movies = getActiveCatalog()) {
  return collectCatalogFilterPools(movies).languages;
}

function countActiveHomeFilters() {
  let count = 0;
  if (homeFilters.genre && homeFilters.genre !== 'all') count++;
  if (homeFilters.formatMedium) count++;
  if (homeFilters.filmIndustry) count++;
  if (homeFilters.audienceRating) count++;
  if (homeFilters.productionScale) count++;
  if (homeFilters.subGenre) count++;
  if (homeFilters.language) count++;
  if (homeFilters.releaseYear) count++;
  if (homeFilters.resolution) count++;
  if (homeFilters.videoSource) count++;
  return count;
}

function updateHomeFiltersUI() {
  const count = countActiveHomeFilters();
  const badge = $('home-filters-badge');
  const btn = $('home-filters-btn');
  if (badge) {
    badge.textContent = String(count);
    badge.hidden = count === 0;
  }
  btn?.classList.toggle('has-active', count > 0);

  const genreSelect = $('home-filter-genre');
  if (genreSelect) { genreSelect.value = homeFilters.genre || 'all'; genreSelect._glassSync?.(); }
  const formatSelect = $('home-filter-format');
  if (formatSelect) { formatSelect.value = homeFilters.formatMedium || ''; formatSelect._glassSync?.(); }
  const industrySelect = $('home-filter-industry');
  if (industrySelect) { industrySelect.value = homeFilters.filmIndustry || ''; industrySelect._glassSync?.(); }
  const ratingSelect = $('home-filter-rating');
  if (ratingSelect) { ratingSelect.value = homeFilters.audienceRating || ''; ratingSelect._glassSync?.(); }
  const scaleSelect = $('home-filter-scale');
  if (scaleSelect) { scaleSelect.value = homeFilters.productionScale || ''; scaleSelect._glassSync?.(); }
  const subGenreSelect = $('home-filter-subgenre');
  if (subGenreSelect) { subGenreSelect.value = homeFilters.subGenre || ''; subGenreSelect._glassSync?.(); }
  const langSelect = $('home-filter-language');
  if (langSelect) { langSelect.value = homeFilters.language || ''; langSelect._glassSync?.(); }
  const yearSelect = $('home-filter-year');
  if (yearSelect) { yearSelect.value = homeFilters.releaseYear || ''; yearSelect._glassSync?.(); }
  const resSelect = $('home-filter-resolution');
  if (resSelect) { resSelect.value = homeFilters.resolution || ''; resSelect._glassSync?.(); }
  const srcSelect = $('home-filter-source');
  if (srcSelect) { srcSelect.value = homeFilters.videoSource || ''; srcSelect._glassSync?.(); }

  const activeSel = getActiveQuickFilterSelection();
  const activeKey = `${activeSel.category.toLowerCase()}:${String(activeSel.value || 'all').toLowerCase()}`;
  document.querySelectorAll('.genre-pill').forEach((p) => {
    const cat = String(p.dataset.category || (p.getAttribute('data-genre') === 'all' ? 'all' : 'storyGenre')).toLowerCase();
    const val = p.dataset.value || p.getAttribute('data-genre') || 'all';
    const key = `${cat}:${String(val).toLowerCase()}`;
    p.classList.toggle('active', cat === 'all' ? activeSel.category === 'all' : key === activeKey);
  });

  // Keep language hover cards synchronized with active selection
  const activeLangLower = String(homeFilters.language || '').toLowerCase();
  ['films', 'series'].forEach((navId) => {
    const card = $(`nav-lang-card-${navId}`);
    if (!card) return;
    const matchingType = (navId === 'films' && activeContentType === 'movie') || (navId === 'series' && activeContentType === 'series');
    card.querySelectorAll('.nav-lang-chip').forEach((chip) => {
      const chipLang = String(chip.dataset.lang || '').toLowerCase();
      chip.classList.toggle('is-active', Boolean(matchingType && activeLangLower && chipLang === activeLangLower));
    });
  });
}

function populateHomeFilterSelects(movies = getActiveCatalog(), people = publicPeopleList) {
  const pools = collectCatalogFilterPools(movies);

  populateSelectWithOptions($('home-filter-genre'), pools.genres, 'All Genres', undefined, { defaultValue: 'all' });
  populateSelectWithOptions($('home-filter-format'), pools.formatMediums, 'All Formats');
  populateSelectWithOptions($('home-filter-industry'), pools.filmIndustries, 'All Industries');
  populateSelectWithOptions($('home-filter-rating'), pools.audienceRatings, 'All Ratings', undefined, { labelFormatter: formatAgeRatingLabel });
  populateSelectWithOptions($('home-filter-scale'), pools.productionScales, 'All Scales');
  populateSelectWithOptions($('home-filter-subgenre'), pools.subGenres, 'All Sub-Genres');
  populateSelectWithOptions($('home-filter-language'), pools.languages, 'All Languages');
  populateSelectWithOptions($('home-filter-year'), pools.years, 'All Years');
  populateSelectWithOptions($('home-filter-resolution'), pools.resolutions, 'All Resolutions');
  populateSelectWithOptions($('home-filter-source'), pools.videoSources, 'All Sources');
  populatePeopleDirectoryFilterSelects(people);
  updateHomeFiltersUI();
}

function populatePeopleDirectoryFilterSelects(people = publicPeopleList) {
  const peoplePools = collectPeoplePools(people);
  populateSelectWithOptions($('dir-role-select'), peoplePools.roles, 'All Roles');
  populateSelectWithOptions($('dir-industry-select'), peoplePools.industries, 'All Industries');
  populateSelectWithOptions($('dir-language-select'), peoplePools.languages, 'All Languages');
}

function computeLocalHybridTrendingScore(movie) {
  if (Number(movie?.trendingScore) > 0) return Number(movie.trendingScore);
  const views = Number(movie?.views || 0) * 10;
  const rating = (parseFloat(movie?.rating) || 0) * 2;
  const featured = movie?.isFeatured ? 8 : 0;
  const recentYear = Number(movie?.year) >= 2023 ? 5 : 0;
  return views + rating + featured + recentYear;
}

function getHybridTrendingMovies(movies = []) {
  return [...(Array.isArray(movies) ? movies : [])].sort((a, b) => {
    const scoreDiff = computeLocalHybridTrendingScore(b) - computeLocalHybridTrendingScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    return (Number(b.views || 0) - Number(a.views || 0)) || ((parseFloat(b.rating) || 0) - (parseFloat(a.rating) || 0));
  });
}

function getGenreRailMovies(movies = [], targetGenres = ['Action', 'Thriller']) {
  const targets = targetGenres.map((g) => g.toLowerCase());
  return (Array.isArray(movies) ? movies : [])
    .map((m) => {
      const normalized = normalizeStoryGenres(m.genres || []);
      const allGenres = Array.from(new Set([...(m.genres || []), ...normalized])).map((g) => String(g).toLowerCase());
      const matches = targets.filter((t) => allGenres.includes(t)).length;
      return { movie: m, matches };
    })
    .filter((entry) => entry.matches > 0)
    .sort((a, b) => (b.matches - a.matches) || (computeLocalHybridTrendingScore(b.movie) - computeLocalHybridTrendingScore(a.movie)))
    .map((entry) => entry.movie);
}

function getIndustryRailMovies(movies = [], industryName = '') {
  const target = String(industryName || '').trim().toLowerCase();
  if (!target) return [];
  return (Array.isArray(movies) ? movies : [])
    .filter((m) => {
      const mInd = String(m.filmIndustry || '').trim().toLowerCase();
      return mInd === target || mInd.includes(target) || matchesTaxonomyFilters(m, { filmIndustry: industryName });
    })
    .sort((a, b) => computeLocalHybridTrendingScore(b) - computeLocalHybridTrendingScore(a));
}

function computeAllGridCols(railEl) {
  const vw = railEl?.clientWidth || window.innerWidth || 1280;
  const winW = window.innerWidth || vw;
  const cardW = winW >= 1024 ? 215 : winW >= 640 ? 185 : 160;
  const gutterTotal = winW >= 1440 ? 96 : winW >= 1024 ? 72 : 32;
  const usableW = Math.max(320, vw - gutterTotal);
  return Math.max(2, Math.floor((usableW + 16) / (cardW + 16)));
}

function positionAllGridCards(railEl, cols) {
  const cards = railEl.querySelectorAll('.movie-card');
  const totalRendered = cards.length + (Array.isArray(railEl._lazyAllQueue) ? railEl._lazyAllQueue.length : 0);
  const rowsCount = Math.min(4, Math.max(1, Math.ceil(totalRendered / cols)));
  railEl.style.setProperty('--all-grid-rows', String(rowsCount));

  cards.forEach((card, idx) => {
    const page1Max = cols * 4;
    if (idx < page1Max) {
      card.style.gridRow = String(Math.floor(idx / cols) + 1);
      card.style.gridColumn = String((idx % cols) + 1);
    } else {
      const overflow = idx - page1Max;
      card.style.gridRow = String((overflow % 4) + 1);
      card.style.gridColumn = String(cols + 1 + Math.floor(overflow / 4));
    }
  });
}

function renderAllCatalogGrid(railEl, rawMovies) {
  if (!railEl) return;
  railEl.scrollLeft = 0;

  const uniqueMovies = getUniqueSortedAllCatalog(rawMovies);
  if (!uniqueMovies.length) {
    railEl._lazyAllQueue = [];
    railEl.style.setProperty('--all-grid-rows', '1');
    const empty = document.createElement('div');
    empty.className = 'catalog-rail-empty';
    empty.style.gridColumn = '1 / -1';
    empty.textContent = getActiveCatalog().length ? 'No titles match the active filters.' : 'No titles published yet.';
    atomicSwapChildren(railEl, [empty], { preserveHeight: true, fade: true });
    return;
  }

  const cols = computeAllGridCols(railEl);
  const page1Max = cols * 4;
  // Render Row 1..4 filling viewport + 1 peek column if more items exist for horizontal scroll
  const initialCount = uniqueMovies.length > page1Max
    ? Math.min(uniqueMovies.length, page1Max + 4)
    : uniqueMovies.length;

  railEl._lazyAllQueue = uniqueMovies.slice(initialCount);
  const initFrag = document.createDocumentFragment();
  uniqueMovies.slice(0, initialCount).forEach((m, idx) => initFrag.appendChild(buildMovieCard(m, { eager: idx < 8, highPriority: idx < 4 })));
  atomicSwapChildren(railEl, initFrag, { preserveHeight: true, fade: true });
  positionAllGridCards(railEl, computeAllGridCols(railEl));
  applyDataModeToImages(railEl);

  const appendBatch = (batchMovies) => {
    if (!batchMovies.length) return;
    const frag = document.createDocumentFragment();
    batchMovies.forEach((m) => frag.appendChild(buildMovieCard(m)));
    railEl.appendChild(frag);
    positionAllGridCards(railEl, computeAllGridCols(railEl));
    applyDataModeToImages(railEl);
  };

  if (!railEl._lazyAllScrollBound) {
    railEl._lazyAllScrollBound = true;
    railEl.addEventListener(
      'scroll',
      () => {
        if (!Array.isArray(railEl._lazyAllQueue) || !railEl._lazyAllQueue.length) return;
        if (railEl.scrollLeft <= 2) return;
        if (railEl.scrollLeft + railEl.clientWidth >= railEl.scrollWidth - 360) {
          const next = railEl._lazyAllQueue.splice(0, 8);
          appendBatch(next);
        }
      },
      { passive: true }
    );

    let resizeTimer;
    window.addEventListener('resize', () => {
      if (!document.body.contains(railEl)) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        positionAllGridCards(railEl, computeAllGridCols(railEl));
      }, 120);
    }, { passive: true });
  }

  enableModernRailScrolling(railEl);
}

function applyHeroElementsToContent(heroContent, config = activeHomePageConfig) {
  if (!heroContent) return;
  const badgeRow = heroContent.querySelector('.hero__badge-row');
  const titleEl = heroContent.querySelector('.hero__title');
  const synopsisEl = heroContent.querySelector('.hero__synopsis');
  const actionsRow = heroContent.querySelector('.hero__actions');

  const elements = Array.isArray(config?.heroElements) ? config.heroElements : [];
  const badgeElMap = {
    imdb: heroContent.querySelector('[data-hero-el="imdb"]'),
    featured: heroContent.querySelector('[data-hero-el="featured"]') || heroContent.querySelector('.badge--primary'),
    quality: heroContent.querySelector('[data-hero-el="quality"]') || heroContent.querySelector('.badge--quality'),
    year: heroContent.querySelector('[data-hero-el="year"]'),
    duration: heroContent.querySelector('[data-hero-el="duration"]'),
  };
  const actionElMap = {
    watch: heroContent.querySelector('[data-hero-el="watch"]') || heroContent.querySelector('.btn--play'),
    trailer: heroContent.querySelector('[data-hero-el="trailer"]') || heroContent.querySelector('.btn--trailer'),
    info: heroContent.querySelector('[data-hero-el="info"]'),
  };

  let visibleBadgesCount = 0;
  let visibleActionsCount = 0;
  const blockFirstIndex = new Map();

  elements.forEach((item, idx) => {
    const isVis = item.visible !== false;
    if (badgeElMap[item.id]) {
      const node = badgeElMap[item.id];
      node.dataset.hpHidden = isVis ? '' : '1';
      if (!isVis) node.hidden = true;
      else if (item.id === 'featured') node.hidden = false;
      applyElementOffset(node, item);
      badgeRow?.appendChild(node);
      if (isVis) visibleBadgesCount++;
      if (!blockFirstIndex.has('badge')) blockFirstIndex.set('badge', idx);
    } else if (actionElMap[item.id]) {
      const node = actionElMap[item.id];
      const missingTrailer = item.id === 'trailer' && (node.dataset.hasTrailer === '0' || (node.id === 'hero-home-trailer-btn' && node.dataset.hasTrailer !== '1'));
      const effectiveVis = isVis && !missingTrailer;
      node.dataset.hpHidden = isVis ? '' : '1';
      node.hidden = !effectiveVis;
      applyElementOffset(node, item);
      actionsRow?.appendChild(node);
      if (effectiveVis) visibleActionsCount++;
      if (!blockFirstIndex.has('action')) blockFirstIndex.set('action', idx);
    } else if (item.id === 'title' && titleEl) {
      titleEl.dataset.hpHidden = isVis ? '' : '1';
      titleEl.hidden = !isVis;
      applyElementOffset(titleEl, item);
      if (!blockFirstIndex.has('title')) blockFirstIndex.set('title', idx);
    } else if (item.id === 'synopsis' && synopsisEl) {
      synopsisEl.dataset.hpHidden = isVis ? '' : '1';
      if (!isVis) synopsisEl.hidden = true;
      applyElementOffset(synopsisEl, item);
      if (!blockFirstIndex.has('synopsis')) blockFirstIndex.set('synopsis', idx);
    }
  });

  if (badgeRow) badgeRow.hidden = visibleBadgesCount === 0;
  if (actionsRow) actionsRow.hidden = visibleActionsCount === 0;

  const orderedBlocks = [
    { key: 'badge', el: badgeRow, order: blockFirstIndex.get('badge') ?? 0 },
    { key: 'title', el: titleEl, order: blockFirstIndex.get('title') ?? 5 },
    { key: 'synopsis', el: synopsisEl, order: blockFirstIndex.get('synopsis') ?? 6 },
    { key: 'action', el: actionsRow, order: blockFirstIndex.get('action') ?? 7 },
  ]
    .filter((b) => Boolean(b.el))
    .sort((a, b) => a.order - b.order);

  orderedBlocks.forEach((b) => heroContent.appendChild(b.el));
}

function applyHeroElementsConfig(config = activeHomePageConfig) {
  const contents = document.querySelectorAll('#hero-banner .hero__content');
  contents.forEach((heroContent) => {
    if (heroContent.closest('#hero-initial-slide') && !heroHydrationState.renderedNonEmptyHero) {
      return;
    }
    // Ensure legacy initial static slide nodes carry data-hero-el markers
    const mapIds = [
      ['#hero-badge-rating', 'imdb'],
      ['#hero-featured-badge', 'featured'],
      ['#hero-badge-quality', 'quality'],
      ['#hero-badge-year', 'year'],
      ['#hero-badge-duration', 'duration'],
      ['#hero-play-btn', 'watch'],
      ['#hero-home-trailer-btn', 'trailer'],
      ['#hero-info-btn', 'info'],
    ];
    mapIds.forEach(([sel, key]) => {
      const node = heroContent.querySelector(sel);
      if (node) node.dataset.heroEl = key;
    });
    applyHeroElementsToContent(heroContent, config);
  });
}

function buildHomeSocialBar(config = activeHomePageConfig) {
  const existing = $('home-social-bar');
  const nav = existing || document.createElement('nav');
  nav.id = 'home-social-bar';
  nav.className = 'home-social-bar';
  nav.setAttribute('aria-label', 'Social Media and Contact');
  nav.innerHTML = '';

  const list = Array.isArray(config?.socialLinks) ? config.socialLinks : DEFAULT_SOCIAL_LINKS;
  if (!list.length) {
    nav.hidden = true;
    return nav;
  }

  nav.hidden = false;
  const platMap = new Map(SOCIAL_PLATFORMS.map((p) => [p.id, p]));
  list.forEach((item) => {
    const pid = String(item.platform || item.id || '').toLowerCase();
    const def = platMap.get(pid);
    const labelText = item.label || def?.label || 'Link';
    const brandColor = item.color || def?.color || '#fb9202';
    const a = document.createElement('a');
    a.className = `social-pill social-pill--${pid || 'custom'}`;
    a.style.setProperty('--brand-color', brandColor);
    let href = String(item.url || def?.placeholder || 'https://').trim();
    if ((pid === 'email' || (!href.startsWith('mailto:') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(href)))) {
      href = href.startsWith('mailto:') ? href : `mailto:${href}`;
    }
    a.href = href;
    if (!href.startsWith('mailto:')) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    a.title = labelText;
    a.setAttribute('aria-label', labelText);
    a.innerHTML = `${buildSocialPlatformSvg(pid, 15)}<span class="social-pill__label"></span>`;
    const lblSpan = a.querySelector('.social-pill__label');
    if (lblSpan) lblSpan.textContent = labelText;
    nav.appendChild(a);
  });
  return nav;
}

function syncHomeSocialBarPlacement(config = activeHomePageConfig) {
  const root = $('home-rows-root');
  if (!root) return;

  const list = Array.isArray(config?.socialLinks) ? config.socialLinks : DEFAULT_SOCIAL_LINKS;
  const bar = buildHomeSocialBar(config);
  const cwSection = $('continue-watching');
  const cwHeader = cwSection?.querySelector('.catalog-section__header');
  const genresNav = $('genres');

  let mobileSlot = $('home-social-mobile-slot');
  if (!mobileSlot && genresNav && genresNav.parentNode) {
    mobileSlot = document.createElement('div');
    mobileSlot.id = 'home-social-mobile-slot';
    mobileSlot.className = 'home-social-mobile-slot';
    genresNav.parentNode.insertBefore(mobileSlot, genresNav);
  }

  let fallbackRow = $('home-social-fallback-row');
  if (!fallbackRow) {
    fallbackRow = document.createElement('div');
    fallbackRow.id = 'home-social-fallback-row';
    fallbackRow.className = 'home-social-fallback-row';
    root.prepend(fallbackRow);
  }

  if (!window._homeSocialMqBound && typeof window.matchMedia === 'function') {
    window._homeSocialMqBound = true;
    const mq = window.matchMedia('(max-width: 768px)');
    mq.addEventListener?.('change', () => syncHomeSocialBarPlacement(activeHomePageConfig));
  }

  if (!list.length) {
    bar.hidden = true;
    fallbackRow.hidden = true;
    if (mobileSlot) mobileSlot.hidden = true;
    return;
  }

  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  if (isMobile && mobileSlot) {
    mobileSlot.appendChild(bar);
    mobileSlot.hidden = false;
    fallbackRow.hidden = true;
    return;
  }

  if (mobileSlot) mobileSlot.hidden = true;

  if (cwSection && !cwSection.hidden && cwHeader) {
    cwHeader.appendChild(bar);
    fallbackRow.hidden = true;
  } else {
    fallbackRow.appendChild(bar);
    fallbackRow.hidden = false;
  }
}

function renderConfiguredHomeRows(moviesForRows = getActiveCatalog(), { preservePeople = false } = {}) {
  const root = $('home-rows-root');
  if (!root) return;

  const heroBanner = $('hero-banner');
  if (heroBanner) heroBanner.hidden = activeHomePageConfig?.showHero === false;
  applyHeroElementsConfig(activeHomePageConfig);
  const genresNav = $('genres');
  if (genresNav) genresNav.hidden = activeHomePageConfig?.showGenreBar === false;

  const existingPeopleSection = preservePeople ? $('people-discovery-section') : null;
  const rootFrag = document.createDocumentFragment();

  const fallbackSocialRow = document.createElement('div');
  fallbackSocialRow.id = 'home-social-fallback-row';
  fallbackSocialRow.className = 'home-social-fallback-row';
  fallbackSocialRow.hidden = true;
  rootFrag.appendChild(fallbackSocialRow);

  const rows = Array.isArray(activeHomePageConfig?.rows) ? activeHomePageConfig.rows : [];
  let pendingPeopleInit = false;

  rows.forEach((row, idx) => {
    const type = String(row.type || 'builtin').toLowerCase();
    const key = String(row.key || row.value || '').toLowerCase();

    if (type === 'builtin' && key === 'continue-watching') {
      const sec = document.createElement('section');
      sec.className = 'catalog-section catalog-section--cw';
      sec.id = 'continue-watching';
      sec.dataset.hpRowId = row.id || 'continue-watching';
      applyElementOffset(sec, row);
      sec.setAttribute('aria-labelledby', 'cw-title');
      sec.hidden = true;
      sec.appendChild(buildSectionHeaderEl(row.title || 'Continue Watching', row.subtitle || 'Pick up right where you left off', 'cw-title'));

      const rail = document.createElement('div');
      rail.className = 'movie-carousel';
      rail.tabIndex = 0;
      rail.setAttribute('role', 'region');
      rail.setAttribute('aria-label', 'Continue watching carousel');
      rail.id = 'continue-watching-rail';
      sec.appendChild(rail);
      rootFrag.appendChild(sec);
      return;
    }

    if (type === 'builtin' && key === 'trending') {
      const sec = document.createElement('section');
      sec.className = 'catalog-section';
      sec.id = 'trending';
      sec.dataset.hpRowId = row.id || 'trending';
      applyElementOffset(sec, row);
      sec.setAttribute('aria-labelledby', 'trending-title');
      sec.appendChild(buildSectionHeaderEl('Trending', row.subtitle || 'Top watched releases this week', 'trending-title', true));

      const rail = document.createElement('div');
      rail.className = 'movie-carousel';
      rail.tabIndex = 0;
      rail.setAttribute('role', 'region');
      rail.setAttribute('aria-label', 'Trending movies carousel');
      rail.dataset.rail = 'trending';
      rail.id = 'trending-rail';
      sec.appendChild(rail);
      renderRail(rail, getHybridTrendingMovies(moviesForRows));
      rootFrag.appendChild(sec);
      return;
    }

    if (type === 'all' || key === 'all') {
      const sec = document.createElement('section');
      sec.className = 'catalog-section';
      sec.id = 'all-catalog-section';
      sec.dataset.hpRowId = row.id || 'all';
      applyElementOffset(sec, row);
      sec.setAttribute('aria-labelledby', 'all-section-title');
      sec.appendChild(buildSectionHeaderEl(row.title || 'All', row.subtitle || 'Complete catalog — newest releases first', 'all-section-title'));

      const gridRail = document.createElement('div');
      gridRail.className = 'all-catalog-grid-rail';
      gridRail.id = 'all-catalog-rail';
      gridRail.tabIndex = 0;
      gridRail.setAttribute('role', 'region');
      gridRail.setAttribute('aria-label', 'All catalog horizontal grid');

      sec.appendChild(gridRail);
      renderAllCatalogGrid(gridRail, moviesForRows);
      rootFrag.appendChild(sec);
      return;
    }

    if (type === 'builtin' && key === 'people') {
      if (existingPeopleSection) {
        existingPeopleSection.dataset.hpRowId = row.id || 'people';
        applyElementOffset(existingPeopleSection, row);
        rootFrag.appendChild(existingPeopleSection);
        return;
      }
      const sec = document.createElement('section');
      sec.className = 'catalog-section';
      sec.id = 'people-discovery-section';
      sec.dataset.hpRowId = row.id || 'people';
      applyElementOffset(sec, row);
      sec.setAttribute('aria-labelledby', 'people-discovery-title');

      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'people-section-actions';
      const subSpan = document.createElement('span');
      subSpan.className = 'catalog-section__subtitle';
      subSpan.textContent = row.subtitle || 'Actors, directors & creators in Cinehub';
      const exploreBtn = document.createElement('button');
      exploreBtn.type = 'button';
      exploreBtn.className = 'btn btn--glass btn--sm explore-people-btn';
      exploreBtn.id = 'explore-all-people-btn';
      exploreBtn.setAttribute('aria-label', 'Explore All People Directory');
      exploreBtn.innerHTML = 'Explore All People &rarr;';
      actionsWrap.append(subSpan, exploreBtn);

      sec.appendChild(buildSectionHeaderEl(row.title || 'Find Your Favorite Person', '', 'people-discovery-title', false, actionsWrap));

      const pillsBar = document.createElement('div');
      pillsBar.className = 'people-filter-pills';
      pillsBar.id = 'home-people-pills';
      pillsBar.setAttribute('role', 'tablist');
      pillsBar.setAttribute('aria-label', 'People filter categories');

      const peopleRail = document.createElement('div');
      peopleRail.className = 'people-carousel';
      peopleRail.tabIndex = 0;
      peopleRail.setAttribute('role', 'region');
      peopleRail.setAttribute('aria-label', 'People carousel');
      peopleRail.id = 'people-discovery-rail';

      sec.append(pillsBar, peopleRail);
      rootFrag.appendChild(sec);
      pendingPeopleInit = true;
      return;
    }

    // Dynamic Genre or Industry Row added in Home Page Builder
    const targetValue = String(row.value || row.title || '').trim();
    if (!targetValue) return;

    const matches = type === 'industry'
      ? getIndustryRailMovies(moviesForRows, targetValue)
      : getGenreRailMovies(moviesForRows, [targetValue]);

    if (!matches.length) return;

    const sec = document.createElement('section');
    sec.className = 'catalog-section';
    sec.id = `home-row-${idx}`;
    sec.dataset.hpRowId = row.id || row.key || `row-${idx}`;
    applyElementOffset(sec, row);
    const hId = `home-row-title-${idx}`;
    sec.setAttribute('aria-labelledby', hId);
    sec.appendChild(buildSectionHeaderEl(row.title || targetValue, row.subtitle || '', hId));

    const rail = document.createElement('div');
    rail.className = 'movie-carousel';
    rail.tabIndex = 0;
    rail.setAttribute('role', 'region');
    rail.setAttribute('aria-label', `${row.title || targetValue} carousel`);
    sec.appendChild(rail);
    renderRail(rail, matches);
    rootFrag.appendChild(sec);
  });

  // Zero-CLS Atomic Swap of #home-rows-root in a single frame
  atomicSwapChildren(root, rootFrag, { preserveHeight: true, fade: false });
  renderContinueWatchingRail();
  if (pendingPeopleInit) initPeopleDiscoveryRail();
  syncHomeSocialBarPlacement(activeHomePageConfig);
}

// ─── Navbar Config, Language Hover Cards, Dynamic Footer & Phone UI Overrides ─
function renderNavLanguageCards(movies = getActiveCatalog(), config = activeHomePageConfig, peopleList = publicPeopleList) {
  const configuredLangs = Array.isArray(config?.navLanguages) ? config.navLanguages : [];
  const moviePools = collectCatalogFilterPools(movies);
  const peoplePools = collectPeoplePools(peopleList);

  const filmLangSet = new Set(moviePools.filmLanguages.map((l) => l.toLowerCase()));
  const seriesLangSet = new Set(moviePools.seriesLanguages.map((l) => l.toLowerCase()));
  const peopleLangSet = new Set(peoplePools.languages.map((l) => l.toLowerCase()));

  const items = Array.isArray(config?.navbarElements) ? config.navbarElements : [];
  const cardMeta = [
    { id: 'films',  title: 'Films by Language',  contentType: 'movie',  liveSet: filmLangSet },
    { id: 'series', title: 'Series by Language', contentType: 'series', liveSet: seriesLangSet },
    { id: 'people', title: 'People by Language', contentType: 'people', liveSet: peopleLangSet },
  ];

  cardMeta.forEach(({ id, title, contentType, liveSet }) => {
    // Only show configured languages that currently match >= 1 DB record in this section
    const langs = configuredLangs.filter((lang) => liveSet.has(String(lang || '').trim().toLowerCase()));
    const cfgItem = items.find((el) => el.id === id);
    const enabled = (cfgItem ? cfgItem.hoverEnabled !== false && cfgItem.visible !== false : true);
    const wrap = document.querySelector(`.nav-item-wrap[data-nav-id="${id}"]`);
    const card = $(`nav-lang-card-${id}`);
    if (!wrap || !card) return;

    wrap.classList.toggle('has-lang-card', enabled);
    if (!enabled) {
      card.innerHTML = '';
      return;
    }

    const alignCard = () => {
      const rect = wrap.getBoundingClientRect();
      const cardWidth = Math.min(340, window.innerWidth - 24);
      // Right-align by default so right-edge links like People never clip; flip left only if right-align overflows left edge
      const wouldClipLeft = rect.right - cardWidth < 12;
      card.classList.toggle('nav-lang-card--flip-left', wouldClipLeft);
    };

    if (!wrap.dataset.langAlignBound) {
      wrap.dataset.langAlignBound = '1';
      wrap.addEventListener('mouseenter', alignCard);
      wrap.addEventListener('focusin', alignCard);
    }
    alignCard();

    card.innerHTML = '';
    const hdr = document.createElement('div');
    hdr.className = 'nav-lang-card__header';
    const titleSpan = document.createElement('span');
    titleSpan.textContent = title;

    const selectLang = (langVal) => {
      wrap.classList.remove('is-lang-open');
      if (document.activeElement && card.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      if (contentType === 'people') {
        $('nav-films-btn')?.classList.remove('active');
        $('nav-series-btn')?.classList.remove('active');
        $('nav-people-btn')?.classList.add('active');
        navigateToPeopleDirectory(true, { language: langVal });
        return;
      }
      homeFilters.language = langVal;
      navigateToHome();
      applyContentTypeFilter(contentType);
      $('trending')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'nav-lang-card__all nav-lang-chip';
    allBtn.dataset.lang = '';
    allBtn.textContent = 'All Languages →';
    allBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      selectLang('');
    });
    hdr.append(titleSpan, allBtn);

    const grid = document.createElement('div');
    grid.className = 'nav-lang-card__grid';

    if (!langs.length) {
      const emptyNote = document.createElement('div');
      emptyNote.className = 'nav-lang-card__empty';
      emptyNote.style.cssText = 'grid-column: 1 / -1; font-size: 0.78rem; color: var(--text-muted); padding: 4px 0;';
      emptyNote.textContent = 'No languages available yet';
      grid.appendChild(emptyNote);
    } else {
      langs.forEach((lang) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nav-lang-chip';
        btn.dataset.lang = lang;
        btn.textContent = lang;
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          selectLang(lang);
        });
        grid.appendChild(btn);
      });
    }
    card.append(hdr, grid);
  });

  updateHomeFiltersUI();
}

function applyNavbarConfig(config = activeHomePageConfig) {
  const desktopMap = {
    logo:      $('header-brand-logo') || document.querySelector('.header__brand'),
    search:    $('search-wrapper') || document.querySelector('.header__search'),
    datamode:  document.querySelector('.data-mode-control'),
    watchlist: $('watchlist-nav-wrap'),
    films:     document.querySelector('.nav-item-wrap[data-nav-id="films"]'),
    series:    document.querySelector('.nav-item-wrap[data-nav-id="series"]'),
    people:    document.querySelector('.nav-item-wrap[data-nav-id="people"]'),
  };

  const installWrap = $('pwa-install-wrap');
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  if (isMobile) {
    Object.values(desktopMap).forEach((node) => { if (node) node.style.order = ''; });
    if (installWrap) installWrap.style.order = '';
    return; // Mobile & small-tablet viewports keep bottom search / compact header layout
  }

  const elements = Array.isArray(config?.navbarElements) ? config.navbarElements : [];
  let watchlistOrder = 0;
  let datamodeOrder = 0;
  elements.forEach((item, idx) => {
    const node = desktopMap[item.id];
    if (!node) return;
    const isVis = item.visible !== false;
    const slotOrder = (idx + 1) * 2;
    node.hidden = !isVis;
    node.style.display = isVis ? '' : 'none';
    node.style.order = String(slotOrder);
    if (item.id === 'watchlist') watchlistOrder = slotOrder;
    if (item.id === 'datamode') datamodeOrder = slotOrder;
    applyElementOffset(node, item);
  });
  if (installWrap) {
    const anchorOrder = watchlistOrder || datamodeOrder || 6;
    installWrap.style.order = String(anchorOrder + 1);
  }
}

function openFooterInfoModal(item) {
  const modal = $('footer-info-modal');
  const titleEl = $('footer-info-title');
  const bodyEl = $('footer-info-body');
  if (!modal || !titleEl || !bodyEl) return;

  const fallback = DEFAULT_FOOTER_LINKS.find((d) => d.id === item?.id);
  const heading = String(item?.modalTitle || item?.label || fallback?.modalTitle || 'Information').trim();
  const bodyText = String(item?.modalContent ?? fallback?.modalContent ?? '').trim();

  titleEl.textContent = heading;
  bodyEl.innerHTML = '';

  const blocks = bodyText ? bodyText.split(/\n\s*\n/) : ['Details for this section have not been published yet.'];
  blocks.forEach((blk) => {
    const cleanBlock = blk.trim();
    if (!cleanBlock) return;

    const card = document.createElement('div');
    card.className = 'footer-info-card';

    const lines = cleanBlock.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length >= 2 && (lines[0].endsWith('?') || lines[0].endsWith(':') || lines[0].length <= 68)) {
      const h3 = document.createElement('h3');
      h3.className = 'footer-info-card__heading';
      h3.innerHTML = '<span class="footer-info-card__bullet" aria-hidden="true">●</span><span></span>';
      const span = h3.querySelector('span:last-child');
      if (span) span.textContent = lines[0];
      card.appendChild(h3);

      const p = document.createElement('p');
      p.className = 'footer-info-dialog__para';
      p.textContent = lines.slice(1).join('\n');
      card.appendChild(p);
    } else {
      const row = document.createElement('div');
      row.className = 'footer-info-card__row';
      const dot = document.createElement('span');
      dot.className = 'footer-info-card__bullet';
      dot.setAttribute('aria-hidden', 'true');
      dot.textContent = '●';
      const p = document.createElement('p');
      p.className = 'footer-info-dialog__para';
      p.textContent = cleanBlock;
      row.append(dot, p);
      card.appendChild(row);
    }

    bodyEl.appendChild(card);
  });

  if (!modal.open && typeof modal.showModal === 'function') {
    modal.showModal();
  }
}

function initFooterInfoModal() {
  const modal = $('footer-info-modal');
  if (!modal || modal.dataset.footerModalInit) return;
  modal.dataset.footerModalInit = '1';

  $('footer-info-close-btn')?.addEventListener('click', () => modal.close());

  let downOnBackdrop = false;
  modal.addEventListener('pointerdown', (e) => {
    downOnBackdrop = e.target === modal;
  });
  modal.addEventListener('click', (e) => {
    const shouldClose = downOnBackdrop && e.target === modal;
    downOnBackdrop = false;
    if (shouldClose) modal.close();
  });

  // Wire initial static links immediately before remote config returns
  const listEl = $('footer-links-list');
  listEl?.querySelectorAll('a[data-footer-id]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.dataset.footerId;
      const cfgItem = (activeHomePageConfig?.footerLinks || DEFAULT_FOOTER_LINKS).find((f) => f.id === id);
      if (cfgItem && cfgItem.mode === 'modal') {
        e.preventDefault();
        openFooterInfoModal(cfgItem);
      }
    });
  });
}

function renderConfiguredFooter(config = activeHomePageConfig) {
  const footer = document.querySelector('footer.footer');
  const listEl = $('footer-links-list') || document.querySelector('.footer__links');
  if (!footer || !listEl) return;

  const showFooter = config?.showFooter !== false;
  footer.hidden = !showFooter;
  footer.style.display = showFooter ? '' : 'none';

  const links = Array.isArray(config?.footerLinks) && config.footerLinks.length
    ? config.footerLinks
    : DEFAULT_FOOTER_LINKS;

  listEl.innerHTML = '';
  links.forEach((item) => {
    if (item.visible === false) return;
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.textContent = item.label || 'Link';
    a.dataset.footerId = item.id;

    if (item.mode === 'link') {
      const targetUrl = String(item.url || '#').trim() || '#';
      a.href = targetUrl;
      if (/^https?:\/\//i.test(targetUrl)) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
    } else {
      a.href = `#${item.id || 'info'}`;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        openFooterInfoModal(item);
      });
    }

    li.appendChild(a);
    applyElementOffset(li, item);
    listEl.appendChild(li);
  });
}

export function applyHomeFilters() {
  const catalog = getActiveCatalog();

  $('nav-films-btn')?.classList.toggle('active', activeContentType === 'movie');
  $('nav-series-btn')?.classList.toggle('active', activeContentType === 'series');
  $('nav-people-btn')?.classList.remove('active');

  updateHomeFiltersUI();

  const hasTaxonomyFilter = countActiveHomeFilters() > 0;
  const isFiltered = activeContentType !== 'all' || hasTaxonomyFilter;

  const filtered = isFiltered
    ? catalog.filter((m) => matchesTaxonomyFilters(m, { contentType: activeContentType, ...homeFilters }))
    : catalog;

  renderConfiguredHomeRows(filtered, { preservePeople: true });
}

function closeHomeFiltersPopover() {
  const popover = $('home-filters-popover');
  const btn = $('home-filters-btn');
  if (popover) popover.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function initHomeFiltersPopover() {
  const btn = $('home-filters-btn');
  const popover = $('home-filters-popover');
  if (!btn || !popover || btn.dataset.filtersInit) return;
  btn.dataset.filtersInit = '1';

  populateHomeFilterSelects();

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const willOpen = popover.hidden;
    popover.hidden = !willOpen;
    btn.setAttribute('aria-expanded', String(willOpen));
  });

  const bindings = [
    ['home-filter-genre', 'genre'],
    ['home-filter-format', 'formatMedium'],
    ['home-filter-industry', 'filmIndustry'],
    ['home-filter-rating', 'audienceRating'],
    ['home-filter-scale', 'productionScale'],
    ['home-filter-subgenre', 'subGenre'],
    ['home-filter-language', 'language'],
    ['home-filter-year', 'releaseYear'],
    ['home-filter-resolution', 'resolution'],
    ['home-filter-source', 'videoSource']
  ];

  bindings.forEach(([id, key]) => {
    $(id)?.addEventListener('change', (e) => {
      homeFilters[key] = e.target.value || (key === 'genre' ? 'all' : '');
      applyHomeFilters();
    });
  });

  $('home-filters-clear-btn')?.addEventListener('click', () => {
    homeFilters.genre = 'all';
    homeFilters.formatMedium = '';
    homeFilters.filmIndustry = '';
    homeFilters.audienceRating = '';
    homeFilters.productionScale = '';
    homeFilters.subGenre = '';
    homeFilters.language = '';
    homeFilters.releaseYear = '';
    homeFilters.resolution = '';
    homeFilters.videoSource = '';
    applyHomeFilters();
  });

  document.addEventListener('click', (e) => {
    if (popover.hidden) return;
    if (!e.target.closest('#home-filters-wrap') && !e.target.closest('.glass-select__menu')) {
      closeHomeFiltersPopover();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !popover.hidden) {
      closeHomeFiltersPopover();
    }
  });
}

export function applyContentTypeFilter(type = 'all') {
  activeContentType = type || 'all';
  applyHomeFilters();
}

export function resetHomeView() {
  const wasOnHome = isHomeViewActive();
  if (!wasOnHome) {
    navigateToHome();
  } else {
    if (window.location.search || window.location.hash) {
      history.pushState(null, '', 'index.html');
    }
    renderContinueWatchingRail();
  }
  activeContentType = 'all';
  homeFilters.genre = 'all';
  homeFilters.formatMedium = '';
  homeFilters.filmIndustry = '';
  homeFilters.audienceRating = '';
  homeFilters.productionScale = '';
  homeFilters.subGenre = '';
  homeFilters.language = '';
  homeFilters.releaseYear = '';
  homeFilters.resolution = '';
  homeFilters.videoSource = '';
  closeHomeFiltersPopover();
  applyHomeFilters();
  $('nav-films-btn')?.classList.remove('active');
  $('nav-series-btn')?.classList.remove('active');
  $('nav-people-btn')?.classList.remove('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function applyGenreFilter(genre, category = 'storyGenre') {
  homeFilters.genre = 'all';
  homeFilters.formatMedium = '';
  homeFilters.filmIndustry = '';
  homeFilters.audienceRating = '';
  homeFilters.productionScale = '';
  homeFilters.subGenre = '';
  homeFilters.language = '';
  homeFilters.releaseYear = '';
  homeFilters.resolution = '';
  homeFilters.videoSource = '';

  const val = String(genre || 'all').trim();
  if (val && val.toLowerCase() !== 'all' && category !== 'all') {
    switch (category) {
      case 'formatMedium':
        homeFilters.formatMedium = val;
        break;
      case 'filmIndustry':
        homeFilters.filmIndustry = val;
        break;
      case 'ageRating':
        homeFilters.audienceRating = val;
        break;
      case 'productionScale':
        homeFilters.productionScale = val;
        break;
      case 'subGenre':
        homeFilters.subGenre = val;
        break;
      case 'language':
        homeFilters.language = val;
        break;
      case 'releaseYear':
        homeFilters.releaseYear = val;
        break;
      case 'resolution':
        homeFilters.resolution = val;
        break;
      case 'videoSource':
        homeFilters.videoSource = val;
        break;
      case 'storyGenre':
      default:
        homeFilters.genre = val;
        break;
    }
  }
  applyHomeFilters();
}

function buildHeroSlideNode(movie, index, config, { isClone = false } = {}) {
  const slide = document.createElement('article');
  slide.className = 'hero__slide';
  slide.dataset.realIdx = String(index);
  if (isClone) {
    slide.dataset.clone = 'true';
    slide.setAttribute('aria-hidden', 'true');
  }

  const backdropWrap = document.createElement('div');
  backdropWrap.className = 'hero__backdrop-wrapper';

  const img = document.createElement('img');
  img.className = 'hero__backdrop';
  if (!isClone && index === 0) img.id = 'hero-backdrop-img';
  img.alt = `${movie.title || 'Featured'} Backdrop`;
  img.width = 1600;
  img.height = 900;
  img.decoding = 'async';
  if (!isClone && index === 0) img.setAttribute('fetchpriority', 'high');

  const highBackdrop = movie.backdropUrl || '';
  const lowBackdrop = movie.backdropLow || getLowResBackdrop(highBackdrop);
  img.setAttribute('data-src-normal', highBackdrop);
  img.setAttribute('data-src-low', lowBackdrop);
  img.style.objectPosition = movie.backdropPosition || 'center 20%';
  img.style.transform = movie.backdropFlip ? 'scaleX(-1)' : '';
  img.hidden = true;

  const grad = document.createElement('div');
  grad.className = 'hero__gradient-overlay';
  backdropWrap.append(img, grad);

  const content = document.createElement('div');
  content.className = 'hero__content';

  const badgeRow = document.createElement('div');
  badgeRow.className = 'hero__badge-row';

  const r = movie.rating && String(movie.rating).trim();
  const hasRating = Boolean(r && !['NR', 'N/A', '0'].includes(r.toUpperCase()));
  const ratingBtn = document.createElement('button');
  ratingBtn.type = 'button';
  ratingBtn.className = 'badge badge--rating badge--rating-interactive badge--imdb-cta';
  ratingBtn.dataset.heroEl = 'imdb';
  if (!isClone && index === 0) ratingBtn.id = 'hero-badge-rating';
  ratingBtn.title = 'Explore titles by IMDb rating';
  const starSvg = createSvgIcon(16, 16, '');
  starSvg.innerHTML = '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>';
  const ratingText = document.createElement('span');
  if (!isClone && index === 0) ratingText.id = 'hero-rating-text';
  ratingText.textContent = hasRating ? `IMDB ${r}` : 'IMDB';
  ratingBtn.append(starSvg, ratingText);
  if (hasRating) {
    ratingBtn.dataset.rating = r;
    ratingBtn.onclick = () => openImdbExplorerModal(r);
  } else {
    ratingBtn.hidden = true;
  }

  const featuredBadge = document.createElement('span');
  featuredBadge.className = 'badge badge--primary';
  featuredBadge.dataset.heroEl = 'featured';
  if (!isClone && index === 0) featuredBadge.id = 'hero-featured-badge';
  featuredBadge.textContent = 'FEATURED SPOTLIGHT';

  const qualityBadge = document.createElement('span');
  qualityBadge.className = 'badge badge--quality';
  qualityBadge.dataset.heroEl = 'quality';
  if (!isClone && index === 0) qualityBadge.id = 'hero-badge-quality';
  const heroQualMeta = computeStreamQualityInfo(movie);
  if (heroQualMeta.detailBadge) {
    qualityBadge.textContent = heroQualMeta.detailBadge;
  } else {
    qualityBadge.hidden = true;
  }

  const yearBadge = document.createElement('span');
  yearBadge.className = 'badge badge--meta';
  yearBadge.dataset.heroEl = 'year';
  if (!isClone && index === 0) yearBadge.id = 'hero-badge-year';
  if (movie.year && String(movie.year).trim() && String(movie.year).trim() !== '0') {
    yearBadge.textContent = String(movie.year).trim();
  } else {
    yearBadge.hidden = true;
  }

  const durationBadge = document.createElement('span');
  durationBadge.className = 'badge badge--meta';
  durationBadge.dataset.heroEl = 'duration';
  if (!isClone && index === 0) durationBadge.id = 'hero-badge-duration';
  if (movie.duration && movie.duration.trim() && movie.duration.toUpperCase() !== 'N/A') {
    durationBadge.textContent = movie.duration.trim();
  } else {
    durationBadge.hidden = true;
  }

  badgeRow.append(ratingBtn, featuredBadge, qualityBadge, yearBadge, durationBadge);

  const titleHeading = document.createElement(!isClone && index === 0 ? 'h1' : 'h2');
  titleHeading.className = 'hero__title';
  if (!isClone && index === 0) titleHeading.id = 'hero-title';
  titleHeading.textContent = movie.title || '';

  const synopsisEl = document.createElement('p');
  synopsisEl.className = 'hero__synopsis';
  if (!isClone && index === 0) synopsisEl.id = 'hero-synopsis';
  if (movie.synopsis && movie.synopsis.trim()) {
    synopsisEl.textContent = movie.synopsis.trim();
  } else {
    synopsisEl.hidden = true;
  }

  const actionsRow = document.createElement('div');
  actionsRow.className = 'hero__actions';
  if (!isClone && index === 0) actionsRow.id = 'hero-actions-row';

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'btn btn--primary btn--play';
  playBtn.dataset.heroEl = 'watch';
  if (!isClone && index === 0) playBtn.id = 'hero-play-btn';
  playBtn.setAttribute('aria-label', `Watch ${movie.title || 'featured movie'}`);
  playBtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M8.8 5.4C7.1 4.4 5 5.6 5 7.6V16.4C5 18.4 7.1 19.6 8.8 18.6L16.8 13.9C18.5 12.9 18.5 11.1 16.8 10.1Z"></path></svg><span>Watch Now</span>';
  applyWatchButtonProgressUI(playBtn, playBtn.querySelector('span'), movie);
  playBtn.onclick = () => playMovieHeroTarget(movie);

  const trailerUrl = String(movie.trailerUrl || '').trim();
  const hasTrailer = Boolean(trailerUrl);
  const trailerBtn = document.createElement('button');
  trailerBtn.type = 'button';
  trailerBtn.className = 'btn btn--trailer';
  trailerBtn.dataset.heroEl = 'trailer';
  trailerBtn.dataset.hasTrailer = hasTrailer ? '1' : '0';
  if (!isClone && index === 0) trailerBtn.id = 'hero-home-trailer-btn';
  trailerBtn.setAttribute('aria-label', `Watch ${movie.title || 'featured movie'} trailer`);
  trailerBtn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="1.5" y="4.5" width="21" height="15" rx="4.5" fill="#FF0000"></rect><path d="M10 8.8L15.8 12L10 15.2Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="1.3" stroke-linejoin="round"></path></svg><span>Trailer</span>';
  if (hasTrailer) {
    trailerBtn.onclick = () => playTrailer(movie);
  } else {
    trailerBtn.hidden = true;
  }

  const infoBtn = document.createElement('button');
  infoBtn.type = 'button';
  infoBtn.className = 'btn btn--glass';
  infoBtn.dataset.heroEl = 'info';
  if (!isClone && index === 0) infoBtn.id = 'hero-info-btn';
  infoBtn.setAttribute('aria-label', `View more details about ${movie.title || 'featured movie'}`);
  infoBtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg><span>More Info</span>';
  infoBtn.onclick = () => navigateToMovie(movie.id || movie._id);

  if (isClone) {
    [ratingBtn, playBtn, trailerBtn, infoBtn].forEach((b) => { b.tabIndex = -1; });
  }

  actionsRow.append(playBtn, trailerBtn, infoBtn);
  content.append(badgeRow, titleHeading, synopsisEl, actionsRow);
  applyHeroElementsToContent(content, config);
  slide.append(backdropWrap, content);
  return slide;
}

function buildEmptyHeroSlide(config) {
  const slide = document.createElement('article');
  slide.className = 'hero__slide is-active-slide';
  slide.id = 'hero-initial-slide';
  slide.innerHTML = `
    <div class="hero__backdrop-wrapper">
      <img src="" alt="Hero Backdrop" class="hero__backdrop" id="hero-backdrop-img" width="1600" height="900" hidden>
      <div class="hero__gradient-overlay"></div>
    </div>
    <div class="hero__content">
      <div class="hero__badge-row" id="hero-badge-row"></div>
      <h1 class="hero__title" id="hero-title">Your Catalog Is Empty</h1>
      <p class="hero__synopsis" id="hero-synopsis">No titles have been published yet. Sign in to Admin CMS to import and publish your first movie or series.</p>
      <div class="hero__actions" id="hero-actions-row"></div>
    </div>
  `;
  applyHeroElementsToContent(slide.querySelector('.hero__content'), config);
  return slide;
}

export function renderHeroSpotlight({ movies = null, config = activeHomePageConfig, forceAllowEmpty = false } = {}) {
  const candidateMovies = Array.isArray(movies) ? movies : getActiveCatalog();
  const resolved = resolveHeroSpotlightMovies(candidateMovies, config);
  const hasItems = Array.isArray(resolved?.items) && resolved.items.length > 0;

  if (!hasItems) {
    // Never overwrite a populated hero with empty fallback unless API genuinely confirmed 0 movies
    if (heroHydrationState.renderedNonEmptyHero && !(forceAllowEmpty && heroHydrationState.moviesOk)) {
      return;
    }
    // Keep static initial placeholder hidden until catalog API completes
    if (!heroHydrationState.moviesResolved && !forceAllowEmpty) {
      return;
    }
    heroHydrationState.renderedNonEmptyHero = false;
    setupHeroCarousel([], config);
    return;
  }

  heroHydrationState.renderedNonEmptyHero = Boolean(setupHeroCarousel(candidateMovies, config));
}

function ensureHeroTrackNode(heroBanner) {
  let track = $('hero-track');
  if (track) return { track, viewport: $('hero-viewport') };
  if (!heroBanner) return { track: null, viewport: null };

  // Self-heal missing carousel wrappers (e.g., stale cached shell) before hydrating slides
  heroBanner.querySelectorAll(':scope > .hero__backdrop-wrapper, :scope > .hero__content').forEach((el) => el.remove());
  const viewport = document.createElement('div');
  viewport.className = 'hero__viewport';
  viewport.id = 'hero-viewport';
  track = document.createElement('div');
  track.className = 'hero__track';
  track.id = 'hero-track';
  viewport.appendChild(track);
  const nav = $('hero-carousel-nav');
  if (nav && nav.parentElement === heroBanner) {
    heroBanner.insertBefore(viewport, nav);
  } else {
    heroBanner.prepend(viewport);
  }
  return { track, viewport };
}

function setupHeroCarousel(movies, config = activeHomePageConfig) {
  const heroBanner = $('hero-banner');
  const ensured = ensureHeroTrackNode(heroBanner);
  const track = ensured.track;
  const viewport = ensured.viewport;
  const dotsContainer = $('hero-dots');
  const navContainer = $('hero-carousel-nav');
  if (!track) return false;

  clearTimeout(heroCarouselTimer);
  heroCarouselTimer = null;

  const hs = normalizeHeroSpotlightConfig(config?.heroSpotlight);
  const resolved = resolveHeroSpotlightMovies(movies, config);
  const candidates = Array.isArray(resolved?.items) ? resolved.items : [];

  if (!candidates.length) {
    heroCarouselIndex = 0;
    track.classList.add('is-no-transition');
    track.style.transform = 'translate3d(0, 0, 0)';
    atomicSwapChildren(track, [buildEmptyHeroSlide(config)], { preserveHeight: false, fade: false });
    void track.offsetWidth;
    track.classList.remove('is-no-transition');
    if (navContainer) navContainer.hidden = true;
    if (dotsContainer) dotsContainer.replaceChildren();
    return;
  }

  const realCount = candidates.length;
  const hasLoop = realCount > 1;
  const slidesFrag = document.createDocumentFragment();

  if (hasLoop) {
    // Seamless boundary loop: [cloneOfLast, ...realSlides, cloneOfFirst]
    slidesFrag.appendChild(buildHeroSlideNode(candidates[realCount - 1], realCount - 1, config, { isClone: true }));
    candidates.forEach((movie, idx) => {
      slidesFrag.appendChild(buildHeroSlideNode(movie, idx, config));
    });
    slidesFrag.appendChild(buildHeroSlideNode(candidates[0], 0, config, { isClone: true }));
  } else {
    slidesFrag.appendChild(buildHeroSlideNode(candidates[0], 0, config));
  }

  atomicSwapChildren(track, slidesFrag, { preserveHeight: false, fade: false });

  const HERO_TRANSITION_MS = 950;
  let trackIdx = hasLoop ? 1 : 0;
  let isTransitioning = false;
  let isHoverPaused = false;
  let isTouching = false;
  let isPageHidden = Boolean(document.hidden);
  let isTrailerPaused = Boolean($('cinehub-floating-player')?.classList.contains('is-trailer') && !$('cinehub-floating-player')?.hidden);
  let boundarySafetyTimer = null;
  heroCarouselIndex = 0;

  const stopAutoSwipe = () => {
    clearTimeout(heroCarouselTimer);
    heroCarouselTimer = null;
  };

  const updateActiveSlideClasses = (activeTIdx) => {
    Array.from(track.children).forEach((slideEl, i) => {
      const isActive = i === activeTIdx;
      slideEl.classList.toggle('is-active-slide', isActive);
      if (isActive) {
        slideEl.style.opacity = '';
        slideEl.style.transform = '';
        const bw = slideEl.querySelector('.hero__backdrop-wrapper');
        if (bw) {
          bw.style.transform = '';
          bw.style.opacity = '';
        }
        const hc = slideEl.querySelector('.hero__content');
        if (hc) {
          hc.style.transform = '';
          hc.style.opacity = '';
        }
      }
    });
  };

  const snapActiveSlideClean = (targetIdx) => {
    clearTimeout(boundarySafetyTimer);
    boundarySafetyTimer = null;
    isTransitioning = false;
    const maxIdx = Math.max(0, track.children.length - 1);
    const bounded = Math.max(0, Math.min(maxIdx, targetIdx));
    const wrapped = hasLoop && bounded >= realCount + 1
      ? 1
      : (hasLoop && bounded <= 0 ? realCount : bounded);

    track.classList.remove('is-dragging');
    viewport?.classList.remove('is-pointer-dragging');
    track.classList.add('is-no-transition');
    trackIdx = wrapped;
    attachSlideWindow(trackIdx);
    updateActiveSlideClasses(trackIdx);
    track.style.transform = `translate3d(-${trackIdx * 100}%, 0, 0)`;

    const activeSlide = track.children[trackIdx];
    const bw = activeSlide?.querySelector('.hero__backdrop-wrapper');
    const hc = activeSlide?.querySelector('.hero__content');
    if (bw) { bw.style.transform = 'none'; bw.style.opacity = '1'; }
    if (hc) { hc.style.transform = 'none'; hc.style.opacity = '1'; }

    void track.offsetWidth;
    track.classList.remove('is-no-transition');

    const activeReal = hasLoop ? Math.max(0, Math.min(realCount - 1, trackIdx - 1)) : 0;
    heroCarouselIndex = activeReal;
    if (dotsContainer) {
      dotsContainer.querySelectorAll('.hero-dot').forEach((d, i) => {
        d.classList.toggle('is-active', i === activeReal);
        d.setAttribute('aria-selected', String(i === activeReal));
      });
    }
  };

  const setTrackInstant = (targetTrackIdx) => {
    clearTimeout(boundarySafetyTimer);
    boundarySafetyTimer = null;
    const maxIdx = Math.max(0, track.children.length - 1);
    const bounded = Math.max(0, Math.min(maxIdx, targetTrackIdx));
    track.classList.remove('is-dragging');
    viewport?.classList.remove('is-pointer-dragging');
    track.classList.add('is-no-transition');
    trackIdx = bounded;
    attachSlideWindow(trackIdx);
    track.style.transform = `translate3d(-${trackIdx * 100}%, 0, 0)`;
    updateActiveSlideClasses(trackIdx);
    void track.offsetWidth;
    track.classList.remove('is-no-transition');
    isTransitioning = false;
  };

  // Low-data friendly lazy window: attach backdrops only for active, adjacent, and needed boundary clones
  const attachSlideWindow = (activeTIdx) => {
    const low = isLowDataMode();
    const totalNodes = track.children.length;
    const keepIndices = new Set([activeTIdx]);
    if (totalNodes > 1) {
      if (activeTIdx - 1 >= 0) keepIndices.add(activeTIdx - 1);
      if (activeTIdx + 1 < totalNodes) keepIndices.add(activeTIdx + 1);
      if (hasLoop && activeTIdx === 1) keepIndices.add(totalNodes - 1);
      if (hasLoop && activeTIdx === realCount) keepIndices.add(0);
    }

    keepIndices.forEach((i) => {
      const img = track.children[i]?.querySelector('.hero__backdrop');
      if (!img) return;
      const normalSrc = img.getAttribute('data-src-normal') || '';
      const lowSrc = img.getAttribute('data-src-low') || normalSrc;
      const targetSrc = low ? lowSrc : normalSrc;
      if (targetSrc) {
        img.loading = 'eager';
        img.decoding = 'async';
        if (i === activeTIdx) img.setAttribute('fetchpriority', 'high');
        if (img.getAttribute('src') !== targetSrc) img.src = targetSrc;
        img.hidden = false;
        syncImageDecodedState(img);
        if (i === activeTIdx) loadAndDecodeImage(targetSrc);
      } else {
        img.removeAttribute('src');
        img.hidden = true;
      }
    });
  };

  const scheduleNextAutoSwipe = () => {
    stopAutoSwipe();
    if (!hasLoop || isHoverPaused || isTouching || isPageHidden || isTrailerPaused || isTransitioning) return;
    const delayMs = Math.max(3000, Math.min(30000, Number(hs.intervalSeconds || 6) * 1000));
    heroCarouselTimer = setTimeout(() => {
      advanceToTrackIdx(trackIdx + 1, { animate: true });
    }, delayMs);
  };

  const finishTransition = () => {
    clearTimeout(boundarySafetyTimer);
    boundarySafetyTimer = null;

    if (hasLoop && trackIdx >= realCount + 1) {
      attachSlideWindow(1);
      setTrackInstant(1);
    } else if (hasLoop && trackIdx <= 0) {
      attachSlideWindow(realCount);
      setTrackInstant(realCount);
    } else {
      isTransitioning = false;
      track.classList.remove('is-no-transition', 'is-dragging');
      track.style.transform = `translate3d(-${trackIdx * 100}%, 0, 0)`;
      attachSlideWindow(trackIdx);
      updateActiveSlideClasses(trackIdx);
    }
    scheduleNextAutoSwipe();
  };

  if (track._heroTransitionEndHandler) {
    track.removeEventListener('transitionend', track._heroTransitionEndHandler);
  }
  track._heroTransitionEndHandler = (e) => {
    if (e.target !== track || e.propertyName !== 'transform') return;
    finishTransition();
  };
  track.addEventListener('transitionend', track._heroTransitionEndHandler);

  const syncDots = (realIdx) => {
    heroCarouselIndex = realIdx;
    if (dotsContainer) {
      dotsContainer.querySelectorAll('.hero-dot').forEach((d, i) => {
        d.classList.toggle('is-active', i === realIdx);
        d.setAttribute('aria-selected', String(i === realIdx));
      });
    }
  };

  const advanceToTrackIdx = (targetTIdx, { animate = true, force = false } = {}) => {
    stopAutoSwipe();
    if (!hasLoop) {
      attachSlideWindow(0);
      setTrackInstant(0);
      syncDots(0);
      return;
    }

    if (isTransitioning) {
      if (force || trackIdx <= 0 || trackIdx >= realCount + 1) {
        finishTransition();
      } else {
        return;
      }
    }

    const clamped = Math.max(0, Math.min(realCount + 1, targetTIdx));
    const targetRealIdx = clamped === 0
      ? realCount - 1
      : clamped === realCount + 1
        ? 0
        : clamped - 1;

    attachSlideWindow(clamped);
    syncDots(targetRealIdx);

    if (!animate || isLowDataMode() || isPageHidden) {
      const wrapped = clamped === realCount + 1 ? 1 : (clamped === 0 ? realCount : clamped);
      attachSlideWindow(wrapped);
      setTrackInstant(wrapped);
      scheduleNextAutoSwipe();
      return;
    }

    isTransitioning = true;
    trackIdx = clamped;
    track.classList.remove('is-no-transition', 'is-dragging');
    updateActiveSlideClasses(trackIdx);
    void track.offsetWidth;
    track.style.transform = `translate3d(-${trackIdx * 100}%, 0, 0)`;

    clearTimeout(boundarySafetyTimer);
    boundarySafetyTimer = setTimeout(finishTransition, HERO_TRANSITION_MS + 100);
  };

  if (hasLoop && navContainer && dotsContainer) {
    navContainer.hidden = false;
    const dotsFrag = document.createDocumentFragment();
    candidates.forEach((m, i) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `hero-dot${i === 0 ? ' is-active' : ''}`;
      dot.dataset.idx = String(i);
      dot.setAttribute('role', 'tab');
      dot.setAttribute('aria-selected', String(i === 0));
      dot.setAttribute('aria-label', `Show spotlight ${i + 1}: ${m.title || ''}`);
      dot.onclick = (e) => {
        if (e.detail > 0) dot.blur();
        advanceToTrackIdx(i + 1, { animate: true });
      };
      dotsFrag.appendChild(dot);
    });
    dotsContainer.replaceChildren(dotsFrag);

    const prevBtn = $('hero-prev-btn');
    const nextBtn = $('hero-next-btn');
    if (prevBtn) {
      prevBtn.onclick = (e) => {
        if (e.detail > 0) prevBtn.blur();
        advanceToTrackIdx(trackIdx - 1, { animate: true });
      };
    }
    if (nextBtn) {
      nextBtn.onclick = (e) => {
        if (e.detail > 0) nextBtn.blur();
        advanceToTrackIdx(trackIdx + 1, { animate: true });
      };
    }
  } else {
    if (navContainer) navContainer.hidden = true;
    if (dotsContainer) dotsContainer.replaceChildren();
  }

  const syncCtrlFns = (ctrl) => {
    ctrl.hasLoop = () => hasLoop;
    ctrl.getTrackIndex = () => trackIdx;
    ctrl.onAdvance = advanceToTrackIdx;
    ctrl.settleBeforeDrag = () => {
      clearTimeout(boundarySafetyTimer);
      boundarySafetyTimer = null;
      if (hasLoop && (trackIdx <= 0 || trackIdx >= realCount + 1)) {
        const wrapped = trackIdx >= realCount + 1 ? 1 : realCount;
        attachSlideWindow(wrapped);
        setTrackInstant(wrapped);
      } else {
        setTrackInstant(trackIdx);
      }
    };
    ctrl.onHoverChange = (paused) => {
      isHoverPaused = Boolean(paused);
      if (isHoverPaused) {
        stopAutoSwipe();
      } else {
        scheduleNextAutoSwipe();
      }
    };
    ctrl.onTouchState = (active) => {
      isTouching = Boolean(active);
      if (isTouching) {
        stopAutoSwipe();
      } else {
        scheduleNextAutoSwipe();
      }
    };
    ctrl.onVisibilityChange = (hiddenNow) => {
      isPageHidden = Boolean(hiddenNow);
      if (isPageHidden) {
        stopAutoSwipe();
        if (isTransitioning) {
          snapActiveSlideClean(trackIdx);
        }
      } else {
        snapActiveSlideClean(trackIdx);
        scheduleNextAutoSwipe();
      }
    };
    ctrl.onBackgroundPause = () => {
      stopAutoSwipe();
      snapActiveSlideClean(trackIdx);
    };
    ctrl.onForegroundResume = () => {
      isPageHidden = Boolean(document.hidden);
      isHoverPaused = false;
      isTouching = false;
      snapActiveSlideClean(trackIdx);
      scheduleNextAutoSwipe();
    };
    ctrl.onTrailerState = (active) => {
      isTrailerPaused = Boolean(active);
      if (isTrailerPaused) {
        stopAutoSwipe();
      } else if (!isTransitioning) {
        scheduleNextAutoSwipe();
      }
    };
  };

  if (heroBanner && !heroBanner._heroController) {
    const ctrl = {};
    syncCtrlFns(ctrl);
    heroBanner._heroController = ctrl;

    heroBanner.addEventListener('mouseenter', () => heroBanner._heroController.onHoverChange(true));
    heroBanner.addEventListener('mouseleave', () => heroBanner._heroController.onHoverChange(false));

    heroBanner._heroVisibilityHandler = () => {
      heroBanner._heroController?.onVisibilityChange(Boolean(document.hidden));
    };
    document.addEventListener('visibilitychange', heroBanner._heroVisibilityHandler);

    heroBanner._heroPageHideHandler = () => {
      heroBanner._heroController?.onBackgroundPause?.();
    };
    window.addEventListener('pagehide', heroBanner._heroPageHideHandler);

    heroBanner._heroPageShowHandler = (event) => {
      const ctrlNow = heroBanner._heroController;
      if (event?.persisted || isHomeViewActive()) {
        if (!heroHydrationState.renderedNonEmptyHero) {
          const curCat = getActiveCatalog();
          if (curCat.length) {
            renderHeroSpotlight({ movies: curCat, config: activeHomePageConfig });
          } else {
            fetchMoviesCatalog().then((fetched) => {
              if (Array.isArray(fetched) && fetched.length) {
                fetched.forEach(cacheMovie);
                renderHeroSpotlight({ movies: fetched, config: activeHomePageConfig });
              }
            });
          }
          return;
        }
        ctrlNow?.onForegroundResume?.();
      }
    };
    window.addEventListener('pageshow', heroBanner._heroPageShowHandler);

    heroBanner._heroTrailerVisibilityHandler = (e) => {
      const active = Boolean(e?.detail?.open && e?.detail?.isTrailer);
      heroBanner._heroController?.onTrailerState?.(active);
    };
    window.addEventListener('cinehub:playervisibility', heroBanner._heroTrailerVisibilityHandler);

    const touchSurface = viewport || heroBanner;
    const INTERACTIVE_HERO_SELECTOR = 'a, button, input, select, textarea, label, .btn, .hero__carousel-nav, .hero-nav-btn, .hero-dot, .social-pill';
    let activePointerId = null;
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let deltaX = 0;
    let axisLocked = false;
    let horizontalIntent = false;
    let suppressNextClickUntil = 0;

    const isInteractiveHeroTarget = (target) =>
      target instanceof Element && Boolean(target.closest(INTERACTIVE_HERO_SELECTOR));

    touchSurface.addEventListener('dragstart', (e) => e.preventDefault());

    touchSurface.addEventListener('click', (e) => {
      if (Date.now() < suppressNextClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    const onWindowPointerMove = (e) => {
      if (!isDragging || e.pointerId !== activePointerId) return;
      const c = heroBanner._heroController;
      if (!c || !c.hasLoop()) return;

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!axisLocked && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        axisLocked = true;
        horizontalIntent = Math.abs(dx) >= Math.abs(dy) || e.pointerType === 'mouse';
        if (!horizontalIntent) {
          finishPointerDrag(e, { canceled: true });
          return;
        }
        track.classList.add('is-dragging');
        touchSurface.classList.add('is-pointer-dragging');
      }

      if (!horizontalIntent) return;
      deltaX = dx;
      const basePct = -(c.getTrackIndex() * 100);
      track.style.transform = `translate3d(calc(${basePct}% + ${deltaX}px), 0, 0)`;
    };

    const finishPointerDrag = (e, { canceled = false } = {}) => {
      if (!isDragging) return;
      if (e?.pointerId != null && e.pointerId !== activePointerId) return;

      const capturedId = activePointerId;
      activePointerId = null;
      isDragging = false;

      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', finishPointerDrag);
      window.removeEventListener('pointercancel', finishPointerDrag);
      window.removeEventListener('blur', finishPointerDrag);

      if (capturedId !== null) {
        try {
          if (touchSurface.hasPointerCapture?.(capturedId)) {
            touchSurface.releasePointerCapture(capturedId);
          }
        } catch {}
      }

      track.classList.remove('is-dragging');
      touchSurface.classList.remove('is-pointer-dragging');

      const c = heroBanner._heroController;
      const movedX = deltaX;
      const hadHorizontalDrag = horizontalIntent && Math.abs(movedX) > 6;
      deltaX = 0;
      axisLocked = false;
      horizontalIntent = false;

      if (hadHorizontalDrag) {
        suppressNextClickUntil = Date.now() + 260;
      }

      if (c) {
        const threshold = Math.min(50, (touchSurface.clientWidth || 320) * 0.16);
        if (!canceled && hadHorizontalDrag && Math.abs(movedX) >= threshold) {
          c.onAdvance(movedX < 0 ? c.getTrackIndex() + 1 : c.getTrackIndex() - 1, { animate: true, force: true });
        } else if (hadHorizontalDrag) {
          c.onAdvance(c.getTrackIndex(), { animate: true, force: true });
        } else {
          // Zero/tiny movement: ensure clean resting transform with no inline calc leftovers
          c.settleBeforeDrag();
        }
        c.onTouchState(false);
      }
    };

    touchSurface.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const c = heroBanner._heroController;
      if (!c || !c.hasLoop()) return;
      if (isInteractiveHeroTarget(e.target)) return;

      c.settleBeforeDrag();

      activePointerId = e.pointerId;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      deltaX = 0;
      axisLocked = false;
      horizontalIntent = false;

      try {
        touchSurface.setPointerCapture?.(e.pointerId);
      } catch {}

      c.onTouchState(true);
      window.addEventListener('pointermove', onWindowPointerMove);
      window.addEventListener('pointerup', finishPointerDrag);
      window.addEventListener('pointercancel', finishPointerDrag);
      window.addEventListener('blur', finishPointerDrag);
    });
  } else if (heroBanner?._heroController) {
    syncCtrlFns(heroBanner._heroController);
  }

  if (viewport) {
    viewport.classList.toggle('is-draggable', hasLoop);
  }

  // Initialize track silently at slide 1 (when looping) or 0 (static single slide) and start deterministic timeout
  advanceToTrackIdx(hasLoop ? 1 : 0, { animate: false, force: true });
  return true;
}

function renderContinueWatchingRail() {
  const section = $('continue-watching');
  const rail = $('continue-watching-rail');
  if (!section || !rail) return;
  const catalog = getActiveCatalog();
  const progress = getWatchProgress();

  const cwEntries = [];
  const seenIds = new Set();

  // Collect all in-progress movies and active/next-episode series cleanly
  catalog.forEach((m) => {
    const mid = String(m.id || m._id || '');
    if (!mid || seenIds.has(mid)) return;

    const isSeries = m.contentType === 'series' && Array.isArray(m.episodes) && m.episodes.length > 0;
    if (isSeries) {
      const summary = getSeriesWatchSummary(m);
      if (summary.status === 'completed') return;
      const inMidEpisode = summary.activeEpisode && (
        (summary.activePercent >= WATCH_START_PERCENT && summary.activePercent < WATCH_COMPLETE_PERCENT) ||
        (summary.activeCurrentTime > 10 && summary.activePercent < WATCH_COMPLETE_PERCENT)
      );
      const hasNext = Boolean(summary.hasNextEpisode && summary.nextEpisode);
      if (!inMidEpisode && !hasNext) return;

      seenIds.add(mid);
      cwEntries.push({
        movie: m,
        isSeries: true,
        summary,
        pct: hasNext ? summary.overallPercent : Math.max(WATCH_START_PERCENT, Math.min(94, summary.activePercent || 0)),
        updatedAt: Number(summary.updatedAt || 0),
        resumeTime: hasNext ? 0 : Number(summary.activeCurrentTime || 0),
        targetSeason: hasNext ? summary.nextEpisode.season : summary.activeEpisode.season,
        targetEpisode: hasNext ? summary.nextEpisode.episode : summary.activeEpisode.episode,
        nextEp: hasNext ? summary.nextEpisode : null,
      });
      return;
    }

    const p = progress[mid] || (m._id && progress[String(m._id)]) || (m.slug && progress[String(m.slug)]);
    if (!p || !Number.isFinite(p.currentTime) || !Number.isFinite(p.duration) || p.duration <= 0) return;
    const rawPct = Math.round((p.currentTime / p.duration) * 100);
    if (p.currentTime <= 10 || rawPct >= WATCH_COMPLETE_PERCENT) return;

    seenIds.add(mid);
    cwEntries.push({
      movie: m,
      isSeries: false,
      summary: null,
      pct: Math.max(WATCH_START_PERCENT, Math.min(94, rawPct)),
      updatedAt: Number(p.updatedAt || 0),
      resumeTime: Number(p.currentTime || 0),
      targetSeason: null,
      targetEpisode: null,
      nextEp: null,
    });
  });

  cwEntries.sort((a, b) => b.updatedAt - a.updatedAt);

  if (!cwEntries.length) {
    section.hidden = true;
    syncHomeSocialBarPlacement(activeHomePageConfig);
    return;
  }

  const frag = document.createDocumentFragment();
  const low = isLowDataMode();
  cwEntries.forEach((entry, idx) => {
    const { movie: m, pct, nextEp } = entry;
    const { posterNormal, posterLow } = getCanonicalPosterPair(m);
    const posterSrc = getCanonicalMoviePoster(m, low);

    const article = document.createElement('article');
    article.className = 'movie-card movie-card--cw';
    article.dataset.movieId = String(m.id || m._id);
    article.tabIndex = 0;
    article.setAttribute('role', 'button');

    const media = document.createElement('div');
    media.className = 'movie-card__media';

    const img = document.createElement('img');
    img.src = posterSrc;
    img.setAttribute('data-src-normal', posterNormal);
    img.setAttribute('data-src-low', posterLow);
    img.alt = m.title || 'Movie poster';
    img.className = 'movie-card__poster';
    img.decoding = 'async';
    img.loading = idx < 8 ? 'eager' : 'lazy';
    if (idx < 4) img.setAttribute('fetchpriority', 'high');
    syncImageDecodedState(img, LOW_DATA_POSTER_PLACEHOLDER);

    const progressBar = document.createElement('div');
    progressBar.className = 'movie-card__progress-bar';
    progressBar.style.width = `${pct}%`;

    const overlay = document.createElement('div');
    overlay.className = 'movie-card__overlay';
    overlay.innerHTML = '<span class="movie-card__play-btn">▶</span>';

    media.append(img, progressBar, overlay, createCardWatchlistButton(m));

    if (nextEp) {
      const nextBadge = document.createElement('div');
      nextBadge.className = 'cw-next-badge';
      nextBadge.textContent = `Next: S${nextEp.season} E${nextEp.episode} • Click to Play`;
      media.appendChild(nextBadge);
    }

    const info = document.createElement('div');
    info.className = 'movie-card__info';
    const titleEl = document.createElement('h3');
    titleEl.className = 'movie-card__title';
    titleEl.textContent = m.title || '';
    info.appendChild(titleEl);

    article.append(media, info);
    applyWatchProgressToCardElement(article, m, { surface: 'card' });

    const startCwPlayback = (e) => {
      if (e && e.target.closest('.card-watchlist-btn')) return;
      if (e) e.preventDefault();
      if (entry.isSeries && entry.targetSeason != null && entry.targetEpisode != null) {
        playMovieStream(m, {
          season: entry.targetSeason,
          episode: entry.targetEpisode,
          forceStartTime: entry.nextEp ? 0 : (entry.resumeTime > 2 ? entry.resumeTime : 0),
          autoPlay: true,
        });
      } else {
        playMovieStream(m, {
          forceStartTime: entry.resumeTime > 2 ? entry.resumeTime : 0,
          autoPlay: true,
        });
      }
    };

    article.onclick = startCwPlayback;
    article.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') startCwPlayback(e);
    };
    frag.appendChild(article);
  });

  atomicSwapChildren(rail, frag, { preserveHeight: true, fade: true });
  enableModernRailScrolling(rail);
  section.hidden = false;
  syncHomeSocialBarPlacement(activeHomePageConfig);
}

function findWatchlistMovie(catalog, id) {
  if (!id || !Array.isArray(catalog)) return null;
  const target = String(id).toLowerCase();
  return catalog.find(
    (m) =>
      (m.id && String(m.id).toLowerCase() === target) ||
      (m._id && String(m._id).toLowerCase() === target) ||
      (m.slug && String(m.slug).toLowerCase() === target)
  ) || null;
}

function closeWatchlistPopover() {
  const popover = $('watchlist-popover');
  const btn = $('nav-watchlist-btn');
  if (popover) popover.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function renderWatchlistNavbar() {
  const btn = $('nav-watchlist-btn');
  const badge = $('nav-watchlist-badge');
  const countLabel = $('watchlist-popover-count');
  const listEl = $('watchlist-popover-list');
  if (!btn || !listEl) return;

  const catalog = getActiveCatalog();
  const rawList = getWatchlist();
  const items = rawList
    .map((rawId) => ({ rawId, movie: findWatchlistMovie(catalog, rawId) }))
    .filter((entry) => Boolean(entry.movie));

  if (badge) {
    badge.textContent = String(items.length);
    badge.hidden = items.length === 0;
  }
  btn.classList.toggle('has-items', items.length > 0);
  if (countLabel) {
    countLabel.textContent = `${items.length} saved`;
  }

  listEl.innerHTML = '';
  if (!items.length) {
    const empty = document.createElement('li');
    empty.className = 'watchlist-popover__empty';
    empty.textContent = 'Your watchlist is empty. Click "♡ Add to Watchlist" on any movie or series.';
    listEl.appendChild(empty);
    return;
  }

  const isLow = isLowDataMode();
  const fragment = document.createDocumentFragment();

  items.forEach(({ rawId, movie }, idx) => {
    const li = document.createElement('li');
    li.className = 'watchlist-popover-item';
    li.setAttribute('tabindex', '0');
    li.setAttribute('role', 'button');

    const { posterNormal, posterLow } = getCanonicalPosterPair(movie);
    const img = document.createElement('img');
    img.className = 'watchlist-popover-item__thumb';
    img.src = getCanonicalMoviePoster(movie, isLow);
    img.setAttribute('data-src-normal', posterNormal);
    img.setAttribute('data-src-low', posterLow);
    img.alt = `${movie.title} poster`;
    img.decoding = 'async';
    img.loading = idx < 8 ? 'eager' : 'lazy';
    syncImageDecodedState(img, LOW_DATA_POSTER_PLACEHOLDER);

    const info = document.createElement('div');
    info.className = 'watchlist-popover-item__info';

    const titleEl = document.createElement('div');
    titleEl.className = 'watchlist-popover-item__title';
    titleEl.textContent = movie.title;

    const metaEl = document.createElement('div');
    metaEl.className = 'watchlist-popover-item__meta';
    const typeLabel = movie.contentType === 'series' ? 'TV Series' : 'Film';
    metaEl.textContent = [movie.year, typeLabel, movie.quality].filter(Boolean).join(' • ');

    info.append(titleEl, metaEl);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'watchlist-popover-item__remove';
    removeBtn.setAttribute('aria-label', `Remove ${movie.title} from watchlist`);
    removeBtn.title = 'Remove from Watchlist';
    removeBtn.textContent = '✕';
    removeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleWatchlist(rawId);
    });

    const openTitle = (e) => {
      if (e.target.closest('.watchlist-popover-item__remove')) return;
      closeWatchlistPopover();
      navigateToMovie(movie.id || movie._id || movie.slug);
    };

    li.addEventListener('click', openTitle);
    li.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openTitle(e);
      }
    });

    li.append(img, info, removeBtn);
    fragment.appendChild(li);
  });

  listEl.appendChild(fragment);
}

function initWatchlistNavbar() {
  const btn = $('nav-watchlist-btn');
  const popover = $('watchlist-popover');
  const wrap = $('watchlist-nav-wrap');
  if (!btn || !popover || !wrap || wrap._watchlistBound) return;
  wrap._watchlistBound = true;

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const willOpen = popover.hidden;
    if (willOpen) {
      renderWatchlistNavbar();
      popover.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      const searchDropdown = $('search-results');
      if (searchDropdown) searchDropdown.hidden = true;
    } else {
      closeWatchlistPopover();
    }
  });

  document.addEventListener('click', (e) => {
    if (popover.hidden) return;
    if (!e.target.closest('#watchlist-nav-wrap')) {
      closeWatchlistPopover();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !popover.hidden) {
      closeWatchlistPopover();
    }
  });

  renderWatchlistNavbar();
}

// ─── Header Navigation Wiring ───────────────────────────────────────────────
function handleBrandNavigation(e) {
  if (e) e.preventDefault();
  const onHome = isHomeViewActive();
  const isFiltered = isContentFiltered();

  // Navigate to Home from other views, or clear active Films/TV Series filter cleanly
  if (!onHome || isFiltered) {
    resetHomeView();
    return;
  }

  // Already on the unfiltered Home Page -> stay zero-reload so active player never tears down
  if ($('view-home')) {
    if (window.location.search || window.location.hash || window.location.pathname.endsWith('movie.html')) {
      history.pushState(null, '', 'index.html');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  window.location.href = 'index.html';
}

function initNavigationEvents() {
  // Brand Logo (Header & Footer): Navigate Home from other views, clear filter, or refresh if already on unfiltered Home
  document.querySelectorAll('#header-brand-logo, .header__brand, #footer-brand-logo, .footer__logo').forEach((el) => {
    el.addEventListener('click', handleBrandNavigation);
  });

  // Top Navbar Empty Space Click: Clear active Films / TV Series filter when filtered
  $('main-header')?.addEventListener('click', (e) => {
    if (
      e.target.closest(
        'a, button, input, select, textarea, label, form, .header__brand, .header__search, .data-mode-control, .search-dropdown, .watchlist-nav-wrap, .watchlist-popover, .pwa-install-wrap, .pwa-install-popover'
      )
    ) {
      return;
    }
    if (isHomeViewActive() && isContentFiltered()) {
      resetHomeView();
    }
  });

  // Navbar Watchlist Heart Button & Popup
  initWatchlistNavbar();

  // Compact Home Taxonomy Filters Popover
  initHomeFiltersPopover();

  // IMDb Rating Explorer Modal
  initImdbExplorerModal();

  // Dynamic Footer Info Modal
  initFooterInfoModal();

  // Top Navbar: Films, TV Series, People (clicking clears active language selection to show full category)
  $('nav-films-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    homeFilters.language = '';
    navigateToHome();
    applyContentTypeFilter('movie');
    $('trending')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('nav-series-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    homeFilters.language = '';
    navigateToHome();
    applyContentTypeFilter('series');
    $('trending')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('nav-people-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    $('nav-films-btn')?.classList.remove('active');
    $('nav-series-btn')?.classList.remove('active');
    $('nav-people-btn')?.classList.add('active');
    navigateToPeopleDirectory(true, { language: '' });
  });

  // Other Nav links: Home (excluding Header & Footer brand logos handled above)
  document.querySelectorAll('a[href="index.html"]:not(#header-brand-logo):not(.header__brand):not(#footer-brand-logo):not(.footer__logo), a[href="#home"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      resetHomeView();
    });
  });

  // Quick-filter bar (supports all 6 taxonomy categories)
  const genreContainer = document.querySelector('.genre-rail__container');
  if (genreContainer) {
    genreContainer.addEventListener('click', (e) => {
      const pill = e.target.closest('.genre-pill');
      if (!pill) return;
      genreContainer.querySelectorAll('.genre-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      const cat = pill.dataset.category || 'storyGenre';
      const val = pill.dataset.value || pill.getAttribute('data-genre') || 'all';
      applyGenreFilter(val, cat);
    });
  }

  // Interactive Breadcrumb links
  $('breadcrumb-home-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    resetHomeView();
  });

  $('bc-category')?.addEventListener('click', (e) => {
    e.preventDefault();
    const cat = $('bc-category')?.textContent?.trim()?.toLowerCase() || '';
    navigateToHome();
    if (cat.includes('series')) {
      applyContentTypeFilter('series');
    } else {
      applyContentTypeFilter('movie');
    }
    $('trending')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('bc-title')?.addEventListener('click', (e) => {
    e.preventDefault();
    $('movie-hero')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // Initialize Modern Rail Scrolling on all rails
  document.querySelectorAll('.movie-carousel, .people-carousel, .genre-rail__container, .people-filter-pills, .related-rail-scroll').forEach(enableModernRailScrolling);

  // Initialize Viewport Vertical Edge-Hover Auto-Scrolling
  enableVerticalEdgeAutoScroll({
    extraInteractiveSelectors: [
      '.search-dropdown',
      '#search-results',
      '.watchlist-popover',
      '#watchlist-popover',
      '#watchlist-nav-wrap',
      '#home-filters-popover',
      '#home-filters-wrap',
      '.pwa-install-popover',
      '#pwa-install-wrap',
      '#cinehub-floating-player',
      '.floating-player',
      '.server-dropdown-menu',
      '.hero__carousel-nav',
    ],
    pauseWhen: (_e, target) => {
      const searchDropdown = $('search-results');
      return Boolean(searchDropdown && !searchDropdown.hidden && target && target.closest('#search-wrapper'));
    },
  });

  // Window popstate event (Browser Back / Forward)
  window.addEventListener('popstate', handlePopState);

  // Zero-reload SPA link interceptor: preserves active floating player across all internal links
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const anchor = e.target.closest('a[href]');
    if (!anchor) return;
    if (anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) return;
    const rawHref = anchor.getAttribute('href') || '';
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) return;

    let url = null;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch {
      return;
    }
    if (url.origin !== window.location.origin) return;
    if (url.pathname.endsWith('admin.html')) return;

    const p = url.pathname.toLowerCase();
    const isHomePath = p === '/' || p.endsWith('/index.html') || p.endsWith('index.html');
    const isMoviePath = p.endsWith('/movie.html') || p.endsWith('movie.html');
    if (!isHomePath && !isMoviePath) return;

    e.preventDefault();
    const params = url.searchParams;
    const mId = params.get('id') || params.get('slug');
    const person = params.get('person');
    const view = params.get('view');
    const type = params.get('type');
    const lang = params.get('lang');

    if (view === 'people') {
      navigateToPeopleDirectory(true, lang ? { language: lang } : {});
    } else if (person) {
      navigateToPerson(person, true);
    } else if (mId) {
      navigateToMovie(mId, true);
    } else {
      navigateToHome(true);
      if (type === 'movie' || type === 'series') {
        applyContentTypeFilter(type);
      } else if (!type && !lang) {
        resetHomeView();
      }
      if (lang) {
        homeFilters.language = lang;
        applyHomeFilters();
      }
    }
  });

  // Custom playmovie event
  window.addEventListener('cinehub:playmovie', (e) => {
    const m = e.detail?.movie;
    if (m?.id || m?._id || m?.slug) {
      navigateToMovie(m.id || m._id || m.slug);
    }
  });

  // Custom navigatetoperson event
  window.addEventListener('cinehub:navigatetoperson', (e) => {
    const person = e.detail?.person;
    if (person) {
      navigateToPerson(person);
    }
  });

  // Reactive watchlist & progress updates
  window.addEventListener('cinehub:watchlistchange', () => {
    renderWatchlistNavbar();
    syncAllCardWatchlistButtons();
    const wlBtn = $('watchlist-toggle-btn');
    if (wlBtn && currentViewedMovie) {
      const inList = isInWatchlist(currentViewedMovie.id || currentViewedMovie._id);
      wlBtn.textContent = inList ? '♥ In Watchlist' : '♡ Add to Watchlist';
      wlBtn.classList.toggle('btn--primary', inList);
      wlBtn.classList.toggle('btn--glass', !inList);
    }
  });
  window.addEventListener('cinehub:progressupdate', () => renderContinueWatchingRail());
  window.addEventListener('cinehub:progresschange', () => syncAllVisibleWatchProgressUI());
}

// ─── PWA Service Worker Registration & Native/Fallback Install ───────────────
function initPWA() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          if (typeof reg.update === 'function') reg.update().catch(() => {});
        })
        .catch(() => {});
    });
  }

  const installWrap = $('pwa-install-wrap');
  const installBtn = $('pwa-install-btn');
  const installPopover = $('pwa-install-popover');
  const installCloseBtn = $('pwa-install-close-btn');
  const installBody = $('pwa-install-popover-body');

  let deferredInstallPrompt = null;

  const isRunningStandalone = () =>
    Boolean(
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.matchMedia?.('(display-mode: window-controls-overlay)')?.matches ||
      window.navigator?.standalone === true
    );

  const closeInstallPopover = () => {
    if (installPopover) installPopover.hidden = true;
    installBtn?.setAttribute('aria-expanded', 'false');
  };

  const syncInstallButtonVisibility = () => {
    const installed = isRunningStandalone();
    if (installWrap) installWrap.hidden = installed;
    if (installBtn) installBtn.hidden = installed;
    if (installed) closeInstallPopover();
  };

  const buildInstallHelpHtml = () => {
    const ua = navigator.userAgent || '';
    const isIOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);

    if (isIOS) {
      return '<p class="pwa-install-popover__step">1. Tap <strong>Share</strong> (square with arrow) in Safari.</p><p class="pwa-install-popover__step">2. Select <strong>Add to Home Screen</strong> to install CineHub.</p>';
    }
    if (isMobile) {
      return '<p class="pwa-install-popover__step">1. Open your browser menu (<strong>⋮</strong>).</p><p class="pwa-install-popover__step">2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>';
    }
    return '<p class="pwa-install-popover__step">Click the <strong>Install</strong> icon in your browser address bar or menu (<strong>⋮</strong> / <strong>⋯</strong>) → <strong>Install CineHub</strong>.</p>';
  };

  syncInstallButtonVisibility();

  try {
    const standaloneMq = window.matchMedia('(display-mode: standalone)');
    standaloneMq.addEventListener?.('change', syncInstallButtonVisibility);
  } catch {}

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    syncInstallButtonVisibility();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    closeInstallPopover();
    if (installWrap) installWrap.hidden = true;
    if (installBtn) installBtn.hidden = true;
  });

  if (installBtn) {
    installBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      closeWatchlistPopover?.();

      if (deferredInstallPrompt) {
        closeInstallPopover();
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;
        try {
          await promptEvent.prompt();
          const choice = await promptEvent.userChoice;
          if (choice?.outcome === 'accepted') {
            if (installWrap) installWrap.hidden = true;
            installBtn.hidden = true;
          }
        } catch {}
        return;
      }

      if (installPopover) {
        const willOpen = installPopover.hidden;
        if (willOpen && installBody) {
          installBody.innerHTML = buildInstallHelpHtml();
        }
        installPopover.hidden = !willOpen;
        installBtn.setAttribute('aria-expanded', String(willOpen));
      }
    });
  }

  installCloseBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeInstallPopover();
  });

  document.addEventListener('click', (e) => {
    if (installPopover && !installPopover.hidden && !e.target.closest?.('#pwa-install-wrap')) {
      closeInstallPopover();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && installPopover && !installPopover.hidden) {
      closeInstallPopover();
    }
  });
}

// ─── Application Bootstrap ───────────────────────────────────────────────────
function renderPublicWelcomePopup(config = activeHomePageConfig) {
  const pathLower = String(window.location?.pathname || '').toLowerCase();
  if (pathLower.includes('admin')) return;
  if (document.getElementById('cinehub-adblock-wall')) return;

  const wp = normalizeWelcomePopupConfig(config?.welcomePopup);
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
  overlay.setAttribute('aria-labelledby', 'welcome-popup-heading');

  const graphicHtml = wp.showGraphic
    ? `
      <div class="welcome-graphic" aria-hidden="true">
        <div class="welcome-graphic__bar">
          <span class="welcome-graphic__back-pill">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
            Back
          </span>
          <span class="welcome-graphic__url">https://cinehub.stream</span>
        </div>
        <div class="welcome-graphic__caption">Tap Browser Back if a mirror opens a redirect tab</div>
      </div>`
    : '';

  const proTipHtml = wp.showProTip
    ? `
      <div class="welcome-protip">
        <div class="welcome-protip__title"></div>
        <div class="welcome-protip__body"></div>
      </div>`
    : '';

  const neverHtml = wp.showNeverAgain
    ? `
      <label class="welcome-modal__never">
        <input type="checkbox" id="welcome-never-checkbox">
        <span id="welcome-never-label"></span>
      </label>`
    : '';

  overlay.innerHTML = `
    <div class="welcome-modal__card">
      <button type="button" id="welcome-close-x" class="welcome-modal__close" aria-label="Close notice">✕</button>
      <div class="welcome-modal__icon" id="welcome-icon" aria-hidden="true"></div>
      <h2 id="welcome-popup-heading" class="welcome-modal__heading">
        <span id="welcome-title-prefix"></span>
        <span id="welcome-title-highlight" class="welcome-modal__heading-accent"></span>
      </h2>
      <p id="welcome-message-body" class="welcome-modal__message"></p>
      ${graphicHtml}
      ${proTipHtml}
      <button type="button" id="welcome-cta-btn" class="btn btn--primary welcome-modal__cta"></button>
      ${neverHtml}
    </div>
  `;

  overlay.querySelector('#welcome-icon').textContent = wp.icon;
  overlay.querySelector('#welcome-title-prefix').textContent = wp.titlePrefix;
  overlay.querySelector('#welcome-title-highlight').textContent = wp.titleHighlight;
  overlay.querySelector('#welcome-message-body').innerHTML = formatWelcomeMessageHtml(wp.messageHtml);
  overlay.querySelector('#welcome-cta-btn').textContent = wp.ctaText;
  if (wp.showProTip) {
    overlay.querySelector('.welcome-protip__title').textContent = wp.proTipTitle;
    overlay.querySelector('.welcome-protip__body').textContent = wp.proTipText;
  }
  if (wp.showNeverAgain) {
    overlay.querySelector('#welcome-never-label').textContent = wp.neverAgainLabel;
  }

  const dismiss = () => {
    const checked = Boolean(overlay.querySelector('#welcome-never-checkbox')?.checked);
    if (checked) {
      try {
        localStorage.setItem(DISMISS_KEY, String(wp.version));
      } catch {}
    }
    document.removeEventListener('keydown', onKey);
    overlay.remove();
  };

  const onKey = (e) => {
    if (document.getElementById('cinehub-adblock-wall')) return;
    if (e.key === 'Escape' || e.key === 'Enter') {
      e.preventDefault();
      dismiss();
    }
  };

  overlay.querySelector('#welcome-close-x')?.addEventListener('click', dismiss);
  overlay.querySelector('#welcome-cta-btn')?.addEventListener('click', dismiss);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) dismiss();
  });

  document.body.appendChild(overlay);
  document.addEventListener('keydown', onKey);
  overlay.querySelector('#welcome-cta-btn')?.focus();
}

const HOME_CONFIG_SNAPSHOT_KEY = 'cinehub_homeconfig_snapshot_v1';

function getCachedHomeConfigSnapshot() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(HOME_CONFIG_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const data = parsed?.data || parsed;
    if (!data || typeof data !== 'object') return null;
    return normalizeHomePageConfig(data);
  } catch {
    return null;
  }
}

function saveHomeConfigSnapshot(rawConfig) {
  if (typeof localStorage === 'undefined' || !rawConfig || typeof rawConfig !== 'object') return;
  try {
    localStorage.setItem(HOME_CONFIG_SNAPSHOT_KEY, JSON.stringify({ updatedAt: Date.now(), data: rawConfig }));
  } catch {
    // Ignore storage quota/private browsing failures cleanly
  }
}

function buildCatalogSignature(movies = []) {
  if (!Array.isArray(movies)) return '';
  return movies
    .map((m) => [
      m.id || m._id || '',
      m.updatedAt || '',
      m.title || '',
      m.posterNormal || '',
      m.backdropUrl || '',
      m.backdropPosition || '',
      m.backdropFlip ? '1' : '0',
      m.quality || '',
      m.contentType || '',
      m.isFeatured ? '1' : '0',
      m.section || '',
      m.trendingScore ?? '',
      (m.genres || []).join(','),
      Array.isArray(m.episodes) ? m.episodes.length : 0,
    ].join('~'))
    .join('|');
}

function buildHomeConfigSignature(config) {
  try {
    return JSON.stringify(config || {});
  } catch {
    return '';
  }
}

function warmInitialVisibleImages(movies = [], config = activeHomePageConfig) {
  if (!Array.isArray(movies) || !movies.length) return;
  const low = isLowDataMode();
  const heroResolved = resolveHeroSpotlightMovies(movies, config);
  const firstHero = heroResolved?.items?.[0];
  if (firstHero?.backdropUrl) {
    const heroSrc = low ? (firstHero.backdropLow || getLowResBackdrop(firstHero.backdropUrl)) : firstHero.backdropUrl;
    loadAndDecodeImage(heroSrc);
  }
  const cwIds = Object.values(getWatchProgress() || {})
    .filter((p) => Number.isFinite(p?.currentTime) && Number.isFinite(p?.duration) && p.duration > 0 && p.currentTime > 10 && (p.currentTime / p.duration) < 0.95)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 4)
    .map((p) => movies.find((m) => (m.id && m.id === p.movieId) || (m._id && m._id === p.movieId)))
    .filter(Boolean);
  const priorityMovies = [...cwIds, ...movies.slice(0, 4)];
  const seen = new Set();
  priorityMovies.forEach((m) => {
    const src = getCanonicalMoviePoster(m, low);
    if (src && !seen.has(src)) {
      seen.add(src);
      loadAndDecodeImage(src);
    }
  });
}

async function initApp() {
  initDataMode();
  enhanceAllGlassSelects(document);
  initPWA();
  initDownloadModal();
  initFloatingPlayer();
  initNavigationEvents();

  // Expose global helpers for cross-module zero-reload SPA navigation
  window.cinehubNavigateToMovie = navigateToMovie;
  window.cinehubNavigateToPerson = navigateToPerson;
  window.cinehubNavigateToPeopleDirectory = navigateToPeopleDirectory;

  // Initialize Smart Search early so catalogloaded and input events are caught immediately
  initSearch();

  const runSafeStep = (label, fn) => {
    try {
      fn();
    } catch (err) {
      console.error(`[Cinehub] Home render step "${label}" failed:`, err);
    }
  };

  let lastRenderedCatalogSig = '';
  let lastRenderedConfigSig = '';

  const renderHomeFromState = (moviesList, configObj, { allowEmptyHero = false } = {}) => {
    moviesList.forEach(cacheMovie);
    warmInitialVisibleImages(moviesList, configObj);
    runSafeStep('populateHomeFilterSelects', () => populateHomeFilterSelects(moviesList, publicPeopleList));
    runSafeStep('populateImdbExplorerSelects', () => populateImdbExplorerSelects(moviesList));
    runSafeStep('applyNavbarConfig', () => applyNavbarConfig(configObj));
    runSafeStep('renderNavLanguageCards', () => renderNavLanguageCards(moviesList, configObj, publicPeopleList));
    runSafeStep('renderConfiguredFooter', () => renderConfiguredFooter(configObj));
    runSafeStep('renderHeroSpotlight', () => renderHeroSpotlight({
      movies: moviesList,
      config: configObj,
      forceAllowEmpty: allowEmptyHero,
    }));
    runSafeStep('applyHeroElementsConfig', () => applyHeroElementsConfig(configObj));
    runSafeStep('renderHomeGenrePills', () => renderHomeGenrePills(configObj, moviesList));
    runSafeStep('renderConfiguredHomeRows', () => renderConfiguredHomeRows(moviesList));
    runSafeStep('renderWatchlistNavbar', () => renderWatchlistNavbar());
    runSafeStep('enhanceAllGlassSelects', () => enhanceAllGlassSelects(document));
    applyDataModeToImages(document);
  };

  const applyInitialRoute = (moviesList, { skipUnknownMovie = false } = {}) => {
    const params = new URLSearchParams(window.location.search);
    const targetId = params.get('id') || params.get('slug');
    const targetPerson = params.get('person');
    const targetView = params.get('view');
    const targetType = params.get('type');

    if (targetView === 'people') {
      navigateToPeopleDirectory(false);
    } else if (targetPerson) {
      navigateToPerson(targetPerson, false);
    } else if (targetId) {
      if (skipUnknownMovie) {
        const lowerTarget = String(targetId).toLowerCase();
        const existsInSnap = moviesList.some((m) =>
          String(m.id || '').toLowerCase() === lowerTarget ||
          String(m._id || '').toLowerCase() === lowerTarget ||
          String(m.slug || '').toLowerCase() === lowerTarget
        );
        if (!existsInSnap) return false;
      }
      navigateToMovie(targetId, false);
    } else if (window.location.pathname.endsWith('movie.html') && moviesList.length) {
      navigateToMovie(moviesList[0].id, false);
    } else {
      navigateToHome(false);
      if (targetType === 'movie' || targetType === 'series') {
        applyContentTypeFilter(targetType);
      }
    }
    return true;
  };

  // Phase A: Instant (0ms) Stale-While-Revalidate Snapshot Hydration
  const catalogSnap = getCachedCatalogSnapshot();
  const configSnap = getCachedHomeConfigSnapshot();
  let hydratedFromSnapshot = false;
  let routeAppliedFromSnapshot = false;

  if (configSnap) {
    activeHomePageConfig = configSnap;
  }

  if (catalogSnap && (catalogSnap.movies.length > 0 || (catalogSnap.ok && configSnap))) {
    const snapMovies = catalogSnap.movies;
    hydratedFromSnapshot = true;
    heroHydrationState.moviesResolved = true;
    heroHydrationState.moviesOk = Boolean(catalogSnap.ok);
    heroHydrationState.configResolved = Boolean(configSnap);
    lastRenderedCatalogSig = buildCatalogSignature(snapMovies);
    lastRenderedConfigSig = buildHomeConfigSignature(activeHomePageConfig);
    renderHomeFromState(snapMovies, activeHomePageConfig, {
      allowEmptyHero: Boolean(catalogSnap.ok && snapMovies.length === 0),
    });
    routeAppliedFromSnapshot = applyInitialRoute(snapMovies, { skipUnknownMovie: true });
    runSafeStep('restorePersistentPlayerStateSnap', () => restorePersistentPlayerState(snapMovies));
  }

  // Re-hydrate Hero cleanly whenever live catalog finishes loading (skip redundant rebuild if snapshot matched)
  window.addEventListener('cinehub:catalogloaded', (e) => {
    const loadedMovies = Array.isArray(e?.detail?.movies) ? e.detail.movies : getActiveCatalog();
    const fetchState = getCatalogFetchState();
    heroHydrationState.moviesResolved = true;
    heroHydrationState.moviesOk = Boolean(e?.detail?.ok ?? fetchState.ok);
    loadedMovies.forEach(cacheMovie);
    const nextSig = buildCatalogSignature(loadedMovies);
    if (hydratedFromSnapshot && nextSig === lastRenderedCatalogSig && heroHydrationState.renderedNonEmptyHero) {
      return;
    }
    if (loadedMovies.length || (heroHydrationState.moviesOk && heroHydrationState.configResolved)) {
      renderHeroSpotlight({
        movies: loadedMovies,
        config: activeHomePageConfig,
        forceAllowEmpty: heroHydrationState.moviesOk && loadedMovies.length === 0,
      });
    }
  });

  // Phase B: Load live catalog, Home Page config, Custom Taxonomy, & People Pool in parallel
  const fetchHomeConfig = async () => {
    try {
      const resp = await fetch(`${API_BASE}/api/v1/homepage-config?t=${Date.now()}`, { cache: 'no-store' });
      if (resp.ok) {
        const json = await resp.json();
        if (json?.data) {
          saveHomeConfigSnapshot(json.data);
          return normalizeHomePageConfig(json.data);
        }
      }
    } catch {}
    return configSnap || cloneDefaultHomePageConfig();
  };

  const fetchCustomTax = async () => {
    try {
      const resp = await fetch(`${API_BASE}/api/v1/taxonomy`);
      if (resp.ok) {
        const json = await resp.json();
        if (json?.data) return json.data;
      }
    } catch {}
    return null;
  };

  const fetchPeoplePool = async () => {
    try {
      const resp = await fetch(`${API_BASE}/api/v1/people?limit=1000`);
      if (resp.ok) {
        const json = await resp.json();
        if (Array.isArray(json?.data)) return json.data;
      }
    } catch {}
    return [];
  };

  let movies = [];
  const [catalogResult, homeConfigResult, customTaxResult, peoplePoolResult] = await Promise.allSettled([
    fetchMoviesCatalog(),
    fetchHomeConfig(),
    fetchCustomTax(),
    fetchPeoplePool(),
  ]);

  let taxMerged = false;
  if (customTaxResult.status === 'fulfilled' && customTaxResult.value) {
    mergeCustomTaxonomy(customTaxResult.value);
    taxMerged = true;
  }

  const catalogFetchState = getCatalogFetchState();
  heroHydrationState.moviesResolved = true;
  heroHydrationState.moviesOk = Boolean(catalogFetchState.ok);

  if (catalogResult.status === 'fulfilled' && Array.isArray(catalogResult.value)) {
    movies = catalogResult.value;
  } else if (hydratedFromSnapshot && catalogSnap) {
    movies = catalogSnap.movies;
  } else {
    movies = MOVIES_CATALOG.map(normalizeMovie).filter(Boolean);
  }

  if (peoplePoolResult.status === 'fulfilled' && Array.isArray(peoplePoolResult.value)) {
    publicPeopleList = peoplePoolResult.value;
  }

  if (homeConfigResult.status === 'fulfilled' && homeConfigResult.value) {
    activeHomePageConfig = homeConfigResult.value;
  }
  heroHydrationState.configResolved = true;

  // Launch isolated Client Guard probe immediately when enabled in DB config (non-blocking)
  if (activeHomePageConfig?.adBlockWallEnabled === true) {
    (async () => {
      try {
        const mod = await import('./client-guard.js?v=1.41.0');
        const blocked = await (mod.initClientGuard || mod.initAdblockDetection)?.({ wallEnabled: true });
        if (!blocked) renderPublicWelcomePopup(activeHomePageConfig);
      } catch (err) {
        console.warn('[Cinehub Guard] Guard skipped:', err?.message || err);
        renderPublicWelcomePopup(activeHomePageConfig);
      }
    })();
  } else {
    renderPublicWelcomePopup(activeHomePageConfig);
  }

  const nextCatalogSig = buildCatalogSignature(movies);
  const nextConfigSig = buildHomeConfigSignature(activeHomePageConfig);
  const snapshotDiffDetected =
    !hydratedFromSnapshot ||
    nextCatalogSig !== lastRenderedCatalogSig ||
    nextConfigSig !== lastRenderedConfigSig;

  if (snapshotDiffDetected) {
    lastRenderedCatalogSig = nextCatalogSig;
    lastRenderedConfigSig = nextConfigSig;
    renderHomeFromState(movies, activeHomePageConfig, {
      allowEmptyHero: heroHydrationState.moviesOk && movies.length === 0,
    });
  } else {
    if (taxMerged) {
      runSafeStep('populateHomeFilterSelectsTax', () => populateHomeFilterSelects(movies, publicPeopleList));
    }
    if (publicPeopleList.length) {
      runSafeStep('refreshPeopleSoft', () => {
        populateHomeFilterSelects(movies, publicPeopleList);
        renderNavLanguageCards(movies, activeHomePageConfig, publicPeopleList);
        initPeopleDiscoveryRail();
      });
    }
  }

  // Self-heal if initial catalog fetch failed during server cold start
  if (!heroHydrationState.moviesOk && !movies.length) {
    setTimeout(async () => {
      const retryMovies = await fetchMoviesCatalog();
      if (Array.isArray(retryMovies) && retryMovies.length) {
        lastRenderedCatalogSig = buildCatalogSignature(retryMovies);
        renderHomeFromState(retryMovies, activeHomePageConfig, { allowEmptyHero: false });
      }
    }, 1500);
  }

  // Listen for Low Data Mode toggle events to adjust attached backdrops across Home & Movie views
  window.addEventListener('cinehub:datamodechange', (e) => {
    const isLow = Boolean(e.detail?.lowData);
    document.querySelectorAll('#hero-track .hero__backdrop').forEach((img) => {
      if (!img.getAttribute('src')) return;
      const target = isLow ? img.getAttribute('data-src-low') : img.getAttribute('data-src-normal');
      if (target) {
        img.src = target;
        syncImageDecodedState(img);
      }
    });
    const movieBackdrop = $('movie-hero-backdrop');
    if (movieBackdrop) {
      const target = isLow ? movieBackdrop.getAttribute('data-src-low') : movieBackdrop.getAttribute('data-src-normal');
      if (target) {
        movieBackdrop.src = target;
        syncImageDecodedState(movieBackdrop);
      }
    }
  });

  if (!routeAppliedFromSnapshot) {
    applyInitialRoute(movies, { skipUnknownMovie: false });
    runSafeStep('restorePersistentPlayerState', () => restorePersistentPlayerState(movies));
  } else if (snapshotDiffDetected && currentViewedMovie) {
    const refreshedView = findWatchlistMovie(movies, currentViewedMovie.id || currentViewedMovie._id);
    if (refreshedView && refreshedView.updatedAt !== currentViewedMovie.updatedAt) {
      renderMovieDetailsView(refreshedView);
    }
  }

  // Post-boot Hero Spotlight health check (150ms): heal empty/dimmed Hero if catalog is populated
  setTimeout(() => {
    if (getActiveCatalog().length && (isHomeViewActive() || !heroHydrationState.renderedNonEmptyHero)) {
      ensureHomeHeroVisibleAndHydrated();
    }
  }, 150);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

// ─── IMDb Rating Explorer Modal (Clickable ★ IMDB X.X Badge) ────────────────
const imdbExplorerState = {
  targetRating: 8.0,
  mode: 'min', // 'min' (>=) | 'exact' (=)
};

const imdbExplorerFilters = {
  genre: 'all',
  formatMedium: '',
  filmIndustry: '',
  audienceRating: '',
  productionScale: '',
  subGenre: '',
  resolution: '',
  videoSource: '',
};

function populateImdbExplorerSelects(movies = getActiveCatalog()) {
  const pools = collectCatalogFilterPools(Array.isArray(movies) ? movies : []);

  populateSelectWithOptions($('imdb-filter-genre'), pools.genres, 'All Genres', undefined, { defaultValue: 'all' });
  populateSelectWithOptions($('imdb-filter-format'), pools.formatMediums, 'All Formats');
  populateSelectWithOptions($('imdb-filter-industry'), pools.filmIndustries, 'All Industries');
  populateSelectWithOptions($('imdb-filter-rating'), pools.audienceRatings, 'All Ratings', undefined, { labelFormatter: formatAgeRatingLabel });
  populateSelectWithOptions($('imdb-filter-scale'), pools.productionScales, 'All Scales');
  populateSelectWithOptions($('imdb-filter-subgenre'), pools.subGenres, 'All Micro-Tags');
  populateSelectWithOptions($('imdb-filter-resolution'), pools.resolutions, 'All Resolutions');
  populateSelectWithOptions($('imdb-filter-source'), pools.videoSources, 'All Sources');
}

function updateImdbExplorerControlsUI() {
  const scorePill = $('imdb-explorer-score-pill');
  const slider = $('imdb-rating-slider');
  const minBtn = $('imdb-mode-min');
  const exactBtn = $('imdb-mode-exact');
  const badge = $('imdb-filters-badge');
  const filterBtn = $('imdb-filters-btn');

  const r = Number(imdbExplorerState.targetRating || 0);
  const formatted = r > 0 ? r.toFixed(1) : 'All';

  if (scorePill) {
    if (r <= 0) scorePill.textContent = 'IMDB ALL';
    else scorePill.textContent = imdbExplorerState.mode === 'exact' ? `IMDB = ${formatted}` : `IMDB ${formatted}+`;
  }
  if (slider) {
    slider.value = String(r > 0 ? r : 1.0);
  }
  minBtn?.classList.toggle('active', imdbExplorerState.mode === 'min');
  exactBtn?.classList.toggle('active', imdbExplorerState.mode === 'exact');

  document.querySelectorAll('#imdb-rating-presets .imdb-preset-pill').forEach((pill) => {
    const pRate = Number(pill.dataset.rating || 0);
    const matches = imdbExplorerState.mode === 'min' && Math.abs(pRate - r) < 0.05;
    pill.classList.toggle('active', matches);
  });

  let activeCount = 0;
  if (imdbExplorerFilters.genre && imdbExplorerFilters.genre !== 'all') activeCount++;
  if (imdbExplorerFilters.formatMedium) activeCount++;
  if (imdbExplorerFilters.filmIndustry) activeCount++;
  if (imdbExplorerFilters.audienceRating) activeCount++;
  if (imdbExplorerFilters.productionScale) activeCount++;
  if (imdbExplorerFilters.subGenre) activeCount++;
  if (imdbExplorerFilters.resolution) activeCount++;
  if (imdbExplorerFilters.videoSource) activeCount++;

  if (badge) {
    badge.textContent = String(activeCount);
    badge.hidden = activeCount === 0;
  }
  filterBtn?.classList.toggle('has-filters', activeCount > 0);
}

function renderImdbExplorerResults() {
  const container = $('imdb-explorer-results');
  const countEl = $('imdb-explorer-count');
  const modal = $('imdb-explorer-modal');
  if (!container) return;

  updateImdbExplorerControlsUI();

  const target = Number(imdbExplorerState.targetRating || 0);
  const mode = imdbExplorerState.mode;
  const catalog = getActiveCatalog();

  const matched = catalog
    .filter((m) => {
      if (!matchesTaxonomyFilters(m, imdbExplorerFilters)) return false;
      const num = parseFloat(m.rating);
      if (target <= 0) return true;
      if (Number.isNaN(num)) return false;
      if (mode === 'exact') {
        return Math.abs(num - target) < 0.051;
      }
      return num + 1e-6 >= target;
    })
    .sort((a, b) => {
      const rDiff = (parseFloat(b.rating) || 0) - (parseFloat(a.rating) || 0);
      if (Math.abs(rDiff) > 0.01) return rDiff;
      return computeLocalHybridTrendingScore(b) - computeLocalHybridTrendingScore(a);
    });

  if (countEl) {
    countEl.textContent = `${matched.length} matching ${matched.length === 1 ? 'title' : 'titles'}`;
  }

  container.innerHTML = '';
  container.dataset.singleRow = matched.length <= 2 ? 'true' : 'false';
  if (!matched.length) {
    const empty = document.createElement('div');
    empty.className = 'imdb-explorer-empty';
    empty.textContent = 'No titles match this IMDb rating and filter combination. Try lowering the rating or clearing filters.';
    container.appendChild(empty);
    return;
  }

  const isLow = isLowDataMode();
  const fragment = document.createDocumentFragment();
  matched.forEach((m, idx) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'imdb-explorer-card';
    const { posterNormal, posterLow } = getCanonicalPosterPair(m);
    const poster = getCanonicalMoviePoster(m, isLow);
    const ratingVal = m.rating && String(m.rating).trim() ? String(m.rating).trim() : 'NR';
    const typeLabel = m.contentType === 'series' ? 'TV Series' : 'Movie';

    const media = document.createElement('div');
    media.className = 'imdb-explorer-card__media';
    const img = document.createElement('img');
    img.src = poster;
    img.setAttribute('data-src-normal', posterNormal);
    img.setAttribute('data-src-low', posterLow);
    img.alt = m.title || 'Poster';
    img.decoding = 'async';
    img.loading = idx < 8 ? 'eager' : 'lazy';
    syncImageDecodedState(img, LOW_DATA_POSTER_PLACEHOLDER);
    const rBadge = document.createElement('span');
    rBadge.className = 'imdb-explorer-card__rating';
    rBadge.textContent = `★ IMDB ${ratingVal}`;
    media.append(img, rBadge);

    const info = document.createElement('div');
    info.className = 'imdb-explorer-card__info';
    const titleEl = document.createElement('div');
    titleEl.className = 'imdb-explorer-card__title';
    titleEl.textContent = m.title || 'Untitled';
    const metaEl = document.createElement('div');
    metaEl.className = 'imdb-explorer-card__meta';
    metaEl.textContent = [m.year, typeLabel, (m.genres || []).slice(0, 2).join(', ')].filter(Boolean).join(' • ');
    info.append(titleEl, metaEl);

    card.append(media, info);
    applyWatchProgressToCardElement(card, m, { surface: 'card' });
    card.addEventListener('click', () => {
      if (modal?.open) modal.close();
      navigateToMovie(m.id || m._id);
    });
    fragment.appendChild(card);
  });

  container.appendChild(fragment);
}

export function openImdbExplorerModal(initialRating = 8.0) {
  const modal = $('imdb-explorer-modal');
  if (!modal) return;
  const parsed = parseFloat(initialRating);
  imdbExplorerState.targetRating = !Number.isNaN(parsed) && parsed > 0 ? Math.min(9.5, Math.max(1.0, parsed)) : 8.0;
  imdbExplorerState.mode = 'min';

  populateImdbExplorerSelects(getActiveCatalog());
  enhanceAllGlassSelects(modal);
  renderImdbExplorerResults();

  if (!modal.open && typeof modal.showModal === 'function') {
    modal.showModal();
  }
  const resultsEl = $('imdb-explorer-results');
  if (resultsEl) {
    resultsEl.scrollLeft = 0;
    enableModernRailScrolling(resultsEl);
  }
}

function initImdbExplorerModal() {
  const modal = $('imdb-explorer-modal');
  if (!modal || modal.dataset.explorerInit) return;
  modal.dataset.explorerInit = '1';

  const resultsEl = $('imdb-explorer-results');
  if (resultsEl) enableModernRailScrolling(resultsEl);

  $('imdb-explorer-close-btn')?.addEventListener('click', () => modal.close());

  let downOnBackdrop = false;
  modal.addEventListener('pointerdown', (e) => {
    downOnBackdrop = e.target === modal;
  });
  modal.addEventListener('click', (e) => {
    const shouldClose = downOnBackdrop && e.target === modal;
    downOnBackdrop = false;
    if (shouldClose) modal.close();
  });

  $('imdb-rating-slider')?.addEventListener('input', (e) => {
    imdbExplorerState.targetRating = parseFloat(e.target.value) || 1.0;
    renderImdbExplorerResults();
  });

  $('imdb-mode-min')?.addEventListener('click', () => {
    imdbExplorerState.mode = 'min';
    if (imdbExplorerState.targetRating <= 0) imdbExplorerState.targetRating = 7.0;
    renderImdbExplorerResults();
  });

  $('imdb-mode-exact')?.addEventListener('click', () => {
    imdbExplorerState.mode = 'exact';
    if (imdbExplorerState.targetRating <= 0) imdbExplorerState.targetRating = 8.0;
    renderImdbExplorerResults();
  });

  $('imdb-rating-presets')?.addEventListener('click', (e) => {
    const pill = e.target.closest('.imdb-preset-pill');
    if (!pill) return;
    imdbExplorerState.targetRating = parseFloat(pill.dataset.rating || '0');
    imdbExplorerState.mode = pill.dataset.mode || 'min';
    renderImdbExplorerResults();
  });

  const filtersBtn = $('imdb-filters-btn');
  const filtersPanel = $('imdb-filters-panel');
  filtersBtn?.addEventListener('click', () => {
    if (!filtersPanel) return;
    const willOpen = filtersPanel.hidden;
    filtersPanel.hidden = !willOpen;
    filtersBtn.setAttribute('aria-expanded', String(willOpen));
  });

  const filterBindings = [
    ['imdb-filter-genre', 'genre'],
    ['imdb-filter-format', 'formatMedium'],
    ['imdb-filter-industry', 'filmIndustry'],
    ['imdb-filter-rating', 'audienceRating'],
    ['imdb-filter-scale', 'productionScale'],
    ['imdb-filter-subgenre', 'subGenre'],
    ['imdb-filter-resolution', 'resolution'],
    ['imdb-filter-source', 'videoSource'],
  ];

  filterBindings.forEach(([id, key]) => {
    $(id)?.addEventListener('change', (e) => {
      imdbExplorerFilters[key] = e.target.value || (key === 'genre' ? 'all' : '');
      renderImdbExplorerResults();
    });
  });

  $('imdb-filters-clear-btn')?.addEventListener('click', () => {
    imdbExplorerFilters.genre = 'all';
    imdbExplorerFilters.formatMedium = '';
    imdbExplorerFilters.filmIndustry = '';
    imdbExplorerFilters.audienceRating = '';
    imdbExplorerFilters.productionScale = '';
    imdbExplorerFilters.subGenre = '';
    imdbExplorerFilters.resolution = '';
    imdbExplorerFilters.videoSource = '';
    if ($('imdb-filter-genre')) { $('imdb-filter-genre').value = 'all'; $('imdb-filter-genre')._glassSync?.(); }
    ['imdb-filter-format', 'imdb-filter-industry', 'imdb-filter-rating', 'imdb-filter-scale', 'imdb-filter-subgenre', 'imdb-filter-resolution', 'imdb-filter-source']
      .forEach((id) => {
        const el = $(id);
        if (el) { el.value = ''; el._glassSync?.(); }
      });
    renderImdbExplorerResults();
  });
}
