# CineHub Phase 11 — Refactor Blueprint & Codebase Audit (`REFACTOR_MAP.md`)

> **Generated**: 2026-12-01 (Phase 11 — Step 11.1 Read-Only Audit)  
> **Scope**: Strict read-only baseline across root HTML shells, `sw.js`, `manifest.json`, `css/*`, `js/*`, and `server/*` (excluding `server/node_modules`, runtime `server/backups`, and `server/Documents`).  
> **Zero Code Modified**: No application source file was altered during this audit.

---

## 1. Current File Weight & Line-Count Baseline

### 1.1 Summary Totals

| Category | File Count | Total Lines | Total Raw Bytes | Notes |
|---|---:|---:|---:|---|
| Root HTML Shells (`index.html`, `movie.html`, `admin.html`) | 3 | 3,926 | 225,140 | `index.html` and `movie.html` are 100% byte-identical (`67,479 B`) |
| PWA Root (`sw.js`, `manifest.json`) | 2 | 159 | 4,529 | SW currently caches `/js/movie-page.js` & `/movie.html` |
| Stylesheets (`css/*`) | 7 | 12,046 | 274,049 | `css/admin.css` + `css/layout.css` = 71.3% of CSS bytes |
| Client JS Modules (`js/*`) | 13 | 22,774 | 826,603 | Includes 84,951 B unimported `js/movie-page.js` |
| **Total Frontend CSS + JS** | **20** | **34,820** | **1,100,652** | ~1.05 MiB raw uncompressed CSS + JS |
| Backend & Data (`server/*` excl. runtime/vendor dirs) | 33 | 14,620 | 487,857 | Includes `server/package-lock.json` (`99,072 B`) & `data/*.json` |

### 1.2 Per-File Breakdown

#### HTML & PWA Root
| File | Lines | Bytes |
|---|---:|---:|
| `index.html` | 1,152 | 67,479 |
| `movie.html` | 1,152 | 67,479 |
| `admin.html` | 1,622 | 90,182 |
| `sw.js` | 126 | 3,774 |
| `manifest.json` | 33 | 755 |

#### CSS (`css/`)
| File | Lines | Bytes | Loaded By |
|---|---:|---:|---|
| `css/admin.css` | 4,662 | 99,972 | `admin.html` |
| `css/layout.css` | 3,930 | 90,477 | `index.html`, `movie.html`, `admin.html` |
| `css/movie-page.css` | 1,510 | 33,104 | `index.html`, `movie.html`, `admin.html` |
| `css/player.css` | 985 | 25,372 | `index.html`, `movie.html`, `admin.html` |
| `css/glassmorphism.css` | 722 | 18,452 | `index.html`, `movie.html`, `admin.html` |
| `css/variables.css` | 102 | 3,778 | `index.html`, `movie.html`, `admin.html` |
| `css/style.css` | 135 | 2,894 | `index.html`, `movie.html`, `admin.html` |

#### Client JavaScript (`js/`)
| File | Lines | Bytes | Role / Runtime Status |
|---|---:|---:|---|
| `js/admin.js` | 7,440 | 273,417 | Admin CMS controller |
| `js/app.js` | 5,499 | 204,748 | Unified public SPA entrypoint (`index.html` + `movie.html`) |
| `js/movie-page.js` | 2,291 | 84,951 | **ORPHAN** — not `<script>`-linked or imported by any HTML/JS file (only listed in `sw.js:27`) |
| `js/player.js` | 2,428 | 82,730 | Persistent floating player + HLS/PeerTube/YouTube/gestures |
| `js/homepage-defaults.js` | 1,208 | 46,542 | Shared homepage/spotlight/welcome config defaults + SVGs |
| `js/taxonomy.js` | 1,037 | 36,975 | Shared FE/BE taxonomy normalization, inference & filtering |
| `js/countries.js` | 744 | 25,295 | Flag formatting + searchable floating country picker |
| `js/search.js` | 574 | 19,330 | Fuse.js fuzzy search + dropdown watchlists/navigation |
| `js/client-guard.js` | 544 | 16,874 | AdBlock / Brave Shields probe & soft-proxy guard |
| `js/glass-select.js` | 493 | 17,107 | Custom frosted `<select>` overlay enhancer |
| `js/catalog.js` | 283 | 11,729 | Public API catalog loader, normalizer & image helpers |
| `js/data-mode.js` | 149 | 4,244 | Low Data Saver mode toggle & image resolution swap |
| `js/validation.js` | 84 | 2,661 | Shared FE/BE comment & stream mandatory validators |

#### Server & Backend (`server/`, excluding `node_modules`, `backups`, `Documents`, `uploads`)
| File | Lines | Bytes |
|---|---:|---:|
| `server/routes/movieRoutes.js` | 1,250 | 57,266 |
| `server/services/authService.js` | 600 | 20,631 |
| `server/services/peopleService.js` | 599 | 20,380 |
| `server/routes/backupRoutes.js` | 541 | 19,212 |
| `server/services/metadataService.js` | 507 | 18,686 |
| `server/routes/m3u8ProxyRoutes.js` | 343 | 12,114 |
| `server/routes/peertubeRoutes.js` | 272 | 8,573 |
| `server/routes/authRoutes.js` | 264 | 9,741 |
| `server/routes/homepageRoutes.js` | 212 | 6,757 |
| `server/services/imageService.js` | 189 | 5,915 |
| `server/server.js` | 159 | 7,165 |
| `server/routes/taxonomyRoutes.js` | 147 | 4,490 |
| `server/scripts/convert-to-hls.js` | 140 | 4,365 |
| `server/routes/imageRoutes.js` | 121 | 4,647 |
| `server/models/Movie.js` | 121 | 4,807 |
| `server/routes/peopleRoutes.js` | 95 | 3,185 |
| `server/models/AdminAuth.js` | 55 | 1,783 |
| `server/middleware/auth.js` | 46 | 1,555 |
| `server/models/Person.js` | 38 | 1,246 |
| `server/models/HomePageConfig.js` | 36 | 1,542 |
| `server/config/db.js` | 21 | 708 |
| `server/models/TaxonomyConfig.js` | 15 | 474 |
| `server/seed.js` / `server/package.json` / configs / JSON stores (11 files) | 9,750 | 279,615 |

---

## 2. Duplicated JavaScript Logic Map

### 2.1 Critical Finding: Legacy Orphan Module (`js/movie-page.js`)
- `index.html` and `movie.html` BOTH load `<script type="module" src="js/app.js"></script>`. Zero HTML or JS files import `js/movie-page.js` (2,291 lines / 84,951 B — only cached inside `sw.js:27`).
- Because SPA navigation and dedicated movie routes run cleanly through `app.js` (`renderMovieDetailsView` at `js/app.js:374` + floating `player.js`), `js/movie-page.js` duplicates **18 full functions** across `js/app.js` and `js/player.js`:
  - vs `js/app.js`: `formatDate` (`app.js:207` / `movie-page.js:60`), `getSmartRecommendations` (`app.js:923` / `movie-page.js:1171`), `slugify` (`app.js:1027` / `movie-page.js:1484`), `navigateToPerson` (`app.js:1035` / `movie-page.js:1492`), `navigateToPeopleDirectory` (`app.js:1649` / `movie-page.js:1728`), `enableModernRailScrolling` (`app.js:2183` / `movie-page.js:1317`), vertical edge auto-scroll (`movie-page.js:2236`), details/episodes/comments/related-movies renderers.
  - vs `js/player.js`: `formatTime` (`player.js:124` / `movie-page.js:53`), `showPlayerOsd` (`131` / `74`), `getWatchProgress` (`145` / `90`), `saveWatchProgress` (`149` / `94`), `getMovieProgress` (`157` / `101`), `getWatchlist` (`162` / `105`), `isInWatchlist` (`166` / `109`), `toggleWatchlist` (`170` / `113`), `applySubtitles` (`256` / `148`), `setupCCButton` (`291` / `164`), `populateQualitySelector` (`398` / `183`), `startHls` (`839` / `197`).

### 2.2 Active Duplication Across Imported Client Modules

| Function / Concern | Current Locations | Proposed Target Module |
|---|---|---|
| **Atomic Height-Locked Child Swapping** | `atomicSwapChildren` (`js/app.js:125`) vs `atomicSwapChildrenAdmin` (`js/admin.js:59`) | `js/ui-utils.js` -> `atomicSwapChildren()` |
| **HTML / Welcome Escaping** | `escapeHtml` (`js/admin.js:149`) vs `escapeWelcomeHtml` (`js/homepage-defaults.js:440`) vs inline sanitization in `js/search.js` / `js/app.js` | `js/ui-utils.js` -> `escapeHtml()` |
| **Horizontal Drag + Wheel Inertia Rail Scrolling** | `enableModernRailScrolling` (`js/app.js:2183`, ~165 lines) | `js/ui-scroll.js` -> `enableModernRailScrolling()` |
| **Vertical Edge-Hover Auto-Scroll** | `enableVerticalEdgeAutoScroll` (`js/app.js:3399`, ~133 lines) vs `enableAdminVerticalEdgeAutoScroll` (`js/admin.js:7282`) | `js/ui-scroll.js` -> `enableVerticalEdgeAutoScroll(opts)` (parameterized exclude selector) |
| **Dropdown Filter Select Population** | `populateSelectWithOptions` (`js/app.js:2421`) vs `populateAdminFilterSelect` (`js/admin.js:3391`) | `js/ui-utils.js` -> `populateSelectWithOptions()` |
| **Watchlist LocalStorage Helpers** | `getWatchlist`, `isInWatchlist`, `toggleWatchlist` exported in `js/player.js:162-182` AND re-implemented independently as `getSearchWatchlist`, `isInSearchWatchlist`, `toggleSearchWatchlist` in `js/search.js:29-56` | Import shared helpers directly from `js/player.js` (or `js/storage.js`) in `js/search.js` |
| **Movie Cards, Watchlist Hearts, Skeletons & Section Headers** | `js/app.js:172-206`, `1451-1514`, `1983-2182` (~270 lines) | `js/ui-cards.js` -> `buildMovieCard`, `buildSectionHeaderEl`, `renderRail`, `buildPersonSkeletonFragment`, heart SVG builders |
| **Person Discovery, Profile & Directory Views** | `js/app.js:1027-1370`, `1515-1815` (~640 lines, mixed into core router) | `js/ui-person.js` -> `navigateToPerson`, `navigateToPeopleDirectory`, `loadPeopleDirectory`, `initPeopleDiscoveryRail` |
| **Dedicated Movie Detail, Episodes & Comments** | `js/app.js:374-1025`, `1816-1982` (~815 lines) | `js/ui-movie-view.js` -> modular detail renderer imported by `js/app.js` |

### 2.3 Server-Side Duplication (`server/`)

| Symbol / Block | Current Locations | Proposed Consolidation |
|---|---|---|
| `isDbConnected()` | Duplicated identically **7 times**: `backupRoutes.js:52`, `homepageRoutes.js:26`, `imageRoutes.js:18`, `movieRoutes.js:29`, `taxonomyRoutes.js:18`, `authService.js:23`, `peopleService.js:17` | Extract `server/utils/dbHelpers.js` -> `isDbConnected()` + serialized JSON file read/write queue helper (currently duplicated across `movieRoutes.js`, `peopleService.js`, `homepageRoutes.js`, `taxonomyRoutes.js`, `authService.js`) |
| `slugify()` | `movieRoutes.js:59`, `peopleService.js:21`, plus `app.js:1027` | Share via `js/taxonomy.js` (already imported by both FE and BE!) or `server/utils/dbHelpers.js` |
| `formatDurationMinutes()` | `movieRoutes.js:609` AND `metadataService.js:7` | Export from `metadataService.js`, delete copy in `movieRoutes.js` |
| Legacy Offline Metadata Block (`METADATA_DICTIONARY` + `fetchExternalMetadata`) | `server/routes/movieRoutes.js:256-757` (~500 lines of hardcoded cinema entries in route file) | Move `METADATA_DICTIONARY` + `fetchExternalMetadata` into `server/services/metadataService.js` so `movieRoutes.js` drops ~500 lines |
| Unbounded `/api/v1/proxy` vs SSRF-hardened `m3u8ProxyRoutes.js` | `server/server.js:85-105` vs `server/routes/m3u8ProxyRoutes.js:21-87` (`assertSafeUpstreamUrl`) | Reuse `assertSafeUpstreamUrl()` from `m3u8ProxyRoutes.js` inside `/api/v1/proxy` |

---

## 3. Duplicated & Dead CSS Audit

### 3.1 Repeated Visual Pattern Inventory

| Pattern | Observed Spread | Proposed Shared Primitive (`css/glassmorphism.css` / `css/layout.css`) |
|---|---|---|
| **Frosted-Glass Surfaces** (`backdrop-filter: blur(...)` + dark `rgba()` + border) | **148** `backdrop-filter:` declarations (`layout.css`: 60, `player.css`: 30, `admin.css`: 26, `glassmorphism.css`: 22, `movie-page.css`: 10) | `.ch-glass-surface` / `.ch-glass-popover` consuming `--surface-dropdown-*` & `--glass-*` tokens instead of repeating inline blur/border stacks |
| **Card Frames** (hover lift, border highlight, radius, poster aspect, shadow) | **127** card selector rules across `layout.css` (54), `admin.css` (27), `movie-page.css` (25), `glassmorphism.css` (21) | `.ch-card` (shared dark card border/radius/hover lift) composed by `.movie-card`, `.bento-card`, `.person-discovery-card`, `.person-dir-card`, `.imdb-explorer-card` |
| **Pills, Badges & Compact Action Controls** | **182** `border-radius: var(--radius-pill) / 999px / 50%` declarations (`admin.css`: 79, `layout.css`: 50, `player.css`: 14, `movie-page.css`: 11, `glassmorphism.css`: 6) | `.ch-pill` base (height, inline-flex centering, radius, hover glow) parameterized via modifier/accent variables |
| **Modal / Dialog Frames** (backdrop, radius, surface, header divider, close button) | **52** dialog/modal rule groups (`layout.css`: 21, `admin.css`: 21, `glassmorphism.css`: 10) across `.imdb-explorer-modal`, `.footer-info-dialog`, `.backup-modal__dialog`, `.security-modal__dialog`, `.forgot-modal__dialog`, `.editor-modal__content`, `.welcome-modal__card` | `.ch-modal` / `.ch-modal__header` / `.ch-modal__close` sharing dialog backdrop, blur, border, and mobile sheet framing |
| **Redundant CSS Scrollbar Suppression** | Both `css/style.css:27-41` hides scrollbars globally (`scrollbar-width: none !important; *::-webkit-scrollbar { display: none !important; }`) AND `css/layout.css:2914` & `css/movie-page.css:509,634,838` re-declare per-rail `::-webkit-scrollbar` blocks | Rely on global rule cleanly or one shared `.ch-scroll-rail` helper class |

### 3.2 Dead / Unreferenced & Overridden CSS Blocks

1. **`css/admin.css` Legacy Pre-Skeleton Visual Editor Blocks (~62 unreferenced classes)**:
   - When the inline Admin movie form + right-hand preview column was replaced by `#skeleton-editor-overlay`, `css/admin.css` retained dead layout/form classes absent from `admin.html` and `js/admin.js`:
     - `.admin-workspace-grid`, `.admin-preview-col`, `.admin-panel__header`, `.admin-textarea` (`admin.css:201-264`)
     - `.lookup-bar`, `.lookup-bar__row`, `.lookup-bar__btn`, `.lookup-hints`, `.lookup-hints__label`, `.lookup-chip` (`admin.css:267-312, 822`)
     - `.admin-form`, `.form-grid*`, `.form-field--checkbox`, `.toggle-card*`, `.input-skeleton-wrap`, `.field-skeleton`, `.is-skeleton-loading`, `.admin-form__actions`, `.admin-btn-xs`, `.admin-preview-card*`, `.preview-card-frame`, `.preview-media`, `.preview-placeholder`, `.preview-skeleton` (`admin.css:315-545, 826-855`)
     - `.admin-key-box*` (`admin.css:127-155`), `.editor-canvas-shell`, `.editor-hero-preview`, `.editor-content-container` (`admin.css:34-40`), `.editor-lookup-chips`, `.editor-chip` (`admin.css:1570-1580`), and unused HP skeleton sub-classes (`hp-hero-skel-title`, `hp-hero-skel-line`, `hp-skel-cta*`, `hp-pill-subtag`, `hp-all-genres-btn`, `hp-all-picked-*`, `hp-skel-subrows*`, `hp-skel-mini-card`).
   - `.admin-main`, `.lookup-bar__row`, `.admin-catalog-header`, `.admin-workspace-grid`, `.floating-lang-picker`, `.spotlights-config-grid`, `.spotlights-manual-split`, `.sec-form-grid`, `.table-thumb`, `.person-thumb-circle` are ALSO re-declared twice inside `css/admin.css`.
2. **Dead Repeating List CSS Across TWO Files**:
   - `.repeating-list`, `.repeating-row`, `.remove-row-btn` in **`css/admin.css:767-815`** AND **`css/layout.css:2555-2572`** are dead — `admin.html` (`L895-985`) & `js/admin.js` (`L2025-3023`) moved to `.editor-repeating-list` / `.editor-repeating-row`.
3. **Unreferenced Classes in Other Stylesheets**:
   - `css/glassmorphism.css`: `.glass-modal` (`L35`, unused by HTML/JS which uses `.glass-dialog`), `.glass-pill` (`L54`), `.glass-panel--active` (`L78`), plus duplicate Low Data overrides (`glassmorphism.css:79-138` repeat `.glass-panel/.glass-header/.glass-dialog/.glass-dropdown/.glass-pill`).
   - `css/layout.css`: `.people-grid`, `.movie-grid`, `.catalog-grid` (`L2796-2798`), `.social-pill--x`, `.social-pill--threads` (`L1962-1964`).
   - `css/player.css`: `.floating-player__unlock-btn` (`L411`, HTML uses `#floating-unlock-btn.floating-unlock-btn`), `.gesture-indicator--left`, `.gesture-indicator--right` (`L671-672`).
   - `css/style.css`: `.search-bar input` (`L64`), plus duplicate `*`, `html`, `body` blocks (`L1-42`) and `[hidden]` duplicated in `css/movie-page.css:353` & `css/style.css:101`.

### 3.3 GPU Compositor & Low Data Mode Safety Rules (MUST PRESERVE)
Any CSS consolidation **MUST preserve**:
- **Triple Low Data Mode selectors**: `html.low-data-mode`, `body.low-data-mode`, and `[data-low-data="true"]` stripping `backdrop-filter`, animations, transitions, and enforcing solid matte backgrounds (`#0d111a`, `#10141c`, `#141926`, `var(--bg-card-solid)`).
- **`contain: paint` Exclusions (`css/glassmorphism.css:20`, `css/layout.css:407,3709`)**:
  - `.glass-panel:not(.header):not(.search-dropdown):not(.watchlist-popover):not(.filters-popover)` — adding `contain: paint` or `transform` to `.header`, `#main-header`, or popover containers breaks fixed positioning (mobile bottom `#search-wrapper`) and clips dropdowns (`search-dropdown`, `watchlist-popover`, `pwa-install-popover`, `filters-popover`).
- **Compositor Promotion Layers (`css/movie-page.css`, `css/layout.css`)**:
  - Preserve `transform: translateZ(0)` on `.bento-card`, `.cast-carousel`, `.cast-card`, `.related-rail-scroll`, `.person-hero-card`, `.person-movies-grid`, and `will-change: transform, opacity` on Hero `.hero__track` / `.hero__backdrop-wrapper` (stripped only in `low-data-mode` & `.hero__track.is-no-transition`).

---

## 4. HTML Shell & Route Duplication Audit

- **100% Exact Byte Parity**: `index.html` (`1,152 lines`, `67,479 B`) and `movie.html` (`1,152 lines`, `67,479 B`) are currently **byte-for-byte identical**, both loading `js/app.js`. Maintaining two identical copies caused repeated regression bugs (e.g., Part 59 blank Hero on `movie.html` reload -> Back/logo return).
- **Safe Elimination Strategy**:
  1. **Express Middleware Ordering (`server/server.js`)**: Currently `app.use(express.static(frontendRoot))` runs at line 70 **before** `app.get(['/movie', '/movie/:id', '/watch/:id'], ...)` at line 135. Moving:
     ```js
     app.get(['/movie.html', '/movie', '/movie/:id', '/watch/:id'], (req, res) => {
       res.sendFile(path.join(frontendRoot, 'index.html'));
     });
     ```
     **above** `app.use(express.static(frontendRoot))` ensures `GET /movie.html?id=...`, `/movie/:id`, and `/watch/:id` all serve `index.html` directly with HTTP `200`, allowing `movie.html` to be removed cleanly (`-67,479 B` / `-1,152 lines`).
  2. **Service Worker Offline Continuity (`sw.js`)**: Remove `'/movie.html'` and `'/js/movie-page.js'` from `STATIC_ASSETS`, and map offline/fallback `url.pathname === '/movie.html'` (or `/movie/*`, `/watch/*`) in `caches.match()` to `caches.match('/index.html')` so offline deep-links still boot the SPA shell cleanly.
  3. **SPA Client Compatibility (`js/app.js` & `js/search.js`)**: Keep existing pathname checks (`window.location.pathname.endsWith('movie.html')` + `?id=` query param parsing in `initApp`, `handlePopState`, `handleBrandNavigation`) intact — URL bar `movie.html?id=...` UX and browser Back/Forward history stay 100% preserved without needing cross-document reloads.

---

## 5. JS-to-CSS/DOM Dependency Lock List (Zero-Breakage Safety Net)

> **Rule**: None of the IDs, selector targets, toggled classes, or `data-*` attributes below may be renamed or stripped without synchronized JS edits.

### 5.1 Critical Public SPA DOM IDs (`js/app.js`, `js/search.js`, `js/player.js`, `js/data-mode.js`, `js/client-guard.js`)
- **Header, Nav & PWA**: `#main-header`, `#header-brand-logo`, `#footer-brand-logo`, `#search-wrapper`, `#search-input`, `#search-clear-btn`, `#search-results`, `#search-results-list`, `#search-count`, `#data-mode-toggle`, `#data-mode-state`, `#watchlist-nav-wrap`, `#nav-watchlist-btn`, `#nav-watchlist-badge`, `#watchlist-popover`, `#watchlist-popover-count`, `#watchlist-popover-list`, `#pwa-install-wrap`, `#pwa-install-btn`, `#pwa-install-close-btn`, `#pwa-install-popover`, `#pwa-install-popover-body`, `#nav-films-btn`, `#nav-series-btn`, `#nav-people-btn`.
- **Views & Hero**: `#view-home`, `#view-movie`, `#view-person`, `#view-people-directory`, `#hero-banner`, `#hero-viewport`, `#hero-track`, `#hero-initial-slide`, `#hero-backdrop-img`, `#hero-carousel-nav`, `#hero-prev-btn`, `#hero-next-btn`, `#hero-dots`, `#ad-bait-slot`, `#cinehub-welcome-overlay`, `#cinehub-adblock-wall`.
- **Filters, Home Rows & Social**: `#genres`, `#home-filters-wrap`, `#home-filters-btn`, `#home-filters-badge`, `#home-filters-clear-btn`, `#home-filters-popover`, `#home-filter-genre`, `#home-filter-format`, `#home-filter-industry`, `#home-filter-rating`, `#home-filter-scale`, `#home-filter-subgenre`, `#home-filter-language`, `#home-filter-year`, `#home-filter-resolution`, `#home-filter-source`, `#home-social-bar`, `#home-social-fallback-row`, `#home-social-mobile-slot`, `#continue-watching`, `#continue-watching-rail`, `#people-discovery-section`, `#people-discovery-rail`, `#home-people-pills`, `#explore-all-people-btn`, `#trending`, `#home-rows-root`, `#footer-links-list`, `#footer-info-modal`, `#footer-info-title`, `#footer-info-body`, `#footer-info-close-btn`.
- **IMDb Explorer Modal**: `#imdb-explorer-modal`, `#imdb-explorer-close-btn`, `#imdb-explorer-score-pill`, `#imdb-rating-slider`, `#imdb-mode-min`, `#imdb-mode-exact`, `#imdb-rating-presets`, `#imdb-explorer-count`, `#imdb-explorer-results`, `#imdb-filters-btn`, `#imdb-filters-badge`, `#imdb-filters-panel`, `#imdb-filters-clear-btn`, `#imdb-filter-*`.
- **Movie, Person & Directory Views**: `#movie-hero`, `#movie-hero-backdrop`, `#movie-poster`, `#movie-title`, `#movie-original-title`, `#movie-synopsis-teaser`, `#movie-rating`, `#movie-imdb-votes`, `#movie-certification`, `#movie-quality`, `#movie-year`, `#movie-duration`, `#movie-views`, `#movie-release-date`, `#movie-country`, `#movie-language`, `#movie-genres`, `#movie-cast`, `#movie-director`, `#movie-writers`, `#movie-producers`, `#movie-subtitle-author`, `#badge-content-type`, `#spec-*-item`, `#hero-watch-btn`, `#hero-trailer-btn`, `#hero-download-jump-btn`, `#watchlist-toggle-btn`, `#episode-selector`, `#season-tabs`, `#episode-grid`, `#download-section`, `#download-links-list`, `#related-section`, `#related-rail`, `#comments-list`, `#comment-form`, `#comment-count-badge`, `#person-*`, `#dir-search-input`, `#dir-role-select`, `#dir-industry-select`, `#dir-language-select`, `#dir-sort-select`, `#directory-back-btn`, `#directory-count`, `#people-directory-grid`.
- **Floating Player (`js/player.js`)**: `#cinehub-floating-player`, `#floating-viewport`, `#floating-video`, `#floating-trailer-iframe`, `#floating-brightness-overlay`, `#floating-gesture-layer`, `#floating-overlay`, `#floating-controls`, `#floating-seek`, `#floating-volume`, `#floating-play-btn`, `#floating-center-play-btn`, `#floating-mute-btn`, `#floating-mode-btn`, `#floating-fs-btn`, `#floating-lock-btn`, `#floating-unlock-btn`, `#floating-close-btn`, `#floating-cc-btn`, `#floating-cc-dropdown`, `#floating-server-picker`, `#floating-server-btn`, `#floating-server-dropdown`, `#floating-server-name`, `#floating-quality-select`, `#floating-speed-select`, `#floating-speed-pill`, `#floating-stream-badge`, `#floating-watchlist-btn`, `#floating-osd`, `#floating-time-cur`, `#floating-time-dur`, `#center-icon-play`, `#center-icon-pause`, `#floating-icon-play`, `#floating-icon-pause`, `#icon-expand`, `#icon-minimize`.

### 5.2 Critical Admin CMS DOM IDs & Classes (`js/admin.js`, `js/glass-select.js`, `js/countries.js`)
- **Admin Core & Modals**: `#admin-login-overlay`, `#admin-lock-btn`, `#section-movies`, `#section-homepage`, `#section-people`, `#tab-homepage-btn`, `#tab-movies-btn`, `#tab-people-btn`, `#skeleton-editor-overlay`, `#editor-url-modal`, `#editor-stream-modal`, `#admin-person-modal`, `#admin-security-modal`, `#forgot-password-modal`, `#manage-spotlights-modal`, `#admin-welcome-modal`, `#admin-backup-modal`, `#taxonomy-create-modal`, `#confirm-dialog`, `#admin-filters-popover`.
- **Editor & Enhancer Selectors**: `.editor-repeating-row`, `.s-name`, `.s-type`, `.s-url`, `.sub-label`, `.sub-lang`, `.sub-url`, `.dl-quality`, `.dl-size`, `.dl-url`, `.ep-season`, `.ep-episode`, `.ep-title`, `.ep-url`, `.editable-val`, `.skeleton-editable`, `.skeleton-dropdown-wrap`, `.glass-select`, `.glass-select__trigger`, `.glass-select__menu`, `.glass-select__option`, `.glass-select__native`, `.country-picker__native`, `.country-picker__menu`, `.country-picker__list`, `.country-picker__option`.

### 5.3 JS-Toggled State Classes & Required `data-*` Attributes
- **State Classes**: `.active`, `.is-active`, `.is-active-slide`, `.is-no-transition`, `.is-draggable`, `.is-pointer-dragging`, `.is-dragging`, `.is-rail-dragging`, `.is-in-watchlist`, `.has-items`, `.has-active`, `.has-filters`, `.has-selection`, `.has-lang-card`, `.is-lang-open`, `.nav-lang-card--flip-left`, `.is-open`, `.is-upward`, `.is-selected`, `.is-playing`, `.is-paused`, `.is-minimized`, `.is-expanded`, `.is-fullscreen`, `.is-idle-hidden`, `.is-screen-locked`, `.is-menu-open`, `.is-embed-source`, `.is-trailer`, `.is-visible`, `.is-mobile-typing`, `.mobile-search-typing`, `.low-data-mode`, `.adblock-wall-locked`, `.cls-swap-enter`, `.is-invalid`, `.is-invalid-field`, `.is-success`, `.is-webp-done`, `.is-webp-pending`, `.skeleton-ghost-badge`, `.skeleton-ghost-text`, `.wp-section-hidden-preview`.
- **Required `data-*` Attributes**: `data-src-low`, `data-src-normal`, `data-low-data`, `data-watchlist-id`, `data-movie-id`, `data-movie-title`, `data-person`, `data-slug`, `data-genre`, `data-category`, `data-value`, `data-nav-id`, `data-hero-el`, `data-clone`, `data-real-idx`, `data-rail`, `data-single-row`, `data-rating`, `data-mode`, `data-season`, `data-url`, `data-cc-idx`, `data-type`, `data-wp-field`, `data-glass-enhanced`, `data-native-select`, `data-glass-required`, `data-country-enhanced`, `data-drag-idx`, `data-hp-row-id`, `data-hp-hidden`, `data-footer-id`.

---

## 6. Safe Sequential Execution Plan (Steps 11.2 to 11.5)

### Step 11.2 — Orphan Removal & Shared JS / Server Module Extraction
- **Scope**:
  1. Remove orphan `js/movie-page.js` (`-2,291 lines / -84,951 B`) and strip `'/js/movie-page.js'` from `sw.js`.
  2. Extract shared utilities into focused ES modules loaded natively without build tools:
     - `js/ui-utils.js`: `atomicSwapChildren`, `escapeHtml`, `formatDate`, `populateSelectWithOptions`, `slugify`. Rewire `app.js`, `admin.js`, and `homepage-defaults.js` (`escapeWelcomeHtml`).
     - `js/ui-scroll.js`: `enableModernRailScrolling` and `enableVerticalEdgeAutoScroll` (shared by `app.js` and `admin.js`).
     - `js/ui-cards.js`: `buildMovieCard`, `buildSectionHeaderEl`, `renderRail`, watchlist heart SVG/button helpers, `buildPersonSkeletonFragment`.
     - `js/ui-person.js` (optional or cleanly split from `app.js`): Person discovery rail, profile view, and directory view; update `js/search.js` to import watchlist helpers from `js/player.js`.
  3. Extract `server/utils/dbHelpers.js` (`isDbConnected`, serialized JSON read/write helper), delete duplicate `formatDurationMinutes` & offline `METADATA_DICTIONARY` / `fetchExternalMetadata` from `server/routes/movieRoutes.js` into `server/services/metadataService.js`, and apply `assertSafeUpstreamUrl()` to `/api/v1/proxy` in `server/server.js`.
- **Verification**:
  - `node --check` on every new/modified `.js` file (both `js/` and `server/`).
  - Headless Edge CDP test confirming `index.html`, `/movie.html?id=...`, `/admin.html`, search watchlist sync, rail dragging, and API endpoints work with `0` console/page errors.

### Step 11.3 — CSS Consolidation, Shared Utilities & Dead-Rule Removal
- **Scope**:
  1. Remove verified dead CSS blocks in `css/admin.css` (`.admin-workspace-grid`, `.lookup-bar*`, `.admin-form`, `.form-grid*`, `.toggle-card*`, `.input-skeleton-wrap`, `.field-skeleton`, `.admin-preview-card*`, `.preview-*`, `.repeating-list/.repeating-row/.remove-row-btn`, `.admin-key-box*`, `.editor-canvas-shell*`) and `css/layout.css` (`.repeating-list/.repeating-row`, `.people-grid/.movie-grid/.catalog-grid`), plus duplicate/unreferenced `.glass-modal`, `.glass-pill`, `.search-bar input`, `.floating-player__unlock-btn`, and duplicate selector definitions.
  2. Introduce compact shared `.ch-glass-surface`, `.ch-card`, `.ch-pill`, `.ch-modal` rules inside `css/glassmorphism.css` (preserving all triple `.low-data-mode` selectors and `contain: paint` exclusions for `.header`, `.search-dropdown`, `.watchlist-popover`, `.pwa-install-popover`, `.filters-popover`).
  3. Deduplicate repeated modal/card/pill declarations across `css/layout.css`, `css/movie-page.css`, `css/player.css`, and `css/admin.css` without changing any DOM class names in Section 5.
- **Verification**:
  - Brace balance check (`{ === }`) across all `css/*.css` files.
  - Headless Edge CDP visual/computed-style checks across `1280x800` Desktop, `375x812` Mobile, `admin.html`, Low Data Mode (`backdropFilter: 'none'`), Hero carousel, floating player, and modals.

### Step 11.4 — HTML Shell & Express Route Unification (`index.html` + `movie.html`) + SW Sync
- **Scope**:
  1. Register `app.get(['/movie.html', '/movie', '/movie/:id', '/watch/:id'], ...)` sending `index.html` **above** `express.static(frontendRoot)` in `server/server.js`.
  2. Delete duplicate `movie.html` (`-1,152 lines / -67,479 B`).
  3. Remove `'/movie.html'` from `STATIC_ASSETS` in `sw.js` and add clean fallback mapping `url.pathname === '/movie.html'` (plus `/movie/*`, `/watch/*`) -> cached `/index.html` when offline.
- **Verification**:
  - Express HTTP checks (`200 OK` returning `index.html` content on `/`, `/index.html`, `/movie.html?id=...`, `/movie/:id`, `/watch/:id`).
  - Live Edge CDP test reproducing `index.html` -> click movie -> `F5` reload on `movie.html?id=...` -> Logo click + Browser `history.back()`, plus offline SW fallback test.

### Step 11.5 — Final Verification, Line/Byte Delta Audit, Cache Bump & `project_state.md` Lock
- **Scope**:
  1. Bump `sw.js` `CACHE_VERSION`.
  2. Re-run the Section 1 line/byte measurement script and compare exact before/after footprint savings across `html`, `css/`, `js/`, and `server/`.
  3. Run complete end-to-end check suite (`node --check` on all JS files, CSS brace checks, JSON validity checks, API smoke tests, Edge CDP desktop/mobile/admin/player flows).
  4. Document final Phase 11 results and new file weights in `project_state.md`.
