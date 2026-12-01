/**
 * Cinehub Smart Search Engine
 * Rules 1, 3, 5 & 6 Compliant
 * Typo-tolerant fuzzy searching via Fuse.js with 250ms debouncing,
 * keyboard accessibility, and Low Data Mode asset optimization.
 *
 * Phase 2: listens for cinehub:catalogloaded to sync Fuse with live API data.
 */

import {
  MOVIES_CATALOG,
  getActiveCatalog,
  getCanonicalMoviePoster,
  getCanonicalPosterPair,
  LOW_DATA_POSTER_PLACEHOLDER,
} from './catalog.js';
import { isLowDataMode } from './data-mode.js';
import { isInWatchlist, toggleWatchlist } from './player.js';
import { applyWatchProgressToCardElement } from './watch-state.js';
import { syncImageDecodedState } from './ui-utils.js';

/**
 * 250ms debounce utility to prevent CPU thrashing during typing
 */
function debounce(fn, delay = 250) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

let fuseInstance = null;
let currentResults = [];
let selectedIndex = -1;
// Live catalog reference — synced with getActiveCatalog() or catalogloaded event
let _liveCatalog = MOVIES_CATALOG;

function getCurrentCatalog() {
  const active = getActiveCatalog();
  if (Array.isArray(active) && active.length > 0) {
    _liveCatalog = active;
  }
  return _liveCatalog;
}

const FUSE_OPTIONS = {
  keys: [
    { name: 'title', weight: 0.4 },
    { name: 'originalTitle', weight: 0.25 },
    { name: 'genres', weight: 0.2 },
    { name: 'cast.name', weight: 0.2 },
    { name: 'cast', weight: 0.1 },
    { name: 'director', weight: 0.1 },
  ],
  threshold: 0.35,
  includeMatches: true,
};

function createFuse(movies) {
  if (typeof window.Fuse !== 'function') return null;
  return new window.Fuse(movies, FUSE_OPTIONS);
}

/**
 * Initializes or retrieves the Fuse.js instance with safe live catalog synchronization
 */
function getFuse() {
  const catalog = getCurrentCatalog();
  if (!fuseInstance) {
    fuseInstance = createFuse(catalog);
    return fuseInstance;
  }
  if (typeof fuseInstance.setCollection === 'function') {
    fuseInstance.setCollection(catalog);
  }
  return fuseInstance;
}

/**
 * Fallback filter if Fuse CDN has not loaded yet
 */
function fallbackSearch(query) {
  const q = query.toLowerCase().trim();
  const catalog = getCurrentCatalog();
  return catalog
    .filter((movie) => {
      const title = (movie.title || '').toLowerCase();
      const orig = (movie.originalTitle || '').toLowerCase();
      const dir = (movie.director || '').toLowerCase();
      const genres = Array.isArray(movie.genres) ? movie.genres : [];
      const cast = Array.isArray(movie.cast) ? movie.cast : [];
      return (
        title.includes(q) ||
        orig.includes(q) ||
        dir.includes(q) ||
        genres.some((g) => (typeof g === 'string' ? g : '').toLowerCase().includes(q)) ||
        cast.some((c) => {
          const name = typeof c === 'object' && c !== null ? c.name : c;
          return (typeof name === 'string' ? name : '').toLowerCase().includes(q);
        })
      );
    })
    .map((movie) => ({ item: movie }));
}

/**
 * Renders the search results into the dropdown, grouping by People and Movies
 */
function renderResults(movieResults, peopleResults, resultsContainer, countBadge, resultsList) {
  currentResults = [];
  selectedIndex = -1;

  // Format people results
  const people = (Array.isArray(peopleResults) ? peopleResults : [])
    .filter((p) => p && p.name && p.name !== '[object Object]');
  people.forEach((p) => {
    currentResults.push({ type: 'person', data: p });
  });

  // Format movie results
  const movies = (Array.isArray(movieResults) ? movieResults : [])
    .map((r) => (r.item ? r.item : r));
  movies.forEach((m) => {
    currentResults.push({ type: 'movie', data: m });
  });

  const totalCount = currentResults.length;
  if (!totalCount) {
    countBadge.textContent = '0 found';
    resultsList.innerHTML = `<li class="search-dropdown__empty" role="option">No matching movies or people found</li>`;
    resultsContainer.hidden = false;
    return;
  }

  countBadge.textContent = `${totalCount} found`;
  const isLow = isLowDataMode();

  let html = '';
  let globalIndex = 0;

  // 1. People Section
  if (people.length > 0) {
    html += `<li class="search-section-divider">People / Cast &amp; Crew</li>`;
    people.forEach((person) => {
      const idx = globalIndex++;
      const initial = (person.name || '?').charAt(0).toUpperCase();
      const roleText = Array.isArray(person.roles) ? person.roles.join(', ') : 'Cast';
      const titlesCount = Array.isArray(person.movies) ? person.movies.length : 1;
      const thumbHtml = !isLow && person.profileUrl
        ? `<img src="${person.profileUrl}" alt="${person.name}" class="search-person-thumb" loading="lazy">`
        : `<div class="search-person-thumb-fallback" aria-hidden="true">${initial}</div>`;

      html += `
        <li
          class="search-person-item"
          role="option"
          id="search-item-${idx}"
          data-index="${idx}"
          data-type="person"
          aria-selected="false"
        >
          ${thumbHtml}
          <div class="search-person-info">
            <div class="search-person-name">${person.name}</div>
            <div class="search-person-role">${roleText.toUpperCase()} • ${titlesCount} ${titlesCount === 1 ? 'title' : 'titles'} in Cinehub</div>
          </div>
        </li>
      `;
    });
  }

  // 2. Movies Section
  if (movies.length > 0) {
    if (people.length > 0) {
      html += `<li class="search-section-divider">Movies &amp; Series</li>`;
    }
    movies.forEach((movie) => {
      const idx = globalIndex++;
      const { posterNormal, posterLow } = getCanonicalPosterPair(movie);
      const posterSrc = getCanonicalMoviePoster(movie, isLow);
      const metaParts = [];
      if (movie.year && String(movie.year).trim() && String(movie.year).trim() !== '0') {
        metaParts.push(String(movie.year).trim());
      }
      const r = movie.rating && String(movie.rating).trim();
      if (r && !['NR', 'N/A', '0'].includes(r.toUpperCase())) {
        metaParts.push(`★ ${r}`);
      }
      const primaryGenre = Array.isArray(movie.genres) && movie.genres[0] && movie.genres[0].trim();
      if (primaryGenre) {
        metaParts.push(primaryGenre);
      }
      const metaHtml = metaParts.length ? `<div class="search-item__meta">${metaParts.join(' • ')}</div>` : '';

      const movieId = String(movie.id || movie._id || '');
      const inList = Boolean(movieId) && isInWatchlist(movieId);
      const safeTitle = String(movie.title || 'title').replace(/"/g, '&quot;');
      const movieInitial = (String(movie.title || '?').trim().charAt(0) || '?').toUpperCase();
      const posterThumbHtml = isLow
        ? `<div class="search-item__thumb search-item__thumb-fallback" aria-hidden="true">${movieInitial}</div>`
        : `<img 
            src="${posterSrc}" 
            data-src-normal="${posterNormal}" 
            data-src-low="${posterLow}" 
            alt="${movie.title}" 
            class="search-item__thumb" 
            decoding="async"
            width="36"
            height="52"
          >`;
      html += `
        <li 
          class="search-item" 
          role="option" 
          id="search-item-${idx}"
          data-index="${idx}"
          data-type="movie"
          data-movie-id="${movieId}"
          aria-selected="false"
        >
          ${posterThumbHtml}
          <div class="search-item__info">
            <div class="search-item__title">${movie.title}</div>
            ${metaHtml}
          </div>
          <button
            type="button"
            class="search-item__watchlist-btn${inList ? ' is-in-watchlist' : ''}"
            data-watchlist-id="${movieId}"
            data-movie-title="${safeTitle}"
            aria-pressed="${inList ? 'true' : 'false'}"
            aria-label="${inList ? `Remove ${safeTitle} from watchlist` : `Add ${safeTitle} to watchlist`}"
            title="${inList ? 'In Watchlist' : 'Add to Watchlist'}"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
            </svg>
          </button>
        </li>
      `;
    });
  }

  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  resultsList.replaceChildren(tpl.content);
  resultsList.querySelectorAll('img.search-item__thumb').forEach((img) => {
    syncImageDecodedState(img, LOW_DATA_POSTER_PLACEHOLDER);
  });
  resultsList.querySelectorAll('li.search-item[data-movie-id]').forEach((li) => {
    const mid = li.dataset.movieId;
    const movie = movies.find((m) => String(m.id || m._id || '') === mid);
    if (movie) applyWatchProgressToCardElement(li, movie, { surface: 'search' });
  });
  resultsContainer.hidden = false;
}

/**
 * Highlights a specific result item in keyboard navigation
 */
function updateHighlightedItem(resultsList) {
  const items = resultsList.querySelectorAll('.search-item, .search-person-item');
  items.forEach((item) => {
    const idx = parseInt(item.getAttribute('data-index'), 10);
    const isCur = idx === selectedIndex;
    item.classList.toggle('is-selected', isCur);
    item.setAttribute('aria-selected', isCur ? 'true' : 'false');
    if (isCur) {
      item.scrollIntoView({ block: 'nearest' });
    }
  });
}

/**
 * Selects and triggers streaming for a chosen movie
 */
function selectMovie(movie, inputEl, dropdownEl) {
  if (!movie) return;

  dropdownEl.hidden = true;
  inputEl.setAttribute('aria-expanded', 'false');

  if (typeof window.cinehubNavigateToMovie === 'function') {
    window.cinehubNavigateToMovie(movie.id || movie._id || movie.slug);
  } else if (document.getElementById('view-movie')) {
    window.dispatchEvent(new CustomEvent('cinehub:playmovie', { detail: { movie } }));
  } else {
    window.location.href = `movie.html?id=${encodeURIComponent(movie.id || movie.slug)}`;
  }
}

/**
 * Selects and navigates to a chosen person profile
 */
function selectPerson(person, inputEl, dropdownEl) {
  if (!person) return;

  dropdownEl.hidden = true;
  inputEl.setAttribute('aria-expanded', 'false');

  const slug = person.slug || person.name;
  if (typeof window.cinehubNavigateToPerson === 'function') {
    window.cinehubNavigateToPerson(slug);
  } else if (document.getElementById('view-person')) {
    window.dispatchEvent(new CustomEvent('cinehub:navigatetoperson', { detail: { person: slug } }));
  } else {
    window.location.href = `index.html?person=${encodeURIComponent(slug)}`;
  }
}

/**
 * Closes the search dropdown
 */
function closeSearch(inputEl, dropdownEl, clearBtn) {
  dropdownEl.hidden = true;
  inputEl.setAttribute('aria-expanded', 'false');
  selectedIndex = -1;
  if (!inputEl.value) {
    clearBtn.hidden = true;
  }
}

/**
 * Initializes the debounced smart search module
 */
export function initSearch() {
  const inputEl = document.getElementById('search-input');
  const clearBtn = document.getElementById('search-clear-btn');
  const dropdownEl = document.getElementById('search-results');
  const countBadge = document.getElementById('search-count');
  const resultsList = document.getElementById('search-results-list');
  const searchWrapper = document.getElementById('search-wrapper');

  if (!inputEl || !dropdownEl || !resultsList) return;

  const performSearch = debounce(async (query) => {
    const trimmed = query.trim();

    if (!trimmed) {
      closeSearch(inputEl, dropdownEl, clearBtn);
      return;
    }

    const fuse = getFuse();
    const movieHits = fuse ? fuse.search(trimmed) : fallbackSearch(trimmed);

    // Concurrently search people database
    let peopleHits = [];
    try {
      const res = await fetch(`/api/v1/people?q=${encodeURIComponent(trimmed)}&limit=3`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.data)) {
          peopleHits = json.data;
        }
      }
    } catch {
      // Offline fallback: find people in local catalog
      const qLower = trimmed.toLowerCase();
      const personMap = new Map();
      getCurrentCatalog().forEach((m) => {
        (Array.isArray(m.cast) ? m.cast : []).forEach((c) => {
          const name = typeof c === 'object' && c !== null ? c.name : c;
          if (name && String(name).toLowerCase().includes(qLower) && !personMap.has(name.toLowerCase())) {
            personMap.set(name.toLowerCase(), {
              name,
              slug: String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
              roles: ['actor'],
              profileUrl: typeof c === 'object' && c !== null ? c.profileUrl : '',
              movies: [m],
            });
          }
        });
        if (m.director && m.director.toLowerCase().includes(qLower) && !personMap.has(m.director.toLowerCase())) {
          personMap.set(m.director.toLowerCase(), {
            name: m.director,
            slug: m.director.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            roles: ['director'],
            profileUrl: '',
            movies: [m],
          });
        }
      });
      peopleHits = Array.from(personMap.values()).slice(0, 3);
    }

    renderResults(movieHits, peopleHits, dropdownEl, countBadge, resultsList);
    inputEl.setAttribute('aria-expanded', 'true');
  }, 250);

  // Input listener with 250ms debounce
  inputEl.addEventListener('input', (e) => {
    const val = e.target.value;
    clearBtn.hidden = !val;
    performSearch(val);
  });

  // Clear button click
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      inputEl.value = '';
      inputEl.focus();
      closeSearch(inputEl, dropdownEl, clearBtn);
    });
  }

  // Keyboard navigation
  inputEl.addEventListener('keydown', (e) => {
    if (dropdownEl.hidden) {
      if (e.key === 'ArrowDown' && inputEl.value.trim()) {
        performSearch(inputEl.value);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (currentResults.length > 0) {
        selectedIndex = (selectedIndex + 1) % currentResults.length;
        updateHighlightedItem(resultsList);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (currentResults.length > 0) {
        selectedIndex =
          (selectedIndex - 1 + currentResults.length) % currentResults.length;
        updateHighlightedItem(resultsList);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && currentResults[selectedIndex]) {
        const item = currentResults[selectedIndex];
        if (item.type === 'person') {
          selectPerson(item.data, inputEl, dropdownEl);
        } else {
          selectMovie(item.data, inputEl, dropdownEl);
        }
      } else if (currentResults.length > 0) {
        const item = currentResults[0];
        if (item.type === 'person') {
          selectPerson(item.data, inputEl, dropdownEl);
        } else {
          selectMovie(item.data, inputEl, dropdownEl);
        }
      }
    } else if (e.key === 'Escape') {
      closeSearch(inputEl, dropdownEl, clearBtn);
    }
  });

  // Result item click delegation
  resultsList.addEventListener('click', (e) => {
    const wlBtn = e.target.closest('.search-item__watchlist-btn');
    if (wlBtn) {
      e.preventDefault();
      e.stopPropagation();
      if (wlBtn.dataset.watchlistId) toggleWatchlist(wlBtn.dataset.watchlistId);
      return;
    }

    const personItem = e.target.closest('.search-person-item');
    if (personItem) {
      const idx = parseInt(personItem.getAttribute('data-index'), 10);
      if (!isNaN(idx) && currentResults[idx]?.type === 'person') {
        selectPerson(currentResults[idx].data, inputEl, dropdownEl);
        return;
      }
    }

    const movieItem = e.target.closest('.search-item');
    if (movieItem) {
      const idx = parseInt(movieItem.getAttribute('data-index'), 10);
      if (!isNaN(idx) && currentResults[idx]?.type === 'movie') {
        selectMovie(currentResults[idx].data, inputEl, dropdownEl);
      }
    }
  });

  // Mobile VisualViewport keyboard-aware slim typing mode (<= 768px)
  if (searchWrapper && inputEl) {
    let isInputFocused = false;
    let blurTimer = null;
    let pressingDropdown = false;

    const syncMobileSearchViewport = () => {
      const isMobile = window.matchMedia('(max-width: 768px)').matches;
      if (!isMobile) {
        searchWrapper.classList.remove('is-mobile-typing');
        searchWrapper.style.removeProperty('--vv-bottom');
        searchWrapper.style.removeProperty('--vv-dropdown-max-h');
        document.body.classList.remove('mobile-search-typing');
        return;
      }

      const vv = window.visualViewport;
      const layoutH = window.innerHeight || document.documentElement.clientHeight || 600;
      const vvHeight = vv ? vv.height : layoutH;
      const vvOffsetTop = vv ? vv.offsetTop : 0;
      const kbOffset = Math.max(0, Math.round(layoutH - (vvHeight + vvOffsetTop)));
      const typingActive = isInputFocused || (kbOffset > 90 && document.activeElement === inputEl);

      searchWrapper.classList.toggle('is-mobile-typing', typingActive);
      document.body.classList.toggle('mobile-search-typing', typingActive);
      searchWrapper.style.setProperty('--vv-bottom', `${kbOffset}px`);

      const maxDropH = Math.max(140, Math.min(380, Math.floor(vvHeight - 74)));
      searchWrapper.style.setProperty('--vv-dropdown-max-h', `${maxDropH}px`);
    };

    if (dropdownEl) {
      dropdownEl.addEventListener('pointerdown', () => {
        pressingDropdown = true;
        setTimeout(() => { pressingDropdown = false; }, 220);
      });
    }

    inputEl.addEventListener('focus', () => {
      clearTimeout(blurTimer);
      isInputFocused = true;
      syncMobileSearchViewport();
    });

    inputEl.addEventListener('blur', () => {
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        if (!pressingDropdown && document.activeElement !== inputEl) {
          isInputFocused = false;
          syncMobileSearchViewport();
        }
      }, 150);
    });

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncMobileSearchViewport);
      window.visualViewport.addEventListener('scroll', syncMobileSearchViewport);
    }
    window.addEventListener('resize', syncMobileSearchViewport, { passive: true });
    syncMobileSearchViewport();
  }

  // Close dropdown when clicking outside
  document.addEventListener('click', (e) => {
    if (searchWrapper && !searchWrapper.contains(e.target)) {
      dropdownEl.hidden = true;
      inputEl.setAttribute('aria-expanded', 'false');
    }
  });

  // ── Phase 2: sync Fuse with live API catalog when it arrives ──────────────
  window.addEventListener('cinehub:catalogloaded', (e) => {
    const movies = e.detail?.movies;
    if (!movies || !movies.length) return;

    _liveCatalog = movies;

    if (fuseInstance && typeof fuseInstance.setCollection === 'function') {
      fuseInstance.setCollection(movies);
    } else {
      fuseInstance = createFuse(movies);
    }
  });
}

