# Cinehub — Project State & Architectural Blueprint

> **Current Status**: PHASE 12 COMPLETED ✅ — All Steps 12.1–12.3 Done (TV Series Season Builder, Multi-Platform Downloads Modal, Liquid Watch-Progress UI & CW Direct-Play)  
> **Last Updated**: 2026-12-01    
> **Architecture**: Full-Stack Modular Vanilla JS + Node.js/Express + Self-Hosted/Atlas MongoDB (Mongoose)

---

## 1. Locked Brand Colors (Extracted from `cinehub Logo.jpeg`)

Direct pixel sampling of `cinehub Logo.jpeg` reveals a rich cinematic orange gradient with the following exact values:

```css
:root {
  /* Primary Brand Orange (Exact sampled values) */
  --primary-accent: #fb9202;
  --primary-accent-rgb: 251, 146, 2;
  --primary-accent-hover: #ffa31a;
  --primary-accent-dark: #f87201;
  --primary-accent-glow: rgba(251, 146, 2, 0.35);

  /* Cinematic Dark Theme Palette */
  --bg-main: #0a0d14;
  --bg-surface: #121622;
  --bg-card: rgba(18, 22, 34, 0.75);
  --bg-card-solid: #141926;
  --bg-glass: rgba(255, 255, 255, 0.04);
  --border-glass: rgba(255, 255, 255, 0.08);
  --border-glass-active: rgba(251, 146, 2, 0.5);

  /* Typography */
  --text-main: #f3f4f6;
  --text-muted: #9ca3af;
  --text-dim: #6b7280;

  /* Glassmorphism Specs (Normal Mode) */
  --glass-blur: blur(16px);
  --glass-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.45);
}

/* GPU Optimization: Low Data Mode disables expensive backdrop-filters */
body.low-data-mode {
  --glass-blur: none !important;
  --bg-card: var(--bg-card-solid) !important;
  --bg-glass: #121622 !important;
}
```

---

## 2. The 6 Upgraded Core Rules & Edge-Case Specifications

| # | Rule & Upgrades | Strict Implementation Details |
|---|---|---|
| **1** | **Low Data & GPU Optimization** | • **Persistence**: Persist Low/Normal state in `localStorage` (`cinehub_low_data_mode: "true" \| "false"`).<br>• **HLS Bitrate Cap**: When Low Data is active, enforce `hls.js` config `startLevel: 0` and `capLevelToPlayerSize: true` to prevent high bitrate buffer spikes.<br>• **Poster Optimization**: Swap high-res WebP movie covers for ultra-lightweight SVG/low-res placeholders.<br>• **Lazy Loading**: Enforce native `loading="lazy"` on all off-screen poster images.<br>• **GPU Protection**: Toggle `body.low-data-mode` to completely strip `backdrop-filter: blur()` across the DOM, eliminating mobile scroll stutter. |
| **2** | **Dual-Vector Adblock Detection & Proxying** | • **DOM Bait Check**: Insert hidden test DOM element with class `adsbox pub_300x250 ad-banner` and verify `offsetHeight === 0 \|\| offsetParent === null`.<br>• **Network Probe**: Lightweight `fetch()` probe against simulated ad route catching rejection (`ERR_BLOCKED_BY_CLIENT`).<br>• **Proxy Abstraction**: Abstract all API, video manifest, and telemetry calls through a relative request helper (`/api/v1/...` / `proxyFetch()`) ready for first-party reverse proxying. |
| **3** | **Smart Typo-Tolerant Search with Debounce** | • Powered by **Fuse.js** (CDN/ESM allowed exception).<br>• **250ms Debounce**: Input listener is debounced by 250ms to prevent CPU thrashing during typing.<br>• Fuzzy matching across `title`, `genres`, and `cast` with a threshold of `0.35`.<br>• Instant glassmorphic search overlay with keyboard navigation (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`). |
| **4** | **Responsive Mobile-First Architecture** | • Mobile-first CSS Grid and Flexbox layouts without UI frameworks.<br>• Fluid breakpoints: Mobile (< 640px), Tablet (640px–1024px), Desktop (> 1024px), Ultrawide (> 1440px).<br>• Touch-friendly horizontal carousels with CSS scroll snap (`scroll-snap-type: x mandatory`). |
| **5** | **Lightweight Modular Stack & Library Policy** | • **Core**: Strictly Vanilla HTML5, Pure CSS3, and Modular ES6+ JavaScript.<br>• **Frameworks Prohibited**: Zero React, Vue, Angular, jQuery, Tailwind, or Bootstrap.<br>• **Permitted CDN Exceptions**: `hls.js` (for HLS media streaming) and `Fuse.js` (for fuzzy client search). |
| **6** | **Premium UI/UX & Asset Standards** | • Exact primary accent: `--primary-accent: #fb9202;` and `--primary-accent-rgb: 251, 146, 2;`.<br>• Crisp inline SVG icons for all UI controls (zero icon font overhead).<br>• WebP for media thumbnails and posters.<br>• Glassmorphic controls, glowing orange focus rings, and high contrast accessibility. |

---

## 3. Token & State Management Protocol
- **Update Frequency**: `project_state.md` is **NOT** reprinted or modified after every conversational turn.
- **Update Triggers**: Updated ONLY when the user explicitly issues `"Update state"` or when a major development milestone is completed.

---

## 4. Modular Directory Structure

```
Cinehub Website/
├── cinehub Logo.jpeg          # Master brand logo reference
├── project_state.md           # Master architectural blueprint & milestone tracker
├── index.html                 # [COMPLETED] Unified semantic HTML5 SPA shell (serves Home, /movie.html?id=..., /movie/:id & /watch/:id)
├── admin.html                 # [COMPLETED] Protected glassmorphic Admin CMS interface
├── manifest.json              # [COMPLETED] Progressive Web App manifest
├── sw.js                      # [COMPLETED] Service Worker with Stale-While-Revalidate, offline SPA route fallback & shell cache
├── Dockerfile                 # [COMPLETED] Production Node 20 + FFmpeg offshore deployment image
├── docker-compose.yml         # [COMPLETED] Cinehub App + MongoDB 7 + persistent media volume stack
├── .dockerignore              # [COMPLETED] Docker build ignore specifications
├── DEPLOYMENT.md              # [COMPLETED] 3-step Docker Compose + Nginx + Certbot offshore VPS setup guide
├── nginx/
│   └── cinehub.conf           # [COMPLETED] Offshore VPS reverse proxy, SSL, zero-cache manifests & 24h segment cache
├── css/
│   ├── style.css              # [COMPLETED] Master CSS entry point
│   ├── variables.css          # [COMPLETED] Design tokens, brand colors, typography, theme toggles
│   ├── layout.css             # [COMPLETED] Header, hero, carousel grids, footer, responsive breakpoints
│   ├── glassmorphism.css      # [COMPLETED] Glassmorphic panels, cards, skeleton shimmer, low-data fallbacks
│   ├── player.css             # [COMPLETED] Custom video player controls skin
│   ├── movie-page.css         # [COMPLETED] Full-width glassmorphic layout, specs grid, download cards & comments
│   └── admin.css              # [COMPLETED] Glassmorphic Admin CMS layout & skeleton form styles
├── js/
│   ├── app.js                 # [COMPLETED] Central application initialization, Home & Movie SPA coordinator
│   ├── admin.js               # [COMPLETED] Admin CMS CRUD, API key gate, metadata lookup & live preview
│   ├── data-mode.js           # [COMPLETED] Low Data vs. Normal Data toggle + localStorage + GPU manager
│   ├── client-guard.js        # [COMPLETED] Dual-vector client integrity / proxy abstraction helpers
│   ├── search.js              # [COMPLETED] Fuse.js fuzzy search with 250ms debouncer
│   ├── player.js              # [COMPLETED] HLS.js + PeerTube MP4 fallback player controller & progress persistence
│   ├── catalog.js             # [COMPLETED] Live API catalog fetcher + curated cinema fallback dataset
│   ├── taxonomy.js            # [COMPLETED] Unified categories, genres, industries, ratings & stream quality tags
│   ├── validation.js          # [COMPLETED] Shared movie payload & comment validation rules (client & server)
│   ├── countries.js           # [COMPLETED] Country/origin lookup helpers
│   ├── glass-select.js        # [COMPLETED] Glassmorphic custom select component
│   ├── homepage-defaults.js   # [COMPLETED] Default Hero/rows/social/footer config & auto-fill helpers (shared)
│   ├── ui-utils.js            # [COMPLETED] Shared pure UI helpers (escapeHtml, formatDate, slugify, atomicSwapChildren, decodedImageCache)
│   ├── ui-scroll.js           # [COMPLETED] Shared horizontal rail drag/inertia & edge auto-scroll helpers
│   ├── watch-state.js         # [COMPLETED] Versioned movie/episode watch progress store, series summary & water-fill card sync
│   └── ui-downloads.js        # [COMPLETED] Multi-platform download modal & glassmorphic platform card builder
├── media/                     # Transcoded HLS video directories (gitignored / mounted)
└── assets/
    └── icons/                 # SVG icon definitions (or modular inline sprites)
└── server/
    ├── package.json           # [COMPLETED] Node.js dependencies & scripts
    ├── .env.example           # [COMPLETED] Environment variable template
    ├── .env                   # [COMPLETED] Local environment config (gitignored)
    ├── server.js              # [COMPLETED] Express entry, static hosting, SSRF-guarded /api/v1/proxy & SPA fallback
    ├── seed.js                # [COMPLETED] MongoDB & JSON catalog seeder from catalog.js
    ├── scripts/
    │   └── convert-to-hls.js  # [COMPLETED] FFmpeg multi-bitrate (360p/720p/1080p) HLS transcoder
    ├── data/
    │   └── movies.json        # [COMPLETED] Persistent JSON catalog store (fallback & MongoDB mirror)
    ├── config/
    │   └── db.js              # [COMPLETED] Mongoose connection with error resilience (no process.exit)
    ├── models/
    │   ├── Movie.js           # [COMPLETED] Full Mongoose schema with auto-slug generation
    │   ├── Person.js          # [COMPLETED] Cast/crew directory schema
    │   ├── HomePageConfig.js  # [COMPLETED] Dynamic Home Page layout schema
    │   ├── TaxonomyConfig.js  # [COMPLETED] Dynamic taxonomy config schema
    │   └── AdminAuth.js       # [COMPLETED] Admin password, sessions, OTP & recovery schema
    ├── routes/
    │   ├── movieRoutes.js     # [COMPLETED] Hybrid MongoDB/JSON movie CRUD, stats, comments & lookup endpoints
    │   ├── homepageRoutes.js  # [COMPLETED] Dynamic Home Page configuration API
    │   ├── taxonomyRoutes.js  # [COMPLETED] Custom genre/industry/sub-genre API
    │   ├── peopleRoutes.js    # [COMPLETED] Cast/crew directory & filmography API
    │   ├── imageRoutes.js     # [COMPLETED] Image optimization upload/rehost endpoints
    │   ├── authRoutes.js      # [COMPLETED] Admin session, password, OTP & recovery routes
    │   ├── backupRoutes.js    # [COMPLETED] Scheduled/manual zip backup & restore API
    │   ├── m3u8ProxyRoutes.js # [COMPLETED] SSRF-guarded HLS manifest rewriter & Range segment proxy
    │   └── peertubeRoutes.js  # [COMPLETED] PeerTube metadata & stream resolver
    ├── services/
    │   ├── metadataService.js # [COMPLETED] Dual TMDB/OMDb, dictionary, TVMaze & IMDb/iTunes metadata lookup
    │   ├── peopleService.js   # [COMPLETED] Hybrid MongoDB/JSON people sync & cleanup service
    │   ├── imageService.js    # [COMPLETED] Sharp WebP re-encoding + Cloudflare R2 / local upload storage
    │   └── authService.js     # [COMPLETED] Scrypt password hashing, session cookies & email OTP service
    ├── utils/
    │   └── dbHelpers.js       # [COMPLETED] Shared isDbConnected(), slugify(), readJsonFileSafe() & writeJsonFileAtomic()
    └── middleware/
        └── auth.js            # [COMPLETED] Cookie session + x-api-key admin protection
```

---

## 5. Phased Development Roadmap

### Phase 1: Lightweight Frontend Architecture [COMPLETED ✅]

- [x] **Milestone 0: Architecture, Color Extraction & State Lock**
  - Sampled exact brand orange: `#FB9202` (RGB: `251, 146, 2`) & gradient base `#F87201`.
  - Refined rules: 250ms search debounce, dual adblock detection, low-data GPU blur disable, HLS low-bitrate lock.
  - Finalized modular folder structure and token management protocol.
- [x] **Milestone 1: Base HTML5 Layout & Semantic Mobile-First Shell**
  - Sticky glass header, search input trigger, Low Data mode toggle switch.
  - Featured hero showcase, genre pills, horizontal scrolling movie rails, and video modal shell.
- [x] **Milestone 2: Modular CSS Architecture & Glassmorphism Theme**
  - Implement `variables.css`, `layout.css`, and `glassmorphism.css`.
  - Smooth scroll-snap carousels, mobile-first media queries, glowing orange accents.
  - Low-data GPU optimization rules (`body.low-data-mode`).
- [x] **Milestone 3: Low Data & GPU Optimization Engine (`data-mode.js`)**
  - `localStorage` persistence and network auto-detection.
  - Dynamic switching between high-res WebP and low-data placeholders.
- [x] **Milestone 4: Debounced Smart Search (`search.js`)**
  - 250ms debounced Fuse.js integration with mock catalog.
  - Real-time dropdown overlay with keyboard navigation and highlighting.
- [x] **Milestone 5: Dual-Vector Adblock Detection & Proxy Layer (`adblock.js`)**
  - DOM bait element inspection + lightweight network probe.
  - Relative endpoint proxy wrapper for media and telemetry.
- [x] **Milestone 6: High-Performance HLS Video Player (`player.js`)**
  - Custom UI matching Cinehub's dark theme.
  - HLS.js integration with quality selector and low-data bitrate constraint (`startLevel: 0`).
- [x] **Milestone 7: Verification & Final Polish**
  - Cross-device responsive validation (Mobile / Tablet / Desktop).
  - Performance and Core Web Vitals check.

### Phase 2: Self-Hosted Backend & Dynamic CMS Roadmap

- [x] **Milestone B1: Node.js/Express Server, Static Hosting & First-Party Proxy**
  - Express server serves frontend statically from project root (same-origin, zero CORS).
  - `/api/v1/proxy?url=` first-party proxy route implementing Rule 2.
  - Helmet, compression, rate-limiting, and SPA fallback configured.
- [x] **Milestone B2: Mongoose Movie Schema, REST API & Database Seeder**
  - Full Mongoose `Movie` schema with auto-slug, timestamps, and quality enum.
  - REST CRUD at `/api/v1/movies` with `?genre`, `?section`, `?featured` query filters.
  - `requireApiKey` middleware protecting POST/PUT/DELETE admin routes.
  - `seed.js` wired to `MOVIES_CATALOG` from `js/catalog.js` for one-command seeding.
- [x] **Milestone B3: Dynamic Frontend Fetching, Skeleton Shimmer UI & Offline Fallback**
  - Replace static HTML catalog cards with `fetch('/api/v1/movies')` → dynamic rendering.
  - Skeleton shimmer placeholders while data loads; offline fallback to static catalog.
- [x] **Milestone B4: Protected Admin Panel with Auto-Metadata & CMS UI**
  - Admin panel (`admin.html`, `css/admin.css`, `js/admin.js`) for adding/editing/deleting movies via protected REST API.
  - Hybrid MongoDB + `server/data/movies.json` persistence and bulk reset/clear endpoints.
  - Auto-fetch metadata (poster, synopsis, cast, runtime) via `/api/v1/movies/lookup/:query` with skeleton shimmer loading.
  - Replaced placeholder dummy movies across `js/catalog.js`, `server/data/movies.json`, and `index.html` with curated real cinema titles.

### Phase 9: Rich Metadata (Dual TMDB + OMDb API), Smart Recommendations & Auto People Database

- [x] **Milestone G1: Backend & Data Layer (Dual TMDB + OMDb API, Extended Metadata Schema & People Database)**
  - Extended `Movie` schema with `originalTitle`, `releaseDate`, `certification`, `imdbVotes`, `writers[]`, `producers[]`, `keywords[]`, `similarTitles[]`, and structured/mixed `cast[]`.
  - Dual-API auto-fetch metadata engine combining **TMDB API** (high-res posters/backdrops, trailers, cast photos, keywords, similar movies) and **OMDb API** (IMDb ratings and vote counts) with offline dictionary and public suggestion fallbacks.
  - Hybrid People data layer (`server/models/Person.js` & `server/data/people.json`) with automatic extraction of actors, directors, writers, and producers whenever titles are created, updated, or seeded.
  - Public API endpoints: `GET /api/v1/people` (search and list people) and `GET /api/v1/people/:id` (fetch person profile with linked filmography).
- [ ] **Milestone G2: Frontend Integration (People Search, Filmography Profiles & Smart Recommendations Rail)**
  - Integration with Smart Search dropdown to surface matching actors and directors alongside movies.
  - Dedicated People Profile modal or view showing biography, portrait photo, and interactive catalog rail of their works.
  - "You May Also Like" smart recommendation rail powered by `similarTitles` and matching genres/directors against the catalog.

---

## 6. Progress Log
- **2026-11-03**: Project initiated. `cinehub Logo.jpeg` analyzed: primary brand color extracted as `#FB9202` (RGB: 251, 146, 2). Rules and edge-case specs locked.
- **2026-11-04**: **Milestone 1 Completed**. Semantic, accessible [index.html](file:///c:/Users/RaMoVEd/Nimantha_Shyamin/GitHub/Cinehub%20Website/index.html) created with native dialogs, sticky glass header, data-mode toggle, hero spotlight, lazy-loaded movie rails, and adblock bait hooks.
- **2026-11-04**: **Milestone 2 Completed**. Created 5 modular CSS stylesheets (`variables.css`, `glassmorphism.css`, `layout.css`, `player.css`, `style.css`) with GPU low-data overrides and exact `#fb9202` brand orange.
- **2026-11-04**: **Milestone 3 Completed**. Implemented `js/catalog.js` and `js/data-mode.js` with `localStorage` persistence, `navigator.connection` auto-detection, low-data image swapping, and GPU blur toggle. Application entry point initialized in `js/app.js`.
- **2026-11-04**: **Milestone 4 Completed**. Implemented `js/search.js` featuring 250ms debounced fuzzy search using Fuse.js (with linear fallback), Low Data Mode thumbnail swapping, keyboard navigation (ArrowUp/Down/Enter/Escape), click-outside closing, and `cinehub:playmovie` event dispatching. Integrated into `js/app.js`.
- **2026-11-04**: **Milestone 5 Completed**. Implemented `js/adblock.js` combining DOM bait element inspection and network probing with offline guard, non-intrusive modal advisory (`#adblock-modal`), and first-party proxy abstraction (`proxyUrl`, `proxyFetch`). Integrated into `js/app.js` with a 1000ms delay to protect Core Web Vitals.
- **2026-11-04**: **Milestone 6 Completed**. Implemented `js/player.js` with HLS.js adaptive streaming, Low Data bitrate capping (`startLevel: 0`), Apple native HLS fallback, custom glassmorphic controls, live quality selector, and zero-buffering cleanup on modal close. Wires Hero and catalog card play triggers in `js/app.js`.
- **2026-11-04**: **Milestone 7 Completed**. End-to-end audit passed: 100% selector consistency between markup, CSS tokens, and JavaScript modules, zero-framework lightweight execution verified, and production deployment validated. Status set to `PROJECT COMPLETED — Production Ready`.
- **2026-11-04**: **CSS Layout Bugs Fixed**. Patched mobile header overflow (`flex-wrap: wrap`, `overflow-x: hidden`), left-edge carousel clipping (`padding-inline: 1rem`), and search focus rectangle bleed.
- **2026-11-11**: **Phase 2 Initiated**. Architecture upgraded to Full-Stack Modular Vanilla JS + Node.js/Express + MongoDB (Mongoose). **Milestones B1 & B2 Completed**. All 9 `server/` files created: `package.json`, `.env`, `.env.example`, `server.js`, `config/db.js`, `models/Movie.js`, `middleware/auth.js`, `routes/movieRoutes.js`, `seed.js`. REST API live at `/api/v1/movies`. Current target: Milestone B3 (Dynamic Frontend & Skeleton UI).
- **2026-11-11**: **Milestone B3 Completed**. Built zero-CLS `.skeleton-card` / `.skeleton-shimmer` components with Rule 1 GPU animation suppression in low-data mode. Replaced hardcoded catalog markup in `index.html` with dynamic skeleton placeholders on `#trending-rail` and `#action-rail`. Implemented resilient `fetchMoviesCatalog()` and `getActiveCatalog()` with 3500ms timeout, `proxyFetch()` integration, and offline fallback to `MOVIES_CATALOG`. Wired dynamic Hero Spotlight population, DOM card construction, live genre filtering, and real-time Fuse.js search collection sync via `cinehub:catalogloaded`. Status set to `Phase 2 — Milestone B4 (Protected Admin Panel & Auto-Metadata CMS)`.
- **2026-11-11**: **Milestone B4 Completed**. Upgraded `server/routes/movieRoutes.js` with hybrid MongoDB + `server/data/movies.json` persistence, bulk clear/reset routes, and `/api/v1/movies/lookup/:query` auto-metadata fetcher (supporting OMDb key, built-in real cinema dictionary, and public IMDb/iTunes lookup fallback). Replaced dummy placeholder movies with 10 real blockbusters (`Dune: Part Two`, `Oppenheimer`, `Spider-Man: Across the Spider-Verse`, `Blade Runner 2049`, `Interstellar`, `John Wick: Chapter 4`, `The Batman`, `Mad Max: Fury Road`, `Inception`, `Top Gun: Maverick`) with verified posters and HTTP 200 HLS streams. Created `admin.html`, `css/admin.css`, and `js/admin.js` featuring the API key gate, skeleton-shimmer metadata fetcher, live card preview, Set-as-Hero toggle, and full CRUD table; linked via "Admin CMS" in `index.html`. Status set to `PHASE 2 COMPLETED — Full-Stack CMS & Self-Hosted Ready`.
- **2026-11-18**: **Milestones C1 & C2 Completed**. Enhanced `Movie.js` schema with `servers[]` and `subtitles[]`. Upgraded `#player-modal` with multi-server switcher, WebVTT subtitle track rendering, and CC toggle. Added rich movie metadata panel (rating, duration, quality, synopsis, cast, genres, and related movie rail). Built 5s-interval Continue Watching progress engine with resume prompts and orange progress bars on cards. Built My Watchlist engine with localStorage persistence and reactive carousel rails. Added repeating-row CRUD controls to `admin.html` / `js/admin.js`.
- **2026-11-18**: **Milestones C3 & C4 Completed**. Fixed auto-seed loop in `movieRoutes.js` (seeding executes strictly once if `movies.json` is missing or on explicit `/reset`). Built `server/scripts/convert-to-hls.js` generating multi-bitrate HLS streams (360p/720p/1080p) with master playlist generation. Created self-hosted production `Dockerfile` (Node 20 Alpine + FFmpeg) and `docker-compose.yml` with MongoDB 7 and persistent volume mounting. Implemented PWA offline shell (`manifest.json`, `sw.js` with Stale-While-Revalidate for shell and Network-First for API), linked in `index.html` with dynamic native app install prompt handling in `js/app.js`. Status set to `PHASE 3 COMPLETED — Full-Stack Self-Hosted Streaming Platform & PWA Ready`.
- **2026-11-21**: **Phase 6 / Milestone F1 & F2 Architecture**. Extended movie schema with director, country, language, downloads, public comments API, and created initial `movie.html` dedicated streaming page.
- **2026-11-22**: **Milestone F2 Redesign & Data Loading Patched**. Fixed movie data resolution in `js/catalog.js` (exported `fetchCatalog` alias, updated `normalizeMovie()` to preserve all 13 extended fields) and `js/movie-page.js` (direct single-movie API lookup fallback + ID/slug/title matching). Completely redesigned `movie.html` and `css/movie-page.css` into a full-screen cinematic experience matching the Home Page Hero Spotlight with edge-to-edge backdrop image, smooth dark gradient overlay, and no empty black video box on initial load. Implemented Play-on-Demand video player activating only when user clicks "Watch Now" (or Episode/Trailer), complete with top-bar "✕ Close Player" return action, Continue Watching progress resume, HLS adaptive streaming, server switcher, and Pro keyboard shortcuts. Styled Comments form inputs with dark glassmorphic aesthetic and `#fb9202` focus glow.
- **2026-11-23**: **Phase 7 Completed — Persistent Floating Player, Zero-Reload Soft Navigation & Movie Page UI Polish**.
  - Built persistent, non-blocking floating video player (`#cinehub-floating-player`) supporting compact corner mini-mode (PiP), expanded theatre mode, and native fullscreen.
  - Implemented automatic HLS bitrate quality capping in mini-mode to save bandwidth, lifting the cap in expanded/fullscreen while strictly respecting Rule 1 Low Data Mode.
  - Implemented touch & gesture controls: double-tap left/right (-10s / +10s seek), swipe scrub, double-tap center play/pause with visual ripple and OSD feedback.
  - Built Pro keyboard shortcuts (`Space`, `Arrows`, `M`, `F`, `P`/`E`, `Esc`) with onscreen feedback badges.
  - Developed Zero-Reload SPA router (`navigateToMovie`, `navigateToHome`, `handlePopState`) with URL synchronization (`movie.html?id=[id]`) and browser history support, maintaining video playback across views.
  - Fixed Movie Page left-spacing bug: aligned `.movie-hero__container` with `var(--gutter-sm)` / `max-width: 1440px` (zero left indentation, 100% 1:1 match with header and Home catalog rails).
  - Restyled all lower panels (Storyline, Specs, Cast, Episodes, Downloads, Related, Comments) to match Cinehub dark glassmorphic aesthetic (`#0a0d14` / `#121622` surfaces, `#fb9202` focus glow).
- **2026-11-23**: **Movie Details Page Futuristic Glassmorphic UI Overhaul**.
  - Upgraded lower content sections below the Hero into a modern 3-part responsive **Bento Grid** layout (`.movie-bento-grid`), breaking up previous flat stacked boxes on desktop and collapsing smoothly on mobile.
  - Implemented ambient background depth glows (blurred `#fb9202` orange and deep cinematic blue radial orbs) giving glassmorphic panels translucent depth, with full Rule 1 GPU deactivation in Low Data Mode.
  - Redesigned Production Details into compact high-tech metadata tiles (`.spec-item`) with icons, director/country/language indicators, and hover elevation.
  - Upgraded Cast & Starring into interactive glass pills (`.cast-chip`) with circular initial avatar badges and vibrant hover glows.
  - Enhanced Community Discussion with rounded glass inputs, crisp `#fb9202` focus glow rings, and styled comment cards.
  - Guaranteed automatic section hiding for standalone movies with no episodes (`#episode-selector[hidden] { display: none !important; }`) and titles with no download links (`#download-section[hidden] { display: none !important; }`).
- **2026-11-23**: **Phase 8: Visual WYSIWYG Skeleton Movie Editor**.
  - Streamlined Admin CMS dashboard: eliminated bulky legacy forms and live preview box from the primary dashboard view, keeping header, 4-card platform telemetry strip, and catalog management uncluttered.
  - Implemented prominent primary action `+ Import to Movie Catalog` (`#import-movie-btn`) and wired row `Edit` buttons directly to the Visual Skeleton Editor.
  - Built 1:1 full-screen visual replica overlay (`#skeleton-editor-overlay`) of the Cinehub Movie Details Page with interactive skeleton ghost placeholders for unfilled fields.
  - Implemented direct click-to-edit inline inputs on all textual and numeric fields (Title, Year, Rating, Duration, Director, Country, Language, Subtitle Author, Teaser & Full Synopsis).
  - Added interactive Backdrop & Poster image URL popover modals with instant live image preview and 2:3 / 16:9 aspect ratio placeholders.
  - Created interactive Stream Configuration modal (`#editor-stream-modal`) managing primary HLS stream URLs, presets, multi-server repeater, and WebVTT subtitle tracks.
  - Built sticky glassmorphic editor topbar with live OMDb/IMDb Auto-Fetch (`#editor-lookup-input`), quick chips (Dune 2, Oppenheimer, etc.), Content Type, Section, and Hero Spotlight toggles, and Publish to Catalog validation.
  - **Phase 8 Quality & Interaction Hardening**:
    - **Strict Blank State on New Import**: Replaced all dummy mock values in `getDefaultMoviePayload()` with 100% empty state; completely reset lookup inputs, badges, and repeating lists so prior edits never carry over.
    - **Interactive Dropdown Badges**: Added click-to-open glassmorphic dropdowns for Quality, Content Type, and Catalog Section badges with `Select ... ▾` ghost badges when unselected.
    - **Hero Spotlight Toggle Fix**: Upgraded Hero Spotlight control into a high-visibility animated glass toggle switch and wired two-way synchronization to `#editor-badge-featured` on the hero canvas and catalog payload.
    - **Modal Viewport Centering**: Centered all editor dialogs (`#editor-stream-modal`, `#editor-url-modal`, `#confirm-dialog`) dead-center with `position: fixed !important; top: 50%; left: 50%; transform: translate(-50%, -50%)`, custom glass elevation, and `100vw × 100vh` dark glass backdrop (`::backdrop`).
    - **Ghost Placeholder Blur Restoration**: Created `getValSpan()` DOM recovery helper and updated inline commit/cancel handlers so clicking outside without entering text immediately restores ghost placeholder labels instead of getting stuck as an empty input.
    - **Backdrop Zone Unification**: Removed duplicate small `#editor-backdrop-btn` pill button; wired `#editor-backdrop-hint` and `#editor-backdrop-zone` with `pointer-events: none` on the gradient overlay, allowing direct click-to-set and click-to-change backdrop modals.
    - **Publish Validation & Red Field Highlighting**: Implemented strict validation for Title, Poster URL, Stream URL, Content Type, Quality, and Section. Missing fields trigger `.is-invalid-field` (bright red `#ef4444` border and pulse animation), smooth-scrolls to the first missing field, and displays a prominent high-contrast error toast (`z-index: 100005`). Cleaned new document payloads (`delete payload._id`) to prevent cast failures.
- **2026-11-23**: **Floating Player Close Button & Navigation Lifecycle Fixes**.
  - **Immediate UI Hiding on Close**: Refactored `closeFloatingPlayer()` to set `root.hidden = true; root.style.display = 'none'; root.classList.add('is-hidden')` *before* attempting video/audio pauses and HLS teardown, eliminating silent exceptions from preventing the player container from closing.
  - **Global Capture Click Delegate**: Added a capture-phase click listener (`document.addEventListener('click', ..., true)`) on `#floating-close-btn` and `.floating-btn--close`, ensuring clicks on child SVG icons or parent containers never swallow the close trigger.
  - **Auto-Close on Movie Switch**: Updated SPA router `navigateToMovie()` so navigating to a different movie automatically closes any previously playing stream from another title rather than persisting over the new movie's hero.
  - **Auto-Dock to Corner PiP on Home**: Updated `navigateToHome()` so returning to the Home page auto-minimizes any active stream to the compact bottom-right PiP corner (`.is-minimized`), keeping the Home hero carousel and rails completely unblocked.
  - **Escape Key Shortcut**: Bound `Escape` key directly to `closeFloatingPlayer()` for instant keyboard dismissal.
  - **Service Worker Cache Invalidation**: Bumped Service Worker cache version to `cinehub-v1.4.0` in `sw.js` to immediately purge stale cached scripts in Brave and Chrome browsers.
    - **Backdrop Trigger & Overlay Clipping Fix**: Positioned `#editor-backdrop-btn` cleanly inside the visible hero top bar, fixed `.movie-hero__backdrop-wrapper` absolute positioning override, and enforced `body.editor-open` to completely hide background table rows and prevent bleed-through during scroll.
    - **Delete Confirmation Modal Centering**: Fixed `#confirm-dialog` with dead-center viewport positioning (`top: 50%; left: 50%; transform: translate(-50%, -50%)`), custom card elevation, and a full-viewport `100vw × 100vh` dark glass backdrop.
- **2026-11-24**: **Visual Editor Backdrop Clickability, Import Icon Cleanup, Hero Spotlight Controls & Empty Field DOM Hiding**.
  - **Center Hero Backdrop Box Clickability**: Resolved stacking context conflict in `.movie-hero__backdrop-wrapper` by applying `z-index: auto !important`, elevating `.editor-backdrop-hint` to `z-index: 10 !important; pointer-events: auto !important; cursor: pointer !important;`, and isolating `.editor-canvas .movie-hero__container` pointer-events. Clicking directly on the centered "Click to Set Hero Backdrop Image URL (16:9)" box now reliably triggers the image URL modal.
  - **Duplicate `+` Icon Removal**: Removed duplicate inline `+` from the text label inside `#import-movie-btn` in `admin.html`, leaving a single clean SVG plus icon.
  - **Hero Spotlight Controls Fixed**: Replaced static `<picture><source>` tags in `index.html` and `movie.html` with dynamic `<img>` elements to allow programmatic backdrop switching. Bypassed internal API endpoints (`/api/v1/movies` & `/api/v1/admin`) in `js/adblock.js` `proxyUrl()` to prevent internal requests from routing through `/api/v1/proxy`. Fixed `fetchMoviesCatalog()` with `cache: 'no-cache'`, and updated `setupHeroCarousel()` to support single-featured titles cleanly without carousel navigation interference.
  - **Strict Hiding of Unpopulated Optional Fields**:
    - **Hero Banner**: Hides quality, IMDb rating, release year, duration, and synopsis when missing, empty, or unrated ('NR'/'N/A'/'0').
    - **Movie Cards & Related Rails**: Dynamically omits quality badge and metadata items (year, rating, duration) instead of rendering fallback placeholders; omits meta row entirely if empty.
    - **Search Results Dropdown**: Dynamically builds meta parts (`year`, `rating`, `genre`), omitting missing items and completely omitting the meta element if no items exist.
    - **Movie Details Bento Grid**: Completely hides synopsis teaser, storyline Bento card, individual spec tiles (director, country, language, subtitle author), specs card, and cast chips card when fields are unpopulated or 'N/A'.
- **2026-11-24**: **Phase 9 / Milestone G1 Completed — Dual TMDB + OMDb API, Extended Metadata Schema & People Database**.
  - **Extended Movie Schema**: Upgraded `server/models/Movie.js` and `normalizePayload()` with backward-compatible support for `originalTitle`, `releaseDate`, `certification`, `imdbVotes`, `writers[]`, `producers[]`, `keywords[]`, `similarTitles[]`, and mixed `cast[]` supporting structured entries `{ name, character, profileUrl }` while preserving plain strings.
  - **Dual-API Auto-Fetch Engine**: Created `server/services/metadataService.js` supporting concurrent calls to TMDB API (posters, backdrops, YouTube trailers, cast with photos, keywords, recommendations) and OMDb API (IMDb rating and vote count), falling back gracefully to the built-in cinema dictionary and public iTunes/IMDb search. Updated `.env.example` with documentation for `TMDB_API_KEY` and `OMDB_API_KEY`.
  - **Auto People Database**: Created `server/models/Person.js`, `server/services/peopleService.js`, and `server/routes/peopleRoutes.js` supporting hybrid MongoDB + `server/data/people.json` persistence. Automatically extracts and indexes cast members, directors, writers, and producers on movie creation, update, and reset, maintaining their roles, photos, and linked Cinehub catalog filmography.
  - **Public People Endpoints**: Exposed `GET /api/v1/people` (name search and role filtering) and `GET /api/v1/people/:id` (fetch person by ID or slug with filmography titles).
  - **Frontend Normalizer & Cast Rendering**: Updated `normalizeMovie()` in `js/catalog.js` to preserve all Phase 9 fields, and updated `js/app.js` and `js/movie-page.js` to render cast chips seamlessly for both structured objects (with initial avatars or profile photos) and legacy plain strings.


---

## Phase 3 — Advanced Streaming UX & Self-Hosted Media

| Milestone | Description | Status |
|-----------|-------------|--------|
| C1 | Rich Movie Details View, Multi-Server Switcher & Subtitles | [x] DONE |
| C2 | Continue Watching Progress & Watchlist Engine | [x] DONE |
| C3 | FFmpeg HLS Pipeline & Offline Docker Deployment | [x] DONE |
| C4 | PWA Offline Mode, Push Notifications & App Install | [x] DONE |

### C1 Deliverables (2026-11-18)
- `server/models/Movie.js` — added `servers[]` and `subtitles[]` optional fields
- `server/routes/movieRoutes.js` — auto-seed on empty boot (both MongoDB and JSON paths)
- `index.html` — Server Switcher bar, Rich Info Panel (synopsis/cast/genres/rating/quality), CC button, Continue Watching + Watchlist section rails
- `js/player.js` — Server switcher pills, subtitle <track> injection, CC toggle, rich info panel population, related movies rail, Continue Watching (5s interval save to localStorage), Watchlist toggle, resume toast
- `admin.html` / `js/admin.js` — Servers & Subtitles repeating-row CRUD fields
- `css/player.css` — server switcher, info panel, genre tags, related movies rail, resume toast styles
- `css/layout.css` — repeating-row admin styles, movie-card__progress-bar

### C2 Deliverables (2026-11-18)
- `localStorage('cinehub_watch_progress')` — save {movieId, currentTime, duration, updatedAt} every 5s
- Resume prompt at open if `currentTime > 10s` and `< 95%`
- Orange progress bar on Continue Watching cards
- `localStorage('cinehub_watchlist')` — heart/+ in player modal, dispatches `cinehub:watchlistchange`
- `js/app.js` — `renderContinueWatchingRail()` and `renderWatchlistRail()` re-render on events

### C3 Deliverables (2026-11-18)
- `server/scripts/convert-to-hls.js` — FFmpeg multi-bitrate HLS transcoder CLI (360p Low Data, 720p HD, 1080p FHD + master.m3u8 generation)
- `Dockerfile` — Node 20 Alpine with native FFmpeg and production optimization
- `docker-compose.yml` — One-command deployment stack (`cinehub-app` on 5000 + `cinehub-mongo` with persistent `./media` and MongoDB volume)
- `.dockerignore` — Production build cleanliness

### C4 Deliverables (2026-11-18)
- `manifest.json` — Web App Manifest configured for standalone mode, `#fb9202` theme color, and high-res icon set
- `sw.js` — Service worker with Stale-While-Revalidate caching for static shell and Network-First for API
- `index.html` & `js/app.js` — Registered service worker and wired dynamic native PWA installation prompt button
- `server/routes/movieRoutes.js` — Fixed auto-seed loop: seeding executes strictly once if `movies.json` does not exist or on explicit `POST /reset`

---

### Phase 4: Production Security, TV Series & Full Overlay Player

| Milestone | Feature | Status |
|-----------|---------|--------|
| D1 | Admin Login Gate (Glassmorphic overlay, `POST /api/v1/admin/verify`, sessionStorage lock) | [x] DONE |
| D2 | TV Series/Episodes schema + Episode selector grid + View counter (`POST /:id/view`) | [x] DONE |
| CSS | Header dead-center vertical alignment fix | [x] DONE |
| CSS | Player modal → centered overlay (`min(96vw,1280px)` × `94dvh`, `border-radius: 16px`) | [x] DONE |

---

### Phase 5: Production Hardening & Offshore Deployment [COMPLETED ✅]

| Milestone | Feature | Status |
|-----------|---------|--------|
| E1 | Lightweight Admin Analytics Strip (`GET /api/v1/movies/stats/summary`, 4-card glass telemetry strip) | [x] DONE |
| E2 | Multi-Featured Hero Carousel (7s auto-advance, low-data pause) & Player Pro Keyboard Shortcuts (Arrows, M, F, OSD) | [x] DONE |
| E3 | Offshore Nginx Reverse Proxy Config (`nginx/cinehub.conf`) & 3-Step VPS Guide (`DEPLOYMENT.md`) | [x] DONE |

**Files created / modified in Phase 5:**
- `server/routes/movieRoutes.js` — `GET /stats/summary` telemetry endpoint
- `admin.html` — 4-card glassmorphic telemetry strip
- `css/admin.css` — `.admin-analytics-strip`, `.analytics-card` styles
- `js/admin.js` — `loadAnalytics()` dynamic telemetry updater
- `index.html` — `#hero-carousel-nav`, `#hero-dots`, `#player-osd`
- `css/layout.css` — `.hero__carousel-nav`, `.hero-nav-btn`, `.hero-dots` styles
- `css/player.css` — `.player-osd` visual badge styles
- `js/app.js` — `setupHeroCarousel()` with dots, prev/next, 7s rotation & Low Data mode respect
- `js/player.js` — Pro keyboard shortcuts (`ArrowLeft/Right`, `ArrowUp/Down`, `KeyM`, `KeyF`) + `showPlayerOsd()`
- `nginx/cinehub.conf` — Offshore VPS reverse proxy configuration
- `DEPLOYMENT.md` — 3-step Docker + Nginx + Certbot offshore VPS deployment guide

---

### Phase 6: Dedicated Movie Page Architecture & Community Features

| Milestone | Feature | Status |
|-----------|---------|--------|
| F1 | Extended Movie Data (Director, Country, Language, Subtitle Credit, Trailer, Downloads), Public Comments API & Admin CMS Repeater | [x] DONE |
| F2 | Dedicated Movie Page (`movie.html`) & Full Feature Re-attachment | [x] DONE |

**Files created / modified in Milestone F1:**
- `server/models/Movie.js` — Extended schema with `director`, `country`, `language`, `subtitleAuthor`, `trailerUrl`, `downloads[]`, `comments[]`
- `server/routes/movieRoutes.js` — `normalizePayload`, `POST /:id/comments` (public), `GET /:id/comments` (public), OMDb/fallback metadata enrichment
- `admin.html` — Extended inputs (Director, Country, Language, Subtitle Credit, Trailer) + Streaming Servers, Subtitles, and Download Links repeaters
- `css/admin.css` — `.form-grid--3`, `.repeating-list`, `.repeating-row`, `.remove-row-btn` styling
- `js/admin.js` — `buildDownloadsUI()`, `addDownloadRow()`, `collectDownloads()`, auto-fetch metadata population & edit/reset wiring

**Files created / modified in Milestone F2:**
- `movie.html` — Full-screen cinematic layout matching Home Page Hero Spotlight, edge-to-edge backdrop, play-on-demand player (no empty black box on load), dark glassmorphic specs, downloads, related rail & comments
- `css/movie-page.css` — Modern dark glassmorphic styling, full-screen hero backdrop overlay, play-on-demand player transition, styled dark inputs (`.form-input`) with `#fb9202` focus glow
- `js/movie-page.js` — Deep-link URL & API fallback lookup (MongoDB ObjectIds, slugs, titles), play-on-demand activation, HLS streaming, multi-server switcher, trailer embed, episode selector, public comments form & submission, Pro keyboard shortcuts + OSD
- `js/catalog.js` — Exported `fetchCatalog` alias, updated `normalizeMovie()` to preserve all extended metadata (director, country, language, subtitleAuthor, downloads, comments, servers, subtitles, etc.)
- `js/app.js` — Updated `initMovieTriggers()` & `cinehub:playmovie` event dispatch to navigate to `movie.html?id=[id]`
- `js/search.js` — Updated `selectMovie()` to navigate to `movie.html?id=[id]`
- `sw.js` — Cached `movie.html`, `css/movie-page.css`, and `js/movie-page.js` for offline mode
- `server/server.js` — Registered `['/movie', '/movie/:id', '/watch/:id']` routes serving `movie.html`

---

### Phase 7: Persistent Floating Player, Zero-Reload Soft Navigation & Movie Page UI Polish [COMPLETED ✅]

| Milestone | Feature | Status |
|-----------|---------|--------|
| G1 | Persistent, Non-Blocking Floating Video Player (Mini PiP, Theatre & Fullscreen modes, gesture seeking, HLS capping) | [x] DONE |
| G2 | Zero-Reload Soft Navigation SPA Router (Home & Movie View switching, state push/pop, 0ms cache) | [x] DONE |
| G3 | Full-Width Cinematic Movie Page Polish (Gutter alignment, dark glassmorphism, responsive specs & comments) | [x] DONE |

**Files created / modified in Phase 7:**
- `index.html` & `movie.html` — Dual view architecture (`#view-home` & `#view-movie`), unified floating player root (`#cinehub-floating-player`)
- `css/player.css` — Floating player styles (`.is-minimized`, `.is-expanded`, `:fullscreen`), gesture indicators, volume & controls
- `css/movie-page.css` — Removed left indentation bug, aligned with `var(--gutter-sm)`, styled specs, episodes, downloads, comments
- `css/style.css` — Form input border fixes
- `js/player.js` — Persistent floating player controller, touch gestures (double-tap seek, scrub), keyboard shortcuts, HLS bitrate capping
- `js/app.js` — Zero-Reload SPA router (`navigateToMovie`, `navigateToHome`), in-memory movie cache, dual view lifecycle
- `js/search.js` — Soft navigation dispatch on search result selection
- `sw.js` — Bumped cache version to v1.2.0; fixed CSS specificity bug where `.floating-player { display: flex; }` was overriding HTML `[hidden]` attribute and preventing close button from hiding the player container.

---

### Phase 8: Visual WYSIWYG Skeleton Movie Editor [COMPLETED ✅]

| Milestone | Feature | Status |
|---|---|---|
| H1 | Streamlined Admin Dashboard (Removed legacy forms, added `+ Import to Movie Catalog` trigger) | [x] DONE |
| H2 | Full-Screen 1:1 Interactive Skeleton Movie Page Replica (Click-to-edit inline text, ghost placeholders, bento grid) | [x] DONE |
| H3 | Media Modals (Backdrop/Poster URL live preview, HLS Stream & Multi-Server/Subtitles configuration) | [x] DONE |
| H4 | Compact Sticky Topbar (Live OMDb/IMDb auto-fetch, quick try chips, Content Type/Section toggles, Publish validation) | [x] DONE |

**Files created / modified in Phase 8:**
- `admin.html` — Linked `css/movie-page.css`, removed bulky form & card preview, added `+ Import to Movie Catalog` button, inserted `#skeleton-editor-overlay`, `#editor-stream-modal`, and `#editor-url-modal`
- `css/admin.css` — Added styles for `.admin-btn-import`, `.skeleton-editor-overlay`, `.editor-topbar`, `.skeleton-editable`, `.skeleton-ghost-text`, `.skeleton-inline-input`, `.editor-poster-zone`, `.editor-backdrop-hint`, `.editor-tag-chip`, `.editor-modal`
- `js/admin.js` — Visual WYSIWYG Skeleton Editor controller, click-to-edit inline editing, URL and Stream modals, Auto-Fetch live binding, and Publish/Save catalog dispatch
- `project_state.md` — Updated blueprint and roadmap

---

### Phase 9: Rich Metadata (Dual TMDB + OMDb API), Smart Recommendations & Auto People Database [COMPLETED ✅]

| Milestone | Feature | Status |
|---|---|---|
| G1 | Backend & Data Layer (Dual TMDB + OMDb API, Extended Metadata Schema & People Database) | [x] DONE |
| G2 | Frontend Integration (People Search, Filmography Profiles & Smart Recommendations Rail) | [x] DONE |

**Files created / modified in Milestone G1:**
- `server/models/Movie.js` — Added extended metadata fields (`originalTitle`, `releaseDate`, `certification`, `imdbVotes`, `writers`, `producers`, `keywords`, `similarTitles`) and mixed `cast` support
- `server/models/Person.js` — Created People data model with roles, profileUrl, and linked catalog filmography
- `server/services/peopleService.js` — Hybrid People service (MongoDB + `people.json`), auto-extraction of cast/directors/writers/producers, search, and profile lookup
- `server/services/metadataService.js` — Dual-API engine integrating TMDB v3 (posters, backdrops, trailers, cast photos, keywords, similar movies) and OMDb (IMDb ratings and votes)
- `server/routes/peopleRoutes.js` — Public endpoints `GET /api/v1/people` and `GET /api/v1/people/:id`, plus admin sync trigger
- `server/routes/movieRoutes.js` — Wired dual-API lookup to `/lookup/:query`, updated `normalizePayload()`, hooked people auto-extraction to movie creation/updates/reset
- `server/server.js` — Mounted `/api/v1/people` route
- `server/.env.example` — Documented `TMDB_API_KEY` and `OMDB_API_KEY`
- `js/catalog.js` — Added Phase 9 extended fields to `normalizeMovie()`
- `project_state.md` — Updated roadmap and progress log

**Files created / modified in Milestone G2:**
- `server/services/metadataService.js` — Added `fetchTvMazeMetadata()` for public keyless TV series enrichment; improved TMDB TV parsing for country, creators, runtime, and trailers
- `server/routes/movieRoutes.js` — Connected TVMaze fallback for TV series (e.g. "Arrow"), added curated TV series entries to `METADATA_DICTIONARY`, and fixed cast array object-stringification in `normalizePayload()`
- `server/services/peopleService.js` — Hardened against `[object Object]` name pollution and cleaned legacy records
- `index.html` & `movie.html` — Added Certification and IMDb Vote badges, Original Title container, Writers/Producers/Release Date specs items, and dedicated `<div id="view-person" class="spa-view" hidden>`
- `js/admin.js` — Full field mapping in `doAutoFetch()` (backdropUrl, trailerUrl, originalTitle, releaseDate, certification, imdbVotes, writers, producers, keywords, similarTitles, contentType), and fixed `renderEditorCast()` to properly display name, character, photo and deletion without `[object Object]`
- `js/app.js` & `js/movie-page.js` — Rendered rich metadata (certification, vote counts, original titles, writers, producers, release dates), clickable cast chips with photos & character names, Smart Hybrid Recommendations engine (`getSmartRecommendations()`), and dedicated Person Profile view router (`navigateToPerson()`)
- `js/search.js` — Upgraded Smart Search with concurrent People search API queries, rendering distinct People and Movie sections in the dropdown with photo, role, and zero-reload navigation
- `css/movie-page.css` & `css/layout.css` — Styled Person Profile Hero, filmography grid, cast chips, and search people dropdown items with low-data mode support





---

### Phase 10: Search & Cast Photo Fixes, Admin People Manager, WebP Image Optimizer (Cloudflare R2 + Local Fallback) & Home Page People Discovery [COMPLETED ✅]

| Milestone | Feature | Status |
|---|---|---|
| J1 | TV Series Search & Live Indexing Fix (Dynamic `getActiveCatalog()` sync & object-safe Fuse tokenization) | [x] DONE |
| J2 | Cast Photo Resolution & Fallback Resilience (Clean TVMaze CDN URLs & graceful inline avatar fallbacks) | [x] DONE |
| J3 | Admin CMS People Manager & Field Editor (Role, Country, Language, Industry tags & live metadata editing) | [x] DONE |
| J4 | Admin WebP Image Optimizer & Re-hoster (Sharp WebP compression with Cloudflare R2 + local `/uploads/` fallback) | [x] DONE |
| J5 | Home Page People Discovery Rail & Full People Directory SPA View (Zero-reload Soft Navigation) | [x] DONE |

**Files created / modified in Phase 10:**
- `server/services/imageService.js` — Built WebP compression pipeline with `sharp`, category-aware sizing (`person`, `poster`, `backdrop`), Cloudflare R2 upload via `@aws-sdk/client-s3`, and local `server/uploads/` fallback
- `server/routes/imageRoutes.js` — Created protected admin endpoint `POST /api/v1/images/optimize-rehost` with automatic database updating across people and movies
- `server/server.js` — Mounted `imageRoutes` and static `/uploads` serving
- `server/.env.example` — Documented Cloudflare R2 environment variables (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_DOMAIN`)
- `server/models/Person.js` & `server/services/peopleService.js` — Added `country`, `language`, `industry`, `bio` fields, automated industry inference, enhanced search/filtering, and `updatePerson()`
- `server/routes/peopleRoutes.js` — Added `PUT /api/v1/people/:id` admin update route and multi-field query parameters
- `server/routes/movieRoutes.js` & `server/data/movies.json` — Fixed Arrow, Game of Thrones, Interstellar, and Top Gun with verified high-res actor photos
- `js/search.js` — Fixed search race condition by reading `getActiveCatalog()` dynamically, updated `FUSE_OPTIONS` keys, and prevented `c.toLowerCase()` TypeError on object cast items
- `js/app.js` & `js/movie-page.js` — Rendered `onerror` avatar fallbacks for cast chips and person profiles, built `initPeopleDiscoveryRail()`, `navigateToPeopleDirectory()`, and soft navigation state routing
- `admin.html`, `js/admin.js` & `css/admin.css` — Added Admin Navigation Tabs Bar, People Manager section with filtering/sorting, `#admin-person-modal` editor, and WebP optimizer buttons for people and movie media
- `index.html` & `movie.html` — Added "Find Your Favorite Person" home rail and `#view-people-directory` SPA view
- `css/layout.css` — Styled People discovery cards, horizontal carousel, directory header, controls, and responsive grid

---

### Phase 10 Post-Verification: YouTube Trailer Playback, Specs & Audio Text Wrapping & GPU Compositor Scroll Fix [COMPLETED ✅]

| Fix | Component | Status |
|---|---|---|
| 1 | YouTube Trailer Playback & Controls Bar Toggling (Fix "refused to connect" embed URLs and hide custom HLS bar) | [x] DONE |
| 2 | Specs & Audio Bento Card Text Wrapping (Prevent text overflow on long writers/directors/producers lists) | [x] DONE |
| 3 | GPU Compositor Scroll Rasterization Glitch Elimination (`transform: translateZ(0)`, `contain: paint`, opaque base) | [x] DONE |

**Files created / modified in this update:**
- `js/player.js` — Added `extractYouTubeId()` (handles all YouTube URL variants & raw IDs) and `getYouTubeEmbedUrl()`. In `playTrailer()`, activates `.is-trailer`, sets `allow` permissions on iframe, and hides `.floating-player__controls`. In `playMovieStream()` and `closeFloatingPlayer()`, cleanly restores the custom HLS control bar and removes `.is-trailer`. Added trailer guard in `setupKeyboardShortcuts()`.
- `css/player.css` — Added `.floating-player.is-trailer .floating-player__controls { display: none !important; }` and hid stream badge/server picker during trailer playback.
- `js/movie-page.js` — Upgraded `setupTrailer()` with robust YouTube embed extraction and permissions.
- `css/movie-page.css` — Updated `.movie-specs-table`, `.spec-item`, `.spec-val`, and `.clickable-person` with `min-width: 0; white-space: normal; overflow-wrap: anywhere; word-break: break-word;` and responsive mobile grid. Applied `transform: translateZ(0); -webkit-transform: translateZ(0); backface-visibility: hidden; contain: paint;` to `.bento-card`, `.episode-panel`, `.downloads-panel`, `.related-panel`, `.comments-panel`, `.person-hero-card`, and `.person-filmography-section`.
- `css/glassmorphism.css` — Added hardware layer promotion (`transform: translateZ(0); contain: paint; backface-visibility: hidden;`) to `.glass-panel` and low-data mode resets.
- `index.html` & `movie.html` — Added standard `allow` permissions to `#floating-trailer-iframe`.
- `server/data/movies.json` — Populated verified official YouTube trailer URLs for all 13 titles.
- `server/services/metadataService.js` & `server/routes/movieRoutes.js` — Removed un-embeddable YouTube search query fallback URLs.
- `project_state.md` — Updated progress log and architectural blueprint.

---

### Phase 10 Post-Verification Part 2: Person Filmography Year Grouping, Home People Discovery Rail & Data Saver Image Quality [COMPLETED ✅]

| Fix | Component | Status |
|---|---|---|
| 1 | Person Profile Filmography Card Sizing & Chronological Year Grouping (Compact grid + newest year section headers) | [x] DONE |
| 2 | Home Page "Find Your Favorite Person" Rail & Explore All People Navigation (Filter pills + carousel + offline fallback) | [x] DONE |
| 3 | Unified Data Saver Image Quality Logic (High-res widescreen 1200px backdrops when OFF, compressed low-res when ON) | [x] DONE |
| 4 | Catalog High-Resolution Widescreen Backdrop Coverage (Populated 1200px backdrops for all 10 core titles in `MOVIES_CATALOG`) | [x] DONE |

**Files created / modified in this update:**
- `css/movie-page.css` — Styled `.filmography-years-container`, `.filmography-year-group`, `.filmography-year-header`, `.filmography-year-pill`, and `.movies-grid` (compact responsive grid matching Home Page 2:3 card dimensions and eliminating full-width stretched card glitches).
- `js/app.js` — Grouped `matchedMovies` by Release Year (descending) with clean pill headers in `navigateToPerson()`. Added `getFallbackPeople()` catalog extractor so "Find Your Favorite Person" and People Directory display immediately even if the backend is offline. Aligned hero spotlight backdrops with `data-src-normal` and `data-src-low` and wired real-time `cinehub:datamodechange` backdrop updates.
- `js/movie-page.js` — Added chronological year grouping to `navigateToPerson()`, synchronized `setupHero()` with consistent `data-src-normal`/`data-src-low` backdrop quality logic, and listened to data mode change events.
- `js/catalog.js` — Populated high-resolution widescreen 1200px `backdropUrl`s for Spider-Man, Blade Runner 2049, Interstellar, John Wick 4, The Batman, Mad Max: Fury Road, Inception, and Top Gun: Maverick.
- `movie.html` — Added the missing `#people-discovery-section` into `#view-home` so returning to Home from `movie.html` displays the people discovery rail identically to `index.html`.
- `project_state.md` — Updated Section 6 progress log and maintained `Last Updated: 2026-11-24`.

---

### Phase 10 Post-Verification Part 3: People Discovery Polish, Modern Horizontal Scrolling, Data Saver Image Resolution, Navbar/Breadcrumbs & Draggable Floating Mini-Player [COMPLETED ✅]

| Upgrade | Component | Status |
|---|---|---|
| 1 | People Discovery Polish & Alignment (Resized "Explore All People" button to 34px pill, aligned left/right padding with 1rem gutters, and resolved card hover clipping) | [x] DONE |
| 2 | Modern Horizontal Scrolling Everywhere (Native scrollbars cleanly stripped across all rails; added click-and-drag scrolling with threshold and silky edge-hover auto-scrolling) | [x] DONE |
| 3 | Data Saver Image Resolution & Ratio Consistency (Preserved 16:9 for backdrops and 2:3 for posters; dynamic swapping via `data-src-normal`/`data-src-low` across all cards, zero zooming or stretching) | [x] DONE |
| 4 | Top Navbar, Breadcrumbs & Brand Logo (Navbar updated to `Films`, `TV Series`, `People`; interactive breadcrumb links for category and title; logo click resets filters and scrolls smoothly to top) | [x] DONE |
| 5 | Draggable Floating Mini-Player (Pointer-events dragging clamped within viewport boundaries `[8px, max]`; preserves 100% clickability on all internal buttons/controls; smooth theatre/mini reset) | [x] DONE |

**Files created / modified in this update:**
- `index.html` & `movie.html` — Updated Top Navbar to `Films` (`#nav-films-btn`), `TV Series` (`#nav-series-btn`), `People` (`#nav-people-btn`); brand logo to `#header-brand-logo` linking to `index.html`; `#explore-all-people-btn` with `.btn--sm.explore-people-btn`; and converted breadcrumb category and title spans into interactive `<a>` links.
- `css/layout.css` — Styled `.btn--sm`, `.explore-people-btn`, and `#explore-all-people-btn` with 34px height and glassmorphic pill radius; added `padding: 6px 1rem 14px 1rem` to `.people-filter-pills` and `.people-carousel` with top/bottom buffers to prevent card hover clipping; globally stripped horizontal scrollbars with `scrollbar-width: none !important` and `::-webkit-scrollbar { display: none !important }`; styled `.is-rail-dragging`.
- `css/movie-page.css` — Stripped scrollbars on `.related-rail-scroll` and `.season-tabs`; added smooth horizontal scrolling and breadcrumb hover styles.
- `css/player.css` — Added `touch-action: none; cursor: grab;` on `.floating-player.is-minimized` and header; added `.is-dragging` styles with `cursor: grabbing !important; transition: none !important;`.
- `js/catalog.js` — Added exported `getLowResBackdrop(url)` (generates 600px 16:9 backdrops without swapping to portrait) and `getLowResPoster(normalUrl, lowUrl)` (generates 180px 2:3 posters); integrated both into `normalizeMovie()`.
- `js/player.js` — Implemented pointer-event free dragging in `setupDraggableMiniPlayer(root)` clamped within screen boundaries; non-drag primary control click passthrough; inline style cleanup on theatre expansion and player close; synchronized with `cinehub:datamodechange`.
- `js/app.js` — Wired `Films`, `TV Series`, and `People` navbar filters; wired CINEHUB brand logo reset and scroll-to-top; wired interactive breadcrumb clicks; added `data-src-normal` and `data-src-low` attributes to all cards in `buildMovieCard`; updated hero backdrop low-data mode to use `getLowResBackdrop`; implemented reusable `enableModernRailScrolling(rail)` with drag threshold and edge-hover loop across all rails.
- `js/movie-page.js` — Synchronized `renderMovieDetails` and `renderRelatedMovies` with `getLowResBackdrop` and `getLowResPoster`; wired top navbar links, brand logo, and breadcrumb navigation; enabled modern rail scrolling on all rails.
- `project_state.md` — Logged Part 3 upgrades in Section 6 and updated documentation.

---

### Phase 10 Post-Verification Part 4: Home Low-Data Resolution, People Card Hover, Jerky Rail Fix, Admin People Photo Management, Spotlight Focal Slider, Search Cleanups & Orphan Purge [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Fix Home Page Low-Data Mode Image Resolution (Downscaled 150px/180px WebP for cards and 600px 16:9 for backdrops, preserved aspect ratios, instant dynamic swapping via `applyDataModeToImages` without reload) | [x] DONE |
| 2 | Restore People Card Hover Effect Without Clipping (Restored `translateY(-8px) scale(1.02)` and box shadow lift; fixed stray CSS closing brace; added `padding-block: 16px 24px; padding-inline: 1rem;` buffer) | [x] DONE |
| 3 | Fix Jerky Movie Card Scrolling & Missing Edge-Hover Auto-Scroll (Removed `scroll-snap-type: x mandatory` and `scroll-snap-align: start`; enabled smooth click-and-drag and edge-hover scrolling across all movie/series rails matching People rail) | [x] DONE |
| 4 | Admin Panel — Edit/Replace Any Person's Profile Picture (Added photo status filter dropdown `All Photos`, `Missing Photo Only`, `With Photo Only`; added `⚠ Missing Photo` tag; quick `📷 Photo` edit button; live avatar preview & WebP optimization) | [x] DONE |
| 5 | Manual Spotlight Banner Focal Point / Image Position Control (Added vertical position slider `0%` to `100%` and preset buttons in Hero Backdrop URL modal; saved `backdropPosition` in DB and applied to Spotlight Banner & Movie Details Hero) | [x] DONE |
| 6 | Remove Duplicate Close (`×`) Button in Search Bar (Disabled browser native `::-webkit-search-cancel-button` so only the custom glass SVG clear button renders) | [x] DONE |
| 7 | Analyze & Fix Orphaned Database Records on Movie Deletion (Implemented `removeMovieFromPeople` and `cleanupOrphanedPeople`; automatically purges people with 0 remaining titles on movie deletion; swept and purged 5 stale orphaned records including Arthur C. Clarke) | [x] DONE |
| 8 | Fix Search Results Hidden Behind Spotlight Banner When Data Saver is OFF (Scoped `.glass-panel { contain: paint; }` to exclude `.header` and `.search-dropdown`, preventing paint clipping and fixing z-index stacking context over Spotlight banner) | [x] DONE |

**Files created / modified in this update:**
- `css/layout.css` — Removed duplicate search cancel button (`::-webkit-search-cancel-button { display: none !important; }`); set `.header { z-index: 1000; contain: none !important; }` and `.search-dropdown { z-index: 99999 !important; }`; removed jerky snap from `.movie-carousel` and `.movie-card`; fixed `.person-discovery-card` syntax error and added `padding-block: 16px 24px` buffer.
- `css/glassmorphism.css` — Scoped `.glass-panel:not(.header):not(.search-dropdown) { contain: paint; }` so dropdown overflows aren't clipped by GPU layer boundary when Data Saver is OFF.
- `css/admin.css` — Added styles for `.badge-missing-photo`, `.admin-btn-xs`, `.admin-slider`, and `.url-modal-focal-section`.
- `admin.html` — Added `#people-photo-select` dropdown in People Manager toolbar; added `#url-modal-focal-section` with focal slider and preset buttons to Hero Backdrop URL modal.
- `js/catalog.js` — Enhanced `getLowResBackdrop` and `getLowResPoster` to downscale TVMaze, IMDb, and TMDB URLs to genuine lightweight variants; added `backdropPosition: raw.backdropPosition || 'center 20%'`.
- `index.html` & `movie.html` — Added `data-src-normal` and `data-src-low` attributes to initial `#hero-backdrop-img` markup.
- `js/app.js` — Synchronized `enableModernRailScrolling` to use viewport client coordinates (`e.clientX`) and `scrollBehavior = 'auto'` during drag/hover; applied `movie.backdropPosition` to Spotlight Banner; invoked `applyDataModeToImages(document)` on initial load.
- `js/movie-page.js` — Applied `movie.backdropPosition` to hero backdrop; aligned `enableModernRailScrolling` with drag threshold and auto-scroller.
- `js/admin.js` — Added focal point slider & presets to backdrop URL modal; applied `currentEditingMovie.backdropPosition` to visual editor backdrop preview and save payload; added photo filter query to `loadPeople()`; rendered `⚠ Missing Photo` badges and `📷 Photo` quick action button in `renderPeopleTable()`.
- `server/models/Movie.js` — Added `backdropPosition: { type: String, default: 'center 20%' }`.
- `server/services/peopleService.js` — Added `photo` filter support and raised query limit to 1000 in `searchPeople`; implemented `removeMovieFromPeople(movieIdOrSlug)` and `cleanupOrphanedPeople()`.
- `server/routes/peopleRoutes.js` — Handled `photo` query param in `GET /api/v1/people`.
- `server/routes/movieRoutes.js` — Integrated `removeMovieFromPeople` on movie deletion and `cleanupOrphanedPeople` on catalog clear.
- `server/server.js` — Ran `cleanupOrphanedPeople()` on server boot.
- `server/data/movies.json` — Updated low-res poster URLs to lightweight variants and added default `backdropPosition: "center 20%"`.
- `server/data/people.json` — Purged 5 stale orphaned records (including Arthur C. Clarke) and stripped references to non-existent movies.
- `project_state.md` — Logged Part 4 progress and verified all 8 requirements.

---

### Phase 10 Post-Verification Part 5: Header/Footer Brand Refresh, Navbar Filter Reset & Viewport Vertical Edge-Hover Auto-Scroll [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Header Logo Refresh & Top Navbar Filter Reset (Logo navigates to Home from other views, clears `Films`/`TV Series` filter when active, and triggers `window.location.reload()` when already on the unfiltered Home Page; clicking empty space on top navbar bar clears active `Films`/`TV Series` filter without interfering with Search, Data Saver, or nav links) | [x] DONE |
| 2 | Clickable Footer `CINEHUB` Logo + Name (Converted `.footer__logo` across [index.html](file:///c:/Users/RaMoVEd/Nimantha_Shyamin/GitHub/Cinehub%20Website/index.html) and [movie.html](file:///c:/Users/RaMoVEd/Nimantha_Shyamin/GitHub/Cinehub%20Website/movie.html) into accessible anchor `#footer-brand-logo` with pointer cursor and hover styling, sharing identical navigation/filter-reset/refresh behavior) | [x] DONE |
| 3 | Vertical Edge-Hover Auto-Scroll for Whole Website (Implemented `enableVerticalEdgeAutoScroll()` in [app.js](file:///c:/Users/RaMoVEd/Nimantha_Shyamin/GitHub/Cinehub%20Website/js/app.js) and [movie-page.js](file:///c:/Users/RaMoVEd/Nimantha_Shyamin/GitHub/Cinehub%20Website/js/movie-page.js) for top 56px / bottom 64px viewport zones with RAF instant scrolling and smart UX safeguards for interactive elements, open modals, search dropdown, floating video player, dragging, and pointer exit) | [x] DONE |

**Files created / modified in this update:**
- `index.html` & `movie.html` — Converted `.footer__logo` into clickable `<a href="index.html" class="footer__logo" id="footer-brand-logo" aria-label="Cinehub Home">`.
- `css/layout.css` — Styled `.footer__logo` with `cursor: pointer`, `align-self: flex-start`, `width: fit-content`, `text-decoration: none`, and hover scale/accent feedback.
- `js/app.js` — Added `activeContentType`, `isHomeViewActive()`, `isContentFiltered()`, `handleBrandNavigation()`, header bar empty-space filter reset on `#main-header`, `enableVerticalEdgeAutoScroll()` with full UX safeguards, and `?type=` query parameter handling; aligned `applyContentTypeFilter('all')` Action rail restoration.
- `js/movie-page.js` — Wired `#footer-brand-logo, .footer__logo`, updated `Films`/`TV Series` fallback links with `?type=`, and added vertical edge-hover auto-scrolling.
- `project_state.md` — Logged Part 5 upgrades in Section 6 and updated `Last Updated` to `2026-11-25`.

---

### Phase 10 Post-Verification Part 6: Admin Backdrop Drag-Reposition & Persistence, Lightweight Glass Modals, Admin History State & Navbar Watchlist Popup [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Spotlight Banner Position Persistence + Drag-to-Reposition (`Save` Button) (Added `backdropPosition` to `normalizePayload` & `buildCuratedSeedDocs` in `movieRoutes.js`; renamed `Set URL` to `Save` in `admin.html`; added direct pointer/touch drag-to-reposition inside Hero Backdrop preview + immediate PUT persistence when editing existing catalog entries) | [x] DONE |
| 2 | Cleaner Admin Popup Modals (No Heavy Blackout & Click-Outside Close) (Updated `::backdrop` across `#editor-url-modal`, `#editor-stream-modal`, `#admin-person-modal`, and `#confirm-dialog` to lightweight translucent blur; added drag-safe `bindDialogBackdropClose` click-outside dismissal + Escape cancel reverting unsaved backdrop focal edits) | [x] DONE |
| 3 | Fix Admin Editor Browser Back & Refresh Navigation (Added `pushState`/`replaceState` `?edit=` & `?tab=` routing, `popstate` closing Visual Editor cleanly back to Dashboard, `restoreAdminRouteFromUrl()` on refresh, `/admin` Express route in `server.js`, and SW bypass for admin routes in `sw.js`) | [x] DONE |
| 4 | Navbar Watchlist Heart Icon & Popup (Added `#nav-watchlist-btn` with badge count next to Data Saver in `index.html` & `movie.html`; styled glassmorphic `#watchlist-popover` in `layout.css` & `glassmorphism.css`; wired soft-navigation item open, remove button with `stopPropagation`, and outside-click close in `app.js`) | [x] DONE |

**Files created / modified in this update:**
- `server/routes/movieRoutes.js` — Added `backdropPosition` preservation to `normalizePayload()` and `buildCuratedSeedDocs()` so saved positions persist across reloads in both MongoDB and JSON store.
- `server/server.js` — Added direct `/admin` and `/admin/` routes serving `admin.html` before SPA `*` fallback.
- `sw.js` — Bumped `CACHE_VERSION` to `cinehub-v1.5.0` and bypassed Admin CMS paths in service worker fetch interception.
- `admin.html` — Renamed `#url-modal-save` to `Save`, added `#url-modal-drag-hint` inside `#url-modal-preview`, and refined focal slider to `step="1"`.
- `css/admin.css` — Lightened modal `::backdrop` opacity/blur for glassmorphic floating feel without heavy blackout; styled `.url-modal-preview.is-backdrop-preview` and `.url-modal-drag-hint`.
- `js/admin.js` — Implemented mouse/touch drag-to-reposition in `openUrlModal()`, instant backdrop persistence on existing titles, `bindDialogBackdropClose()` across all modals, and `?edit=` / `?tab=` history state + `popstate` + refresh restoration.
- `index.html` & `movie.html` — Added `#watchlist-nav-wrap`, `#nav-watchlist-btn`, `#nav-watchlist-badge`, and `#watchlist-popover` next to Data Saver toggle.
- `css/glassmorphism.css` & `css/layout.css` — Excluded `.watchlist-popover` from `contain: paint;` and styled navbar heart button, badge, and glassmorphic watchlist popover.
- `js/app.js` — Implemented `renderWatchlistNavbar()`, `initWatchlistNavbar()`, `findWatchlistMovie()`, reactive `cinehub:watchlistchange` syncing, and vertical edge-scroll safeguard exclusions for the watchlist popup.
- `project_state.md` — Logged Part 6 upgrades in Section 6 with `Last Updated: 2026-11-25`.

---

### Phase 10 Post-Verification Part 7: Modal Ghost Box Fix, Backdrop Horizontal Flip, Persistence Verification & YouTube Error 153 Fix [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Fix Ghosting Box Behind Hero Backdrop Modal (Removed conflicting `.glass-dialog` class and `640px` vs `460px` width mismatch between `<dialog id="editor-url-modal">` and `.editor-modal__content--sm`; cleared `<dialog>` backdrop-filter/box-shadow overrides in `css/admin.css` & `admin.html`) | [x] DONE |
| 2 | Hero Backdrop Modal Polish & Horizontal Flip (Removed 5 vertical preset buttons; sized `#url-modal-optimize-btn` (`Optimize & Re-host`) to single line aligned with `Cancel` and `Save`; added top-right `#url-modal-flip-btn` inside preview saving `backdropFlip` state and rendering `scaleX(-1)` across Visual Editor, Spotlight Banner & Movie Hero) | [x] DONE |
| 3 | Backdrop Position & Flip Persistence Verified End-to-End (Added `backdropFlip` to `Movie.js`, `movieRoutes.js`, `catalog.js`, and `admin.js`; restarted live Express server to load updated `normalizePayload()` and `MovieSchema`; verified `PUT` + `GET` round-trip persistence) | [x] DONE |
| 4 | Fix YouTube Trailer Error 153 (Configured Helmet `referrerPolicy: { policy: 'strict-origin-when-cross-origin' }` in `server.js`, added `referrerpolicy="strict-origin-when-cross-origin"` to `#floating-trailer-iframe`, and simplified embed URL in `player.js` & `movie-page.js`) | [x] DONE |

**Files created / modified in this update:**
- `server/models/Movie.js` — Added `backdropFlip: { type: Boolean, default: false }` field to `MovieSchema`.
- `server/routes/movieRoutes.js` — Preserved `backdropFlip` alongside `backdropPosition` in `normalizePayload()` and `buildCuratedSeedDocs()`.
- `server/server.js` — Configured Helmet with `referrerPolicy: { policy: 'strict-origin-when-cross-origin' }` and `crossOriginEmbedderPolicy: false` so YouTube embeds receive the required `Referer`.
- `admin.html` — Removed `.glass-dialog` overhang classes, removed vertical preset buttons, added `#url-modal-flip-btn` in preview top-right corner, and added `.url-modal-opt-btn`.
- `css/admin.css` — Removed `<dialog>` outer shadow/blur and matched `#editor-url-modal` (`500px`) to `.editor-modal__content--sm` to eliminate the ghost box; styled `.url-modal-flip-btn` and single-row `.url-modal-opt-btn`.
- `js/admin.js` — Wired `#url-modal-flip-btn` mirror toggle with Cancel revert, immediate PUT persistence for `{ backdropUrl, backdropPosition, backdropFlip }`, and removed preset button handlers.
- `js/catalog.js`, `js/app.js` & `js/movie-page.js` — Added `backdropFlip` normalization and `scaleX(-1)` transform rendering on Spotlight Banner & Movie Details Hero; updated trailer embed URL.
- `index.html`, `movie.html` & `js/player.js` — Added `referrerpolicy="strict-origin-when-cross-origin"` to `#floating-trailer-iframe` and clean `https://www.youtube.com/embed/...` URL generation to resolve YouTube Error 153.
- `project_state.md` — Logged Part 7 fixes in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 8: Compact Modal Overflow Fix, Global Hidden Scrollbars, Admin Edge Auto-Scroll & Horizontal Drag Inertia Physics [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Fix Unnecessary Scrollbars Inside Small Modals (Adjusted `.editor-modal__content`, `.editor-modal__content--sm`, `.editor-modal__body`, and preview sizing in `css/admin.css` & `admin.html` so compact popups like Hero Backdrop URL fit cleanly without unnecessary vertical scrollbars) | [x] DONE |
| 2 | Hide Native Scrollbars Globally Across ALL Pages (Added universal `scrollbar-width: none !important`, `-ms-overflow-style: none !important`, and `::-webkit-scrollbar { width: 0; height: 0; display: none; }` rules in `css/style.css` across Home, Movie Details, People Directory, Admin CMS, Visual Editor, and modals while keeping wheel/trackpad/touch scrolling intact) | [x] DONE |
| 3 | Enable Vertical Edge-Hover Auto-Scroll Everywhere Including Admin CMS (Added `enableAdminVerticalEdgeAutoScroll()` in `js/admin.js` handling both window scrolling on Admin Dashboard / People Manager and `#skeleton-editor-overlay` scrolling inside Visual Editor, with full interactive/login/modal/drag UX safeguards) | [x] DONE |
| 4 | Add Smooth Momentum / Inertia Physics to PC Horizontal Drag-Scrolling (Upgraded `enableModernRailScrolling()` in `js/app.js` and `js/movie-page.js` with velocity sampling, exponential friction glide via `requestAnimationFrame`, boundary clamping, window `mouseup` capture, and wheel/mousedown interruption) | [x] DONE |

**Files created / modified in this update:**
- `css/style.css` — Hidden native scrollbars globally across `html`, `body`, and all scrollable elements across every page while preserving full scroll behavior.
- `css/admin.css` & `admin.html` — Removed tight body height caps on compact modals (`.editor-modal__content--sm`) and tightened preview/focal spacing so small popups render cleanly without scrollbars.
- `js/admin.js` — Implemented `enableAdminVerticalEdgeAutoScroll()` covering Dashboard, People Manager, and `#skeleton-editor-overlay` Visual Editor with interactive, modal, login, and drag safeguards.
- `js/app.js` & `js/movie-page.js` — Added velocity tracking and frame-rate-independent momentum/inertia glide physics to `enableModernRailScrolling()` across all horizontal rails.
- `project_state.md` — Logged Part 8 upgrades in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 9: 2x Edge-Hover Auto-Scroll Zones & 6-Category Movie Taxonomy Filter System [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Double (2x) Edge-Hover Auto-Scroll Zones Globally (Expanded vertical top/bottom trigger zones to `112px`/`128px` across `js/app.js`, `js/movie-page.js`, and `js/admin.js`, and doubled horizontal left/right rail trigger zones to `Math.min(160, rect.width * 0.3)` while keeping interactive/popover/modal safeguards intact) | [x] DONE |
| 2 | 6-Category Movie Taxonomy Engine & Auto-Backfill (Created shared `js/taxonomy.js` defining the 21 Official Story Genres, Format & Medium, Film Industry & Origin, Audience Age Rating, Production Scale & Distribution, and Sub-Genres & Micro-Tags; extended `Movie.js`, `metadataService.js`, `movieRoutes.js`, `catalog.js`, and `server.js` startup `backfillCatalogTaxonomy()`) | [x] DONE |
| 3 | Compact Glassmorphic Multi-Filter Popover (Home + Admin) & Editor Taxonomy Controls (Added sleek `Filters` toggle button with active count badge and 6-dropdown popover inside `index.html`, `movie.html`, and `admin.html`, plus `editor-taxonomy-panel` with `✨ Auto-Infer Categories` in Admin Visual Editor) | [x] DONE |

**Files created / modified in this update:**
- `js/taxonomy.js` — Created shared ES module housing all 6 taxonomy category lists, rule-based `inferMovieTaxonomy()` classifier, and `matchesTaxonomyFilters()` matcher for both Node backend and browser frontend.
- `server/models/Movie.js`, `server/services/metadataService.js`, `server/routes/movieRoutes.js` & `server/server.js` — Added `formatMedium`, `filmIndustry`, `audienceRating`, `productionScale`, and `subGenres` schema fields, auto-fetch inference, payload preservation, and startup catalog taxonomy backfill.
- `js/catalog.js` — Applied `inferMovieTaxonomy(..., { preserveManual: true })` inside `normalizeMovie()` for offline/fallback parity.
- `index.html`, `movie.html` & `admin.html` — Added compact `#home-filters-wrap` / `#admin-filters-wrap` toggle buttons, badge counters, and `#home-filters-popover` / `#admin-filters-popover` 6-category menus, plus `#editor-taxonomy-panel` in Admin Visual Editor.
- `css/glassmorphism.css`, `css/layout.css` & `css/admin.css` — Excluded `.filters-popover` from `contain: paint`, styled `.filters-toggle-btn`, `.filters-badge`, `.filters-popover`, and `.taxonomy-editor-grid` / `.taxonomy-chip-btn`.
- `js/app.js`, `js/movie-page.js` & `js/admin.js` — Doubled vertical/horizontal edge-hover auto-scroll zones and wired Home & Admin 6-category filter popovers plus Visual Editor manual/auto taxonomy controls.
- `project_state.md` — Logged Part 9 upgrades in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 10: Home Watchlist Rail Removal, People Manager `escapeHtml` Fix & Futuristic Glass Inputs / Selects [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Remove Redundant "My Watchlist" Rail from Home Page (Removed `#watchlist-section` & `#watchlist-rail` from `index.html` & `movie.html` and cleaned up `renderWatchlistRail()` references in `js/app.js`, keeping the top navbar Watchlist Heart (`♥`) popup and "Add to Watchlist" state intact) | [x] DONE |
| 2 | Fix Admin People Manager Load Failure (`escapeHtml is not defined`) (Implemented `escapeHtml()` helper in `js/admin.js` DOM helpers so `renderPeopleTable()` safely renders person names, roles, industries, countries, languages, and linked titles without errors) | [x] DONE |
| 3 | Futuristic Dark Glassmorphic Inputs & Custom Dropdown Selects Globally (Created shared `js/glass-select.js` enhancer transparently replacing native OS `<select>` popups across Home filters, People Directory, Admin Catalog/People/Editor/Modals, and Floating Player with pill/rounded dark glass triggers & orange-accented `.glass-select__menu` popovers; upgraded `.directory-search-input`, `.admin-filter-input`, `.admin-input`, and `.admin-textarea` with rounded dark glass styling and `#fb9202` focus glow in `css/glassmorphism.css`, `css/layout.css`, and `css/admin.css`) | [x] DONE |

**Files created / modified in this update:**
- `js/glass-select.js` — Created pure ES6 module wrapping `<select>` controls into synchronized, accessible dark glassmorphic dropdowns with top-layer dialog awareness, `MutationObserver` option sync, and programmatic `.value` setter preservation.
- `index.html` & `movie.html` — Removed the redundant `#watchlist-section` ("My Watchlist") Home Page rail while preserving the navbar Watchlist Heart popup.
- `css/glassmorphism.css`, `css/layout.css` & `css/admin.css` — Unified futuristic dark glass search/form inputs (`border-radius: 14px` / pill search bars) with `#fb9202` focus glow and styled `.glass-select__trigger`, `.glass-select__menu`, and `.glass-select__option` (including Low-Data fallback).
- `js/app.js`, `js/movie-page.js` & `js/admin.js` — Removed `renderWatchlistRail()`, added `escapeHtml()` in `js/admin.js`, wired `enhanceAllGlassSelects()`, updated popover click-outside guards, and excluded `.glass-select__menu` from vertical edge-hover scroll triggers.
- `project_state.md` — Logged Part 10 upgrades in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 11: Comment Validation, Clickable IMDb Explorer Popup, Filters Repositioning & Hybrid Trending Engine [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Community Discussion Form Validation (Name & Email) (Created shared `js/validation.js` rejecting digits `0-9` / non-name chars in Name and validating non-empty Email addresses; enforced across both `POST /api/v1/movies/:id/comments` in `server/routes/movieRoutes.js` and client forms in `js/app.js` & `js/movie-page.js` with red `.is-invalid` borders and inline error alerts) | [x] DONE |
| 2 | Consistent `★ IMDB X.X` Badges & Clickable IMDb Rating Explorer Popup (Standardized Home Spotlight and Movie Details badges to clickable `★ IMDB X.X` buttons opening `#imdb-explorer-modal` with live rating slider, `≥ Min` / `= Exact` toggle, quick presets, compact 6-category Filters panel, and Soft Navigation movie cards) | [x] DONE |
| 3 | Reposition Home Page `Filters` Button (Moved `#home-filters-wrap` to the left side of `All Genres` inside `<nav class="genre-rail">` in `index.html` & `movie.html` and anchored `#home-filters-popover` `left: 0` cleanly in `css/layout.css`) | [x] DONE |
| 4 | Automatic Hybrid Trending Engine (Replaced manual `SECTION` dropdown in `admin.html` & `js/admin.js`; added `lastViewedAt` / `tmdbId` fields in `Movie.js`, cached TMDB `/trending/all/week` sync + audience play/recency hybrid scoring in `server/routes/movieRoutes.js`, and dynamic trending + genre-driven `Action & Thrillers` rail population in `js/app.js`) | [x] DONE |

**Files created / modified in this update:**
- `js/validation.js` — Shared ES6+ comment validator (`validateCommentFields`) used by frontend forms and backend Express routes.
- `server/models/Movie.js` & `server/routes/movieRoutes.js` — Added `lastViewedAt` / `tmdbId`, 30-min cached TMDB `/trending/all/week` hybrid trending scorer (`enrichWithHybridTrending`), `lastViewedAt` tracking in `/:id/view`, and server-side validation in `/:id/comments`.
- `admin.html` & `js/admin.js` — Removed manual `Section` dropdowns and required Section check; updated catalog table column to show `Type & Plays` (+ live TMDB trending badge).
- `index.html` & `movie.html` — Standardized `★ IMDB X.X` interactive badges, moved `#home-filters-wrap` left of `All Genres`, added inline form error elements, and added `#imdb-explorer-modal`.
- `css/layout.css` & `css/movie-page.css` — Left-anchored home filter popover, styled clickable rating badges & IMDb Rating Explorer glass dialog, and added red `.is-invalid` / `.form-error` validation styles.
- `js/catalog.js`, `js/app.js`, `js/movie-page.js` & `sw.js` — Wired Hybrid Trending + genre-based Action/Thriller rails, IMDb Rating Explorer modal, inline comment validation, and updated SW cache (`cinehub-v1.7.0`).
- `project_state.md` — Logged Part 11 upgrades in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 12: Sinhala/Email Comment Validation Fixes, IMDb Explorer Dropdown Anchoring, Site-Wide Brand Orange Theme, Play/Trailer Icon Upgrades & Global Rounded Corners [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Fix Sinhala/Unicode Name & Strict Email Comment Validation (Added Unicode combining marks `\p{M}` support in `js/validation.js` so Sinhala/Tamil/Hindi vowel signs validate cleanly while rejecting digits `0-9` and symbols; strengthened `EMAIL_RE` domain/TLD validation and added `onblur` checks in `js/app.js` & `js/movie-page.js`) | [x] DONE |
| 2 | Fix IMDb Rating Explorer 6-Category Filter Dropdowns (Updated `positionMenu()` in `js/glass-select.js` with `fixedOrigin` compensation for transformed/`backdrop-filter` `<dialog>` containing blocks, changed `overflow: visible` on `.imdb-explorer-modal` in `css/layout.css`, and replaced `<label class="filter-field">` wrappers with `<div class="filter-field">` across `index.html`, `movie.html`, and `admin.html`) | [x] DONE |
| 3 | Site-Wide Brand Orange (`#fb9202`) Outline, Double-Ring Active Glow & Hover Highlight (Applied subtle `#fb9202` outlines, Data-Saver-style double orange rings on active/focused states, and `#fb9202` hover highlights across `css/glassmorphism.css`, `css/layout.css`, `css/movie-page.css`, and `css/admin.css`) | [x] DONE |
| 4 | YouTube-Style Trailer Icons, Rounded-Corner Play Triangles & Smooth Global Radii (Replaced sharp play triangles with rounded-corner play SVG paths across Hero, Movie Hero, Floating Player, and Movie Cards; upgraded `Watch Trailer` & Admin trailer buttons to clean YouTube-style rounded-rect play icons; softened `--radius-*` tokens in `css/variables.css`) | [x] DONE |

**Files modified in this update:**
- `js/validation.js`, `js/app.js` & `js/movie-page.js` — Enabled Unicode combining marks (`\p{M}`) for Sinhala/multilingual names, strengthened domain/TLD email validation + `onblur` error feedback, and switched card play icons to smooth rounded triangles.
- `js/glass-select.js`, `index.html`, `movie.html` & `admin.html` — Compensated `<dialog>` fixed positioning origin in `positionMenu()`, switched `<label class="filter-field">` to `<div class="filter-field">`, and updated Watch Now / Watch Trailer SVGs.
- `css/variables.css`, `css/glassmorphism.css`, `css/layout.css`, `css/movie-page.css`, `css/admin.css` & `sw.js` — Applied subtle brand orange outlines, double-ring active/focus glow, `#fb9202` hover lifts, smooth rounded radii, `overflow: visible` on `.imdb-explorer-modal`, and bumped SW cache to `cinehub-v1.8.0`.
- `project_state.md` — Logged Part 12 upgrades in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 13: Underscore/Strict-ASCII Email Validation, Fixed-Height IMDb Explorer Modal, Single-Ring Active Highlights & Red YouTube / Rounded Play Icons [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Community Discussion Name Underscores & Pure-ASCII Email Fix (Added `_` to `VALID_NAME_RE` alongside Sinhala/Unicode `\p{L}\p{M}\u200C\u200D`; switched `#comment-email` from `type="email"` to `type="text" inputmode="email"` in `index.html` & `movie.html` to prevent Chrome Punycode auto-encoding and rejected non-ASCII/`xn--` domains cleanly in `js/validation.js`) | [x] DONE |
| 2 | Stabilize IMDb Rating Explorer Modal Height & Slider Position (Assigned fixed height `min(680px, 86vh)` to `.imdb-explorer-modal`, locked header/controls/meta bar with `flex-shrink: 0`, and set scrollable `.imdb-explorer__body` to `flex: 1 1 auto; min-height: 0;` in `css/layout.css` so slider dragging never resizes or shifts controls) | [x] DONE |
| 3 | Remove All Double Outlines & Use Clean Orange Active Highlights (Eliminated all double-ring `box-shadow` declarations across `css/glassmorphism.css`, `css/layout.css`, `css/movie-page.css`, and `css/admin.css`—including fixing an unclosed duplicate rule block on `.genre-pill.active`—and standardized active pills/tabs/buttons to clean `#fb9202` solid/glow highlights) | [x] DONE |
| 4 | Genuinely Rounded `Watch Now` Play Triangle & YouTube Red Trailer Icon (Replaced sharp play vectors with stroke-rounded `<path d="M8 5.6L17.6 12L8 18.4Z" stroke-width="3" stroke-linejoin="round">` across Watch Now buttons, Floating Player, and card hover buttons; colored the YouTube badge SVG `#FF0000` inside all Watch Trailer buttons and bumped `sw.js` to `cinehub-v1.9.0`) | [x] DONE |

**Files modified in this update:**
- `js/validation.js` — Added underscore (`_`) support to `VALID_NAME_RE` and explicit non-ASCII + Punycode (`xn--`) email domain rejection.
- `index.html`, `movie.html`, `admin.html` & `js/app.js` — Switched `#comment-email` to `type="text" inputmode="email"`, upgraded Watch Now / card / floating player triangles to genuinely stroke-rounded play paths, and styled Watch Trailer YouTube icons in `#FF0000`.
- `css/glassmorphism.css`, `css/layout.css`, `css/movie-page.css` & `css/admin.css` — Removed all double-ring outlines in favor of clean orange active highlights and locked `.imdb-explorer-modal` height (`min(680px, 86vh)`).
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.9.0` and logged Part 13 in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 14: Spacing & Padding Polish, Unified Orange Filter Pills, Rounded Bézier Play Triangles, Admin Genre Add Fix & Cast Portrait Cards [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | UI Padding & Spacing Fixes (Removed `48px` `.genre-rail__container` desktop inline padding in `css/layout.css` so `Filters` and `All Genres` align cleanly with a tight `10px` gap; added `padding: 14px 12px 20px` + `margin-inline: -12px` to `.related-rail-scroll` in `css/movie-page.css` so hovered cards inside "You May Also Like" never clip) | [x] DONE |
| 2 | Unify Orange Hover & Active Theme Across ALL Filter Pills (Styled `.people-pill` in `css/layout.css` and `.season-tab` in `css/movie-page.css` with consistent `#fb9202` outline, lift, hover highlight, and active brand orange gradient matching `.genre-pill`) | [x] DONE |
| 3 | Genuine Cubic-Bézier Rounded `Watch Now` Play Triangle (Replaced stroke-rounded triangle with genuine filled rounded-corner cubic-Bézier `<path>` across `index.html`, `movie.html`, `admin.html`, and `js/app.js` card hover buttons) | [x] DONE |
| 4 | Fix `+ Add Official Genre...` Dropdown in Admin Visual Editor (Synchronized `selectEl.value` + `selectedIndex` + microtask re-sync in `js/glass-select.js`, added visible removable genre chips `#editor-taxonomy-genres-chips` directly inside the Taxonomy panel in `admin.html` & `js/admin.js`, and added toast confirmation on add) | [x] DONE |
| 5 | Redesign Cast & Starring to Rounded-Square Portrait Cards (Replaced inline cast pills with a horizontal scrollable `.cast-carousel` of rounded-square `.cast-portrait-card` portrait tiles showing photo/fallback, bold Actor Name, and muted Character Name below in `js/app.js`, `js/movie-page.js`, and `css/movie-page.css`, supporting hover glow, Soft Navigation, and horizontal drag-momentum + edge-hover scrolling) | [x] DONE |

**Files modified in this update:**
- `css/layout.css` & `css/movie-page.css` — Fixed `.genre-rail` & `.related-rail-scroll` spacing, unified `.people-pill` / `.season-tab` orange hover/active styling, and styled `.cast-carousel` + `.cast-portrait-card` rounded-square portrait cards.
- `index.html`, `movie.html` & `admin.html` — Updated Watch Now / Floating Player / Stream button SVGs to cubic-Bézier rounded play paths and added `#editor-taxonomy-genres-chips` inside `#editor-taxonomy-panel`.
- `js/glass-select.js`, `js/admin.js`, `js/app.js` & `js/movie-page.js` — Fixed custom select reset/sync race, displayed synced official story genre chips in Admin Taxonomy panel, upgraded `createSvgIcon()` play triangle, and rendered clickable Cast Portrait Cards with horizontal drag-inertia + edge-hover scroll.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.10.0` and logged Part 14 in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 15: Genre Clipping & GPU Scroll Fix, Hero Inline Synopsis Toggle, Fixed/Deduped Cast Cards & Person WebP Slug Fix [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Genre Pill Glow Clipping, Smoother Play SVG & Duplicate CSS Cleanup (Added `padding: 8px 6px 10px; margin-block: -6px;` to `.genre-rail__container` in `css/layout.css`; replaced `Watch Now` & player triangles with generous rounded cubic-Bézier `<path>` across `index.html`, `movie.html`, `admin.html`, and `js/app.js`; removed leftover `.cast-chip*` rules from `css/movie-page.css`) | [x] DONE |
| 2 | Eliminated Returning GPU Scroll Ghosting Box (Locked `.bento-card`, `.episode-panel`, `.downloads-panel`, `.related-panel`, `.comments-panel`, `.cast-carousel`, `.cast-portrait-card`, and `.related-rail-scroll` onto opaque dark base fallbacks with stable `translateZ(0)` / `backface-visibility: hidden` layers and removed full-panel hover `translateY` + negative scroll-margin overhangs in `css/movie-page.css`) | [x] DONE |
| 3 | Hero Synopsis Inline `See more...` / `See less` Toggle & Bento Removal (Removed redundant `#bento-synopsis-card` from `index.html` & `movie.html`, spanned `#bento-specs-card` full width, and implemented interactive inline `See more...` / `See less` synopsis expansion inside `#movie-synopsis-teaser` in `js/app.js` & `js/movie-page.js`) | [x] DONE |
| 4 | Uniform Fixed Cast Portrait Width (`140px`) & Actor Deduplication (Locked `.cast-portrait-card` to `flex: 0 0 140px; width: 140px;` with `118px × 118px` photos and 2-line character clamping; added shared `dedupeCastEntries()` in `js/catalog.js` merging duplicate actors with combined `' / '` roles) | [x] DONE |
| 5 | Fixed Person WebP Optimization `Cast to ObjectId failed` (Guarded `_id` vs `slug` query with `mongoose.Types.ObjectId.isValid(targetId)` inside `/api/v1/images/optimize-rehost` in `server/routes/imageRoutes.js` and synced optimized `profileUrl` across MongoDB `Movie` cast arrays & `movies.json`) | [x] DONE |

**Files modified in this update:**
- `server/routes/imageRoutes.js` — Fixed `Person` and `Movie` `findOneAndUpdate` slug/ObjectId branching (`ObjectId.isValid`) and synced optimized WebP portraits into MongoDB `Movie.cast`.
- `js/catalog.js`, `js/app.js` & `js/movie-page.js` — Added shared `dedupeCastEntries()` combining repeated actor characters, added interactive `See more...` / `See less` Hero synopsis toggle, and updated card play triangles.
- `index.html`, `movie.html` & `admin.html` — Removed `#bento-synopsis-card` on details pages and upgraded Watch Now / Floating Player SVGs to generously rounded play paths.
- `css/layout.css` & `css/movie-page.css` — Fixed `.genre-rail__container` pill glow clipping, removed leftover `.cast-chip*` duplicates, stabilized full-width glass panels & rails against GPU scroll ghosting, styled `.synopsis-toggle-btn`, and fixed `.cast-portrait-card` to uniform `140px` width.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.11.0` and logged Part 15 in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 16: Color-Coded WebP Status Pills, Complete Person Profile Card, Searchable Country Flags & Stylized Flame "Trending" Lockup [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Color-Coded WebP Status Buttons (`isWebpOptimizedUrl` + `syncWebpButtonStatus` in `js/admin.js` & `css/admin.css`: green `.is-webp-done` pill when already `.webp` / `/uploads/` / R2-hosted vs red `.is-webp-pending` pill when unoptimized across People Manager rows, Edit Person modal, and Backdrop/Poster URL modal, updating live on URL input & post-optimization) | [x] DONE |
| 2 | Full Person Profile Hero Details (`index.html`, `movie.html`, `css/movie-page.css`, `js/app.js`, `js/movie-page.js`: rendered `#person-meta-grid` with Industry, Country, Language pills and `#person-bio` callout inside `.person-hero-card` in the dark glassmorphic + `#fb9202` theme, automatically hiding empty fields) | [x] DONE |
| 3 | Searchable Country Dropdown & Lightweight Emoji Flags (`js/countries.js`, `css/glassmorphism.css`, `js/admin.js`, `js/app.js`, `js/movie-page.js`: built zero-image Unicode flag converter `getCountryFlag()` / `formatCountryWithFlags()` plus shared searchable glassmorphic multi-country picker `attachSearchableCountryPicker()` & `openFloatingCountryPicker()` replacing plain Country inputs in Edit Person modal & Visual Editor Specs, and added flags across Movie Specs, Person Profile, and People Manager) | [x] DONE |
| 4 | Stylized Flame & Script "Trending" Heading (`index.html`, `movie.html`, `css/layout.css`: replaced Home Page `"Trending Now"` and Related `"Trending Cinema"` text with a layered glossy crimson-orange flame SVG + dark-adapted gradient script `.trending-lockup` typography with zero white background) | [x] DONE |

**Files modified in this update:**
- `js/countries.js` — Created shared country dataset, Unicode regional indicator emoji flag helpers, and reusable searchable glassmorphic multi-country picker (`attachSearchableCountryPicker`, `openFloatingCountryPicker`).
- `js/admin.js` & `css/admin.css` — Added green/red WebP optimization status pill states (`.is-webp-done`, `.is-webp-pending`) across People Manager rows and Image/Person modals, wired searchable Country pickers into Edit Person & Visual Editor Specs, and added emoji flags to People Manager.
- `index.html`, `movie.html`, `css/layout.css`, `css/glassmorphism.css` & `css/movie-page.css` — Added `#person-meta-grid` and `#person-bio` to `.person-hero-card`, styled `.country-picker*` & `.person-meta-*`, and replaced `"Trending Now"` / `"Trending Cinema"` with the stylized red flame + script `.trending-lockup`.
- `js/app.js` & `js/movie-page.js` — Rendered populated Person Industry/Country/Language/Bio fields cleanly and formatted Movie Specs & Person countries with emoji flags via `formatCountryWithFlags()`.
- `sw.js` & `project_state.md` — Cached `/js/countries.js`, bumped SW cache to `cinehub-v1.12.0`, and logged Part 16 in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 17: Prominent Leftmost IMDb CTA, Lazy 4-Row "All" Section & Admin Home Page Visual Skeleton Builder [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Prominent Clickable `★ IMDB` Button on Far Left (`index.html`, `movie.html`, `css/layout.css`: moved `#hero-badge-rating` before `FEATURED SPOTLIGHT` and `#movie-rating` to the first badge slot on Details pages; upgraded `.badge--imdb-cta` with larger typography, orange border glow, amber gradient, and interactive hover lift) | [x] DONE |
| 2 | Replace "Action & Thrillers" with 4-Row Lazy "All" Section (`index.html`, `movie.html`, `js/homepage-defaults.js`, `js/app.js`, `js/catalog.js`, `css/layout.css`: replaced static `#action` rail with `#home-rows-root` and an `"All"` section rendering up to 4 unlabeled stacked horizontal sub-rows for the 4 most recently updated genres or admin-picked genres; upgraded `renderRail()` to render initial batch of 6–8 cards and lazily append remaining cards on horizontal scroll) | [x] DONE |
| 3 | Admin CMS — New "Home Page" Visual Skeleton Builder & Backend Persistence (`server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `server/server.js`, `admin.html`, `css/admin.css`, `js/admin.js`: added `Home Page` tab left of `Movie Catalog`, persisted config via `GET/PUT /api/v1/homepage-config` backed by MongoDB + `server/data/homepage-config.json`, built drag-and-drop & searchable `+ Add` pill editors for Home Genres and People Discovery filters plus draggable skeleton row stack with `×` removal, `"All"` 4-genre multi-select checkbox dropdown, and searchable `+ Add a Row` picker synced live to `js/app.js`) | [x] DONE |

**Files modified in this update:**
- `js/homepage-defaults.js` — Added shared default Home Page configuration (`DEFAULT_GENRE_PILLS`, `DEFAULT_PEOPLE_PILLS`, `PEOPLE_FILTER_PRESETS`, `BUILTIN_HOME_ROWS`), `normalizeHomePageConfig()`, and `resolveAllRowGenres()` fallback for the 4 most recently updated genres.
- `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js` & `server/server.js` — Added MongoDB schema and `GET/PUT /api/v1/homepage-config` REST endpoints with automatic JSON fallback persistence (`server/data/homepage-config.json`).
- `admin.html`, `css/admin.css` & `js/admin.js` — Added the `Home Page` CMS tab (`#tab-homepage-btn`) left of `Movie Catalog` with Areas A (Genre Pills), B (People Filter Pills), and C (Rows Skeleton Stack), drag-and-drop reordering, searchable add/multi-select checkbox popovers, and live save persistence.
- `index.html`, `movie.html`, `css/layout.css`, `js/catalog.js` & `js/app.js` — Moved `#hero-badge-rating` / `#movie-rating` to far left with `.badge--imdb-cta` glow styling, replaced `#action` with dynamic `#home-rows-root` + 4 unlabeled `"All"` sub-rows, added data-saving horizontal scroll lazy batching in `renderRail()`, and wired Home Page config hydration.
- `sw.js` & `project_state.md` — Cached `/js/homepage-defaults.js`, bumped SW cache to `cinehub-v1.13.0`, and logged Part 17 in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 18: Deduplicated 1–4 Row "All" Horizontal Grid & 1:1 Home Page Visual Skeleton Replica [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Unified Zero-Duplicate "All" Catalog Grid (1–4 Auto-Rows + Horizontal Scroll) (`js/homepage-defaults.js`, `css/layout.css`, `js/app.js`: replaced separate per-genre rows with unified `getUniqueSortedAllCatalog()` deduplicated newest-first feed inside `.all-catalog-grid-rail`, filling Row 1 across the viewport before wrapping into Rows 2–4 and extending horizontally with drag-momentum, edge-hover scroll, and lazy horizontal batching; removed old 4-genre tick dropdown from `All` row) | [x] DONE |
| 2 | 1:1 Home Page Visual Skeleton Builder Overhaul (`admin.html`, `css/admin.css`, `js/admin.js`, `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`: rebuilt Admin `Home Page` tab top-to-bottom as a faithful Home wireframe with Hero Spotlight skeleton + visibility toggle at top, draggable Genre Pills bar directly beneath, draggable Home Rows stack below, and editable People Discovery Filter Pills embedded directly inside the `Find Your Favorite Person` skeleton row above its circular person skeletons) | [x] DONE |

**Files modified in this update:**
- `js/homepage-defaults.js`, `server/models/HomePageConfig.js` & `server/routes/homepageRoutes.js` — Added `showHero` / `showGenreBar` visibility flags and `getUniqueSortedAllCatalog()` deduplication + newest-first sort helper.
- `css/layout.css` & `js/app.js` — Implemented `.all-catalog-grid-rail` (`#all-catalog-rail`) with `computeAllGridCols()`, `positionAllGridCards()`, 1–4 auto-expanding row wrapping, lazy horizontal scroll appending, and dynamic Hero/Genre visibility toggles.
- `admin.html`, `css/admin.css` & `js/admin.js` — Rebuilt `#section-homepage` into the 1:1 top-to-bottom Visual Home Skeleton Replica (`.hp-canvas-frame`, `.hp-hero-skeleton`, `.hp-genre-rail-skeleton`, `.hp-rows-stack`, inline `#hp-people-pills-list` inside the People row, and `#hp-add-row-btn`).
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.14.0` and logged Part 18 in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 19: Honest IMDb Metadata Lookup, Prominent `★ IMDB` CTA, Interactive Hero Spotlight Elements & Persistent `+ Create New` Taxonomy [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Fix IMDb ID Lookup & Remove Hardcoded Defaults (`server/services/metadataService.js`, `server/routes/movieRoutes.js`, `js/admin.js`: added TMDB v3/v4 auth support + expanded country/language maps, stripped fake `United States` / `English` / `2h 00m` / `8.0` / `PG-13` defaults from public IMDb suggestion & TVMaze fallbacks so missing fields remain empty, and wired `limitedFallback` warning toasts in Admin Editor when `TMDB_API_KEY`/`OMDB_API_KEY` are absent) | [x] DONE |
| 2 | Larger Unmistakable `★ IMDB` Clickable Button (`index.html`, `movie.html`, `css/layout.css`: enlarged star SVG and `.badge--imdb-cta` button with `9px 20px` padding, `0.92rem` bold typography, crisp `2px` orange border, subtle glow, and solid orange hover fill/scale lift on Home Hero & Movie Details) | [x] DONE |
| 3 | Draggable & Removable Hero Spotlight Elements (`js/homepage-defaults.js`, `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `admin.html`, `css/admin.css`, `js/admin.js`, `js/app.js`: added `heroElements` persistence for `★ IMDB`, `FEATURED SPOTLIGHT`, `Quality`, `Year`, `Runtime`, `Title`, `Synopsis`, `Watch Now`, and `More Info` with drag-and-drop reordering, `×` removal, one-click restore strip in Admin, and live ordering/visibility sync via `applyHeroElementsConfig()`) | [x] DONE |
| 4 | Dynamic `+ Create New` Option for 3 Core Taxonomy Categories (`server/models/TaxonomyConfig.js`, `server/routes/taxonomyRoutes.js`, `server/server.js`, `js/taxonomy.js`, `admin.html`, `css/admin.css`, `js/admin.js`, `js/app.js`: persisted custom Genres, Film Industries, and Sub-Genres in MongoDB + `server/data/taxonomy-config.json` via `GET/POST /api/v1/taxonomy`, surfaced `+ Create New` at the top of dropdowns/popovers strictly for Official Story Genres, Film Industry & Origin, and Sub-Genres & Micro-Tags, and merged them automatically site-wide across Visual Editor, Home Page Builder, People Manager, and Public Filters) | [x] DONE |

**Files modified in this update:**
- `server/services/metadataService.js`, `server/routes/movieRoutes.js`, `server/models/TaxonomyConfig.js`, `server/routes/taxonomyRoutes.js` & `server/server.js` — Hardened IMDb ID TMDB/OMDb lookup, removed fake fallback defaults, added `limitedFallback` status metadata, and mounted `GET/POST /api/v1/taxonomy`.
- `js/homepage-defaults.js`, `server/models/HomePageConfig.js` & `server/routes/homepageRoutes.js` — Added `DEFAULT_HERO_ELEMENTS` and `heroElements` schema/route persistence.
- `js/taxonomy.js`, `js/app.js`, `index.html`, `movie.html` & `css/layout.css` — Enlarged far-left `.badge--imdb-cta`, added `applyHeroElementsConfig()` on public Home Hero, and hydrated persisted custom taxonomy into public dropdowns.
- `admin.html`, `css/admin.css` & `js/admin.js` — Added interactive draggable/removable Hero Spotlight elements + restore strip inside the 1:1 Home Builder, `+ Create New` modal & triggers for Genre/Industry/Sub-Genre dropdowns, and auto-fetch warning toast handling.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.15.0` and logged Part 19 in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 20: Single-Row Hero Builder Badges & Compact Sibling Hero Badges [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Keep `Runtime` on Same Row Next to `Year` in Admin Visual Builder (`css/admin.css`: widened `.hp-hero-skeleton__body` to `max-width: 100%` and set `.hp-hero-skeleton__badges` to `flex-wrap: nowrap; overflow-x: auto;` with `white-space: nowrap; flex-shrink: 0;` on `.hp-skel-pill` so all 5 hero badge pills sit on one row) | [x] DONE |
| 2 | Restore Compact Sibling Hero Badges Beside Large `★ IMDB` (`css/layout.css`: added `align-items: center;` to `.hero__badge-row` so sibling badges do not stretch vertically to match `.badge--imdb-cta`, keeping only the `★ IMDB` button visibly larger and prominent) | [x] DONE |

**Files modified in this update:**
- `css/admin.css` — Widened `.hp-hero-skeleton__body` and set single-row `.hp-hero-skeleton__badges` layout.
- `css/layout.css` — Added `align-items: center;` to `.hero__badge-row` so sibling badges stay compact next to `.badge--imdb-cta`.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.16.0` and logged Part 20 in Section 6 (`Last Updated: 2026-11-25`).

---

### Phase 10 Post-Verification Part 21: IMDb Explorer Edge-Hover Scroll, Navbar Language Hover Cards, Editable Navbar/Footer + Sinhala Modal Editor, Mobile Admin Scroll Fix & Phone UI Builder [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | IMDb Rating Explorer Horizontal Edge-Hover Auto-Scroll (`css/layout.css`, `js/app.js`: converted `#imdb-explorer-results` into a 2-row horizontal grid strip `.imdb-explorer__grid` and wired `enableModernRailScrolling()` for left/right edge-hover auto-scroll, pointer drag, and momentum) | [x] DONE |
| 2 | Desktop Language Picker Hover Cards on `Films`, `TV Series` & `People` (`index.html`, `movie.html`, `css/layout.css`, `js/taxonomy.js`, `js/homepage-defaults.js`, `js/app.js`: added frosted `.nav-lang-card` hover menus dynamically populated with languages from `AVAILABLE_NAV_LANGUAGES` + live catalog, synchronized `homeFilters.language` & `#home-filter-language` / `#dir-language-select`, preserved normal clicks, and added Admin per-link `hoverEnabled` toggles) | [x] DONE |
| 3 | Editable Admin Top Navbar & Bottom Bar Skeleton + Removed Exposed Key Input (`admin.html`, `css/admin.css`, `js/admin.js`, `js/homepage-defaults.js`, `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`: removed `.admin-key-box` `#admin-api-key` from header gate; added Top Navbar horizontal drag-and-drop + restore strip + Language Hover ON/OFF toggles, and Bottom Bar Footer drag-and-drop, visibility toggle, inline rename, and `+ Add Footer Item` inside `Home Page` tab) | [x] DONE |
| 4 | Dynamic Footer Info Popup Modal & Sinhala UTF-8 Content Editor (`index.html`, `movie.html`, `admin.html`, `css/layout.css`, `js/app.js`, `js/admin.js`: built `#footer-info-modal` and `#footer-item-edit-modal` supporting Sinhala & English UTF-8 titles, popup content paragraphs, or custom external URLs persisted via `/api/v1/homepage-config`) | [x] DONE |
| 5 | Mobile Admin Horizontal Scrolling Fix (`css/admin.css`: scoped strictly under `@media (max-width: 768px)` to relax `contain: paint`, allow horizontal scroll across `.admin-panel`, `.admin-tabs-bar`, `.admin-catalog-toolbar`, `.admin-table-wrap`, `.hp-canvas-frame`, and `.skeleton-editor-overlay` without touching desktop CSS) | [x] DONE |
| 6 | New Admin `📱 Phone UI` Tab (`admin.html`, `css/admin.css`, `css/layout.css`, `js/homepage-defaults.js`, `js/admin.js`, `js/app.js`: added 390px dark glass phone-frame builder with `Home Page Mobile` and `Movie / Details Mobile` switcher, draggable/toggleable `mobileLayout` elements & rows, synced cleanly via `matchMedia('(max-width: 639px)')` `applyMobileLayout()`) | [x] DONE |

**Files modified in this update:**
- `js/homepage-defaults.js`, `server/models/HomePageConfig.js` & `server/routes/homepageRoutes.js` — Extended `homepage-config` schema and normalizer with `showFooter`, `navbarElements`, `footerLinks` (UTF-8 Sinhala/English popup content), and `mobileLayout`.
- `js/taxonomy.js` — Added `language` matching in `matchesTaxonomyFilters()`.
- `index.html`, `movie.html`, `css/layout.css` & `js/app.js` — Added IMDb Explorer horizontal edge-hover scrolling, desktop Language Hover Cards (`Films`/`TV Series`/`People`), `#footer-info-modal`, live Navbar & Footer config rendering, People Directory `#dir-language-select`, and responsive `applyMobileLayout()`.
- `admin.html`, `css/admin.css` & `js/admin.js` — Removed `#admin-api-key` header box, added Top Navbar & Bottom Bar Footer skeletons + `#footer-item-edit-modal`, fixed `@media (max-width: 768px)` Admin overflow clipping, and built `#tab-phoneui-btn` (`📱 Phone UI`) with 390px phone frame builder.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.17.0` and logged Part 21 in Section 6 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 22: Glassmorphic Uncropped IMDb Explorer, Compact Navbar Spacing, 1:1 Phone UI Skeleton & Fine-Grained Offset Dragging [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | IMDb Rating Explorer Glassmorphism + Uncropped 2-Row Fit (`css/layout.css`: updated `.imdb-explorer-modal` to translucent dark glass with `backdrop-filter: blur(26px) saturate(165%)`, crisp `26px` rounded corners, Low Data Mode blur disablement, `overflow: hidden`, `max-height: min(820px, 92vh)`, and proportional `clamp(114px, 12.2vw, 134px)` columns so both rows fit completely without bottom or side clipping) | [x] DONE |
| 2 | Restored Original Compact Top Navbar Spacing (`css/layout.css`: switched `.header__container` at `@media (min-width: 640px)` from `justify-content: space-between` to `flex-start` with `margin-inline: auto` on `.header__search` and compact `gap: 12px 16px` so Logo, Search, Data Saver, Watchlist, Films, TV Series & People sit tightly without awkward wide gaps while keeping language hover cards working) | [x] DONE |
| 3 | True 1:1 Mobile UI Skeleton in Admin `Phone UI` Tab (`admin.html`, `css/admin.css`, `js/homepage-defaults.js`, `js/admin.js`: rebuilt `#phoneui-canvas` inside the 390px phone bezel as a faithful 1:1 replica of Mobile Home Page—2-row sticky header, gradient hero banner + badges/CTA, genre filter rail, 2-col All grid / Trending / People rows, footer—and Movie Details Page with interactive `movieHeroElements` + Bento/Cast/Episodes/Downloads/Related/Comments previews) | [x] DONE |
| 4 | Fine-Grained Micro-Position Dragging + Slot Reordering (`js/homepage-defaults.js`, `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `js/admin.js`, `js/app.js`: replaced native HTML5 drag with pointer-based `wireArrayDragReorder()` supporting both deliberate sibling slot swapping and fine pixel offsets `(offsetX, offsetY)` with live `.hp-offset-hud` badge and `↺` reset pill, persisted across `navbarElements`, `heroElements`, `genrePillOffsets`, `rows`, `footerLinks`, and `mobileLayout`, applied live via CSS `translate`) | [x] DONE |

**Files modified in this update:**
- `css/layout.css` — Restyled `.imdb-explorer-modal` with glassmorphism, rounded `26px` frame, Low Data Mode overrides, and uncropped 2-row card sizing; restored compact `@media (min-width: 640px)` navbar spacing.
- `js/homepage-defaults.js`, `server/models/HomePageConfig.js` & `server/routes/homepageRoutes.js` — Added clamped `(offsetX, offsetY)` micro-position persistence (`navbarElements`, `heroElements`, `genrePillOffsets`, `rows`, `footerLinks`, and `mobileLayout` including `movieHeroElements`).
- `js/app.js` — Added `applyElementOffset()` (using CSS `translate`) across Navbar, Hero, Genre Pills, Rows, Footer, and `applyMobileLayout()` (`applyMovieHeroElementsConfig()`).
- `admin.html`, `css/admin.css` & `js/admin.js` — Implemented pointer-driven fine-offset + slot dragging (`wireArrayDragReorder`, `.hp-offset-hud`, `appendOffsetResetControl()`) and rebuilt the 1:1 `Phone UI` Home/Movie skeleton (`renderPhoneUiEditor()`).
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.18.0` and logged Part 22 in Section 6 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 23: Right-Aligned Plain-Text Language Cards, Admin Hover Language Editor, True 1:1 Navbar/Footer Skeletons & Axis-Locked Horizontal Drag [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Right-Aligned Plain-Text Glassmorphic Language Cards + Admin Language Manager (`css/layout.css`, `js/homepage-defaults.js`, `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `js/app.js`, `admin.html`, `js/admin.js`: anchored `.nav-lang-card` cleanly with `right: 0` and viewport-aware left-flip so `People` never clips off-screen; styled 3-column plain-text grid inside a single rounded glassmorphic card with Low Data Mode fallback; added Admin `Hover Languages` add/remove control persisted via `navLanguages` in `homepage-config`) | [x] DONE |
| 2 | True 1:1 Home Page Top Navbar & Footer Visual Skeletons (`admin.html`, `css/admin.css`, `js/admin.js`: rendered Top Navbar skeleton as a single horizontal line mirroring logo-left, flexible search-center, and compact right actions/links; rendered Bottom Bar skeleton as a split 1:1 footer replica with logo + tagline left and single horizontal inline links + copyright right) | [x] DONE |
| 3 | Strictly Horizontal Axis-Locked Element Dragging (`js/homepage-defaults.js`, `js/admin.js`: updated `wireArrayDragReorder()` with `axis: 'x'` lock on horizontal bars—Top Navbar, Hero badges/actions, Genre pills, People pills, Footer links, and Phone UI headers—and `axis: 'y'` on vertical stacks so elements slide/swap smoothly without 2D vertical drift) | [x] DONE |

**Files modified in this update:**
- `css/layout.css` & `js/app.js` — Updated `.nav-lang-card` positioning (`right: 0` + `alignCard()` edge detection), 3-column plain-text grid, Low Data Mode rule, and live `config.navLanguages` hydration.
- `js/homepage-defaults.js`, `server/models/HomePageConfig.js` & `server/routes/homepageRoutes.js` — Added `navLanguages` schema persistence and enforced `offsetY = 0` on horizontal bars.
- `admin.html`, `css/admin.css` & `js/admin.js` — Built single-line 1:1 Top Navbar & split Footer skeletons, `Hover Languages` add/remove editor, and axis-locked `wireArrayDragReorder()`.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.19.0` and logged Part 23 in Section 6 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 24: Searchable Language Picker, Phone UI Removal, Unclipped Footer Builder, Centered Glassmorphic Footer Modals & Full Desktop Scrollable Admin + Rate Limit Relaxation [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Searchable Dropdown for `Hover Languages` (`admin.html`, `css/admin.css`, `js/admin.js`: replaced plain text `#hp-add-lang-input` with `#hp-add-lang-btn` wired to `openHpSearchPopover()` with `allowCustom: true`, common world/Indian/Asian languages list + catalog languages + dynamic `+ Add Custom` query entry) | [x] DONE |
| 2 | Removed `Phone UI` Tab & Mobile Builder (`admin.html`, `css/admin.css`, `js/admin.js`, `js/app.js`, `css/layout.css`: removed `#tab-phoneui-btn`, `#section-phoneui`, `.phoneui-*`/`.pui-*` styles, `renderPhoneUiEditor()`, `initPhoneUiBuilder()`, and `applyMobileLayout()`) | [x] DONE |
| 3 | Fixed Left-Side Clipping in `4. BOTTOM BAR (FOOTER)` Skeleton (`css/admin.css`: replaced negative-overflowing `justify-content: flex-end; overflow-x: auto;` on `.hp-footer-strip` with `flex-wrap: wrap; overflow: visible;` and `overflow-x: auto;` on `.hp-footer-replica` so `Terms`, `Privacy`, `Proxy Telemetry`, `FAQ`, and `Admin CMS` render cleanly without clipping) | [x] DONE |
| 4 | Centered Glassmorphic Orange-Accent Footer Info Modals (`index.html`, `movie.html`, `css/layout.css`: styled `.footer-info-dialog` with `margin: auto`, `border-radius: 26px`, translucent frosted dark glass + Low Data Mode fallback, dimmed blur `::backdrop`, orange `★` icon badge, and subtle orange glow matching IMDb Explorer) | [x] DONE |
| 5 | Full Desktop Admin UI on Mobile (2D Scrollable) & Relaxed Admin Rate Limit (`css/admin.css`, `server/server.js`: enforced `min-width: 1180px` + `overflow: auto !important;` across `html:has(body.admin-page)` / `body.admin-page`, removed `@media (max-width: 768px)`/`600px` compaction rules so mobile phones pan X & Y cleanly over the full PC layout; raised `apiLimiter` to `max: 1000` and skipped rate limiting for authenticated Admin key & config/taxonomy/verify endpoints) | [x] DONE |

**Files modified in this update:**
- `server/server.js` — Raised `apiLimiter` cap to `1000` and exempted authenticated Admin requests and `/api/v1/homepage-config`, `/api/v1/taxonomy`, and `/api/v1/admin/` from `429` throttling.
- `index.html`, `movie.html`, `css/layout.css` & `js/app.js` — Added centered orange-accent glassmorphic styling on `#footer-info-modal` (`.footer-info-dialog`) and removed `applyMobileLayout()` mobile-override hooks.
- `admin.html`, `css/admin.css` & `js/admin.js` — Upgraded `#hp-add-lang-btn` to searchable dropdown (`allowCustom: true`), fixed `.hp-footer-strip` left clipping, removed `Phone UI` tab/builder, and enforced 2D-scrollable full desktop Admin layout across all viewports.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.20.0` and logged Part 24 in Section 6 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 25: Mobile Admin Editor Scroll Fix, Mobile Bottom Floating Search Bar, Liquid-Glass Player UI & Dual-Mode Independent Drag Memory [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Mobile Admin Editor Toolbar Scroll Fix (`css/admin.css`: enabled `overflow: auto !important` on `.skeleton-editor-overlay` and set `min-width: 1180px` on `.editor-topbar`, `.editor-hero-preview`, `.editor-content-container`, and `.editor-canvas-shell` without horizontal `left: 0` pinning so right-side controls `Cancel`, `Save Draft`, and `Publish to Catalog` scroll cleanly into view on mobile) | [x] DONE |
| 2 | Mobile Bottom Search Bar + Upward Results Dropdown (`css/layout.css`: moved frosted `.header.glass-header` blur onto `::before` under `@media (max-width: 639px)` so `#search-wrapper` anchors cleanly as a `position: fixed` frosted bottom pill, styled `.search-dropdown` to open upwards within bounds above the bar, and padded `.footer` without affecting desktop) | [x] DONE |
| 3 | Liquid-Glass Floating Video Player Redesign (`index.html`, `movie.html`, `css/player.css`, `js/player.js`: restyled `.floating-player` with rounded translucent liquid-glass surface + Low Data Mode blur disablement, added centered translucent Play/Pause overlay `#floating-center-play-btn`, orange progress fill bar, PiP Mini-Player toggle SVG, and Watchlist Heart toggle `#floating-watchlist-btn` wired to `toggleWatchlist()`) | [x] DONE |
| 4 | Draggable Large & Mini Players with Independent Position Memory (`css/player.css`, `js/player.js`: defaulted Mini Player to bottom-right and Large Player centered near bottom of viewport; implemented `setupDraggableFloatingPlayer()` with separate `localStorage` persistence keys `cinehub_player_pos_mini` and `cinehub_player_pos_large` restored & clamped cleanly on mode toggle, reopen, and resize) | [x] DONE |

**Files modified in this update:**
- `css/admin.css` — Enabled 2D horizontal/vertical scroll across `.skeleton-editor-overlay` and `.editor-topbar` (`min-width: 1180px`).
- `css/layout.css` — Added `@media (max-width: 639px)` fixed bottom floating search bar + upward `.search-dropdown` with `.header::before` blur isolation.
- `index.html`, `movie.html`, `css/player.css` & `js/player.js` — Built liquid-glass floating player UI (`#floating-center-play-btn`, `#floating-watchlist-btn`, PiP toggle icon, `--seek-pct` bar) and dual-mode draggable coordinate persistence (`MINI_POS_KEY` / `LARGE_POS_KEY`).
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.21.0` and logged Part 25 in Section 6 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 26: Mobile Visual Editor 2D Scroll Fix, Keyboard-Aware Slim Bottom Search, Liquid-Glass Player Overlay & Pro Touch/Fullscreen Controls [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Admin Visual Editor Mobile 2D Scroll Fix (`css/admin.css`: set `.skeleton-editor-overlay` to `display: block !important; inset: 0; width: 100% !important; overflow: auto !important; touch-action: pan-x pan-y`, forced `min-width: 1200px; width: max(100%, 1320px)` on `.editor-topbar` & `.editor-canvas` with `flex-shrink: 0` on topbar sections and 2-column `.movie-hero__showcase`, eliminating right-edge clipping of `TYPE`, `Hero Spotlight`, `Cancel`, and `Publish to Catalog` on mobile) | [x] DONE |
| 2 | Mobile Bottom Search Bar + `visualViewport` Slim Typing Mode (`css/layout.css`, `js/search.js`, `js/app.js`: stripped `transform`/`backdrop-filter`/`backface-visibility` off `<header class="header glass-panel">` under `@media (max-width: 768px)` onto `::before` so `position: fixed` binds cleanly to viewport rather than overlapping the header; anchored `#search-wrapper` to `bottom` up to `768px` while keeping desktop `>= 769px` untouched; added `window.visualViewport` resize/scroll listeners + `.is-mobile-typing` compact typing bar above virtual keyboard) | [x] DONE |
| 3 | Video Player True Glassmorphism Overlay, Icon Sync, Fullscreen ↔ Mini-Player Flow & Idle Hide (`index.html`, `movie.html`, `css/player.css`, `js/player.js`: removed opaque top/bottom black bars via full-bleed `.floating-player__viewport` with translucent floating glass header/control capsules; synced `#floating-play-btn` & `#floating-center-play-btn`; wired `wasFullscreenBeforeMini` return-to-fullscreen flow; added `2500ms` fullscreen idle auto-hide `.is-idle-hidden` with cursor hiding) | [x] DONE |
| 4 | Smooth Keyboard Seek, Landscape Lock, Brightness/Volume Swipes, Double-Tap Seek, `2x` Hold, Speed Select & Screen Lock (`index.html`, `movie.html`, `css/player.css`, `js/player.js`: updated `ArrowLeft`/`ArrowRight` to `5s` single press + smooth rAF continuous hold scrub; locked `screen.orientation` to `landscape` on mobile fullscreen and unlocked on exit; implemented left-half brightness dimmer swipe + `Auto` mode past `0%`, right-half volume swipe, `±10s` double-tap ripple, stationary `2x ⏩` hold boost, `#floating-speed-select`, and fullscreen `#floating-lock-btn`/`#floating-unlock-btn`) | [x] DONE |

**Files modified in this update:**
- `css/admin.css` — Fixed `.skeleton-editor-overlay`, `.editor-topbar`, `.editor-canvas`, and `.editor-canvas .movie-hero__showcase` for unclipped desktop-width 2D scrolling on mobile phones.
- `css/layout.css`, `js/search.js` & `js/app.js` — Fixed `.header.glass-panel` containing-block bug up to `768px`, moved inline desktop search breakpoint to `769px+`, and added `visualViewport` keyboard-aware `.is-mobile-typing` slim mode.
- `index.html`, `movie.html`, `css/player.css` & `js/player.js` — Overhauled player to 100%-bleed full-frame video with floating glass overlays, synced play icons, Fullscreen ↔ Mini-Player return flow, `2.5s` fullscreen idle hide, mobile landscape lock, brightness/volume swipes, double-tap `±10s`, `2x` hold boost, `#floating-speed-select`, smooth continuous arrow seeking, and `#floating-lock-btn`.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.22.0` and logged Part 26 in Section 6 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 27: IMDb Explorer Mobile Grid, Admin Editor Unclipped Scroll, Mobile Gesture Shield & Fullscreen Persistence Upgrades [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | IMDb Rating Explorer Mobile Layout (`css/layout.css`, `js/app.js`: enabled 2 stacked horizontal-scroll rows on `<= 768px` when 3+ matches exist, 1 compact row via `data-single-row` when `<= 2`, and `height: fit-content; max-height: 90dvh` to eliminate empty bottom blank space) | [x] DONE |
| 2 | Admin Visual Editor Right-Edge Unclipped Mobile Scroll (`css/admin.css`: removed sticky `left: 0` pinning on `.editor-topbar` and widened `.editor-topbar`/`.editor-canvas` to `min-width: max(100%, 1480px)` with right padding so mobile users scroll cleanly past `Publish to Catalog`) | [x] DONE |
| 3 | Mobile 2x Long-Press Context Menu Fix (`index.html`, `movie.html`, `css/player.css`, `js/player.js`: added transparent `.floating-player__gesture-layer` over `<video>` with `pointer-events: none` on `<video>`, `-webkit-touch-callout: none; user-select: none; touch-action: none`, and `contextmenu` suppression) | [x] DONE |
| 4 | Mobile Mini-Player Disable (`css/player.css`, `js/player.js`, `js/app.js`: hid `#floating-mode-btn` at `<= 768px` and coerced `minimized` requests to `expanded` on mobile/phone viewports) | [x] DONE |
| 5 | Fullscreen Dropdowns, Hover Auto-Hide Fix & Locked Video Box (`js/glass-select.js`, `css/player.css`, `js/player.js`: mounted player `.glass-select__menu` inside `#cinehub-floating-player` opening cleanly upwards; attached `mousemove`/`pointermove` to outer `#cinehub-floating-player` and paused auto-hide over header, controls, or open menus; locked `<video>` at `position: absolute; inset: 0; width: 100%; height: 100%`) | [x] DONE |
| 6 | Live Resolution Badge & Low Data Auto ABR (`js/player.js`: removed hardcoded `360p (Data Saver)`/`360p (Mini)` text; added `updateLiveResolutionBadge()` driven by `Hls.Events.LEVEL_SWITCHED`, `loadedmetadata`, and `<video>` `resize` displaying `Auto • XXXp` / `Low Data • Auto (XXXp)` while keeping ABR enabled with `<= 480p` max-level cap) | [x] DONE |
| 7 | Keyboard Shortcuts & Mouse Double-Click 2x Toggle (`js/player.js`: added `Space`/`K`, `F`, `M`, `ArrowLeft`/`ArrowRight`, `J`/`L`, `ArrowUp`/`ArrowDown` `±5%`, `C`, `I`, `0`–`9`, `<`/`>`, and mouse `dblclick` 2x toggle back/forth with `1x` without fullscreen toggle) | [x] DONE |
| 8 | Bulletproof Persistent Player Across SPA Navigation, Back/Forward & Reload (`js/app.js`, `js/search.js`, `js/player.js`: removed `closeFloatingPlayer()` from `navigateToMovie()`, added global same-origin SPA link interception & `?type`/`?lang` `popstate` sync, and continuously persisted/restored `cinehub_active_player_state` on `pagehide`/`beforeunload`/reload clearing `isOpen` only on explicit Close `×`) | [x] DONE |

**Files modified in this update:**
- `css/layout.css`, `css/admin.css`, `css/player.css` — Fixed IMDb Explorer mobile height/2-row grid, unclipped Admin editor right scroll, transparent gesture overlay lock, mobile `#floating-mode-btn` hide, and upward fullscreen dropdown styling.
- `index.html`, `movie.html` — Added `#floating-gesture-layer` over `#floating-video` and `0.75x` option in `#floating-speed-select`.
- `js/glass-select.js`, `js/player.js`, `js/app.js`, `js/search.js` — Mounted player dropdowns inside `#cinehub-floating-player`, built live ABR resolution badge + hover-paused idle timer + `contextmenu` prevention + full keyboard/mouse double-click shortcuts + zero-reload navigation preservation & `localStorage` F5 auto-restore.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.23.0` and logged Part 27 in Section 6 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 28: Play/Pause SVG Sync Fix, Low Data ABR Lock, Orange-Themed Footer Sub-Cards & Space-Aware Social Bar [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Play/Pause SVG Icon Sync, Low Data Auto-ABR Lock & Live Resolution Everywhere (`css/style.css`, `css/player.css`, `js/player.js`: added global `[hidden] { display: none !important; }` rule so `svg { display: block; }` no longer overrides `<svg hidden>` on pause bars; updated `syncPlayIcons()` with explicit `display` + `timeupdate` self-healing; locked `#floating-quality-select` to Auto ABR under Low Data Mode and updated both `#floating-stream-badge` and `#floating-quality-select` dynamically via `LEVEL_SWITCHED` / `video.videoHeight`) | [x] DONE |
| 2 | Orange-Themed Dark Glass Footer Info Sub-Cards (`css/layout.css`, `js/app.js`: structured `.footer-info-card` blocks inside `openFooterInfoModal()` with orange `●` headings/bullets, subtle left border accent, and full English & Sinhala UTF-8 support for `Terms`, `Privacy`, `Proxy Telemetry`, `FAQ`, and custom modals) | [x] DONE |
| 3 | Brand-Themed Social & Email Buttons Bar + Space-Aware Admin Builder (`js/homepage-defaults.js`, `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `css/layout.css`, `js/app.js`, `css/admin.css`, `js/admin.js`: mounted right-aligned brand-themed elongated capsule pills on PC and circular icon buttons on `<= 768px` opposite `Continue Watching` with fallback below Genre Pills; added horizontal drag-reorder, link/email edit, `+ Add Social` picker, and live `syncHpSocialCapacity()` `X/Y fit` capacity limiter persisted in `homepage-config`) | [x] DONE |

**Files modified in this update:**
- `css/style.css`, `css/player.css`, `js/player.js` — Fixed `[hidden]` SVG override causing stuck Play triangles, added Low Data Mode strict ABR lock, and synced live resolution labels across both player badge & quality selector.
- `css/layout.css`, `js/app.js` — Styled `.footer-info-card` orange-accent content sections and rendered responsive `#home-social-bar` opposite `Continue Watching` (or below `#genres` fallback).
- `js/homepage-defaults.js`, `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `css/admin.css`, `js/admin.js` — Added `SOCIAL_PLATFORMS` / `socialLinks` persistence, 1:1 Admin Social Editor opposite `Continue Watching`, URL/email editing, drag reordering, and live horizontal capacity enforcement.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.24.0` and logged Part 28 in Section 6 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 29: HLS Quality Deduplication, Up-to-6 Desktop Social Capacity, Mobile Hero/Genre Placement, Glass Social Modal & Admin CMS Footer Link Lock [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Deduplicated HLS Video Quality Dropdown Resolutions (`js/player.js`: grouped `hls.levels` by unique resolution `height` keeping highest bitrate variant per height and sorting low-to-high so duplicate `1080p`/`720p` options never repeat) | [x] DONE |
| 2 | Social Bar Desktop ~6 Capacity & Mobile Placement Below Hero (`css/layout.css`, `js/app.js`, `css/admin.css`, `js/admin.js`: fixed `syncHpSocialCapacity()` to measure full `.hp-row-skeleton__header` row width and recalculate on `Home Page` tab activation allowing up to `6` compact buttons cleanly; moved mobile `#home-social-bar` into `#home-social-mobile-slot` directly below Hero `Watch Now` / `More Info` and above `Filters` / Genre Pills at `<= 768px`) | [x] DONE |
| 3 | Fixed `+ Add Social` After Delete, Added `+ Add Custom` & Floating Glass Modal (`admin.html`, `css/admin.css`, `js/homepage-defaults.js`, `js/admin.js`, `js/app.js`: added `#social-item-edit-modal` with label, URL/`mailto:`, and brand color picker removing all native `window.prompt()` calls; added explicit `+ Add Custom` option + `allowCustom` search creation and prevented drag capture from eating button clicks) | [x] DONE |
| 4 | Restricted Built-in `Admin CMS` Footer Item to URL Link Only (`js/admin.js`, `js/homepage-defaults.js`, `admin.html`: hid & disabled `Popup Info Modal` option for `id === 'admin'`, auto-restored `mode: 'link'` / `admin.html`, and kept popup modals strictly for info footer links) | [x] DONE |

**Files modified in this update:**
- `js/player.js` — Deduplicated HLS resolution `<select>` options by unique `height` keeping highest bitrate variant.
- `css/layout.css` & `js/app.js` — Compacted desktop `.social-pill` sizing and mounted `#home-social-mobile-slot` between Hero buttons and `#genres` on mobile `<= 768px`.
- `admin.html`, `css/admin.css`, `js/homepage-defaults.js` & `js/admin.js` — Added `#social-item-edit-modal`, `+ Add Custom` platform picker flow, `syncHpSocialCapacity()` full-header measurement (up to 6 fit), `custom` social schema persistence, and `Admin CMS` URL-only footer guard.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.25.0` and logged Part 29 in Section 6 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 30: Catalog `RELEASE YEAR` Filter & Eager Admin `People Manager` Tab Count Badge [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | `RELEASE YEAR` Catalog & Admin Filter Dropdown (`index.html`, `admin.html`, `js/taxonomy.js`, `js/app.js`, `js/admin.js`: added `#home-filter-year` directly beside `Language` inside `.filters-popover__grid` and `#admin-filter-year` in Admin catalog filters; populated unique catalog release years sorted newest-to-oldest (`2026`, `2025`, ...), wired `releaseYear` matching into `matchesTaxonomyFilters()`, and cleared cleanly via `Clear Filters` / `resetHomeView()`) | [x] DONE |
| 2 | Eager `People Manager` Tab Badge Sync on Initial Load & Refresh (`server/routes/movieRoutes.js`, `js/admin.js`: added `totalPeople` count to `GET /api/v1/movies/stats/summary` for MongoDB + JSON store and updated `loadAnalytics()` + `syncPeopleTabCount()` fallback so `#people-tab-count` renders the true count immediately on initial load/refresh and stays synced across edits/deletes) | [x] DONE |

**Files modified in this update:**
- `js/taxonomy.js`, `index.html`, `js/app.js`, `admin.html` & `js/admin.js` — Added `RELEASE YEAR` dropdown (`All Years`), sorted unique year population, live `matchesTaxonomyFilters` filtering, and clear reset across Public and Admin Catalog Filters.
- `server/routes/movieRoutes.js` & `js/admin.js` — Returned `totalPeople` in `GET /api/v1/movies/stats/summary` and populated `#people-tab-count` eagerly in `loadAnalytics()` with `/api/v1/people` fallback.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.26.0` and logged Part 30 in Section 6 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 31: Database-Backed Cookie Admin Auth, Trusted Devices, Security Manager & Dual Password Recovery [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Salted `scrypt` DB/JSON Admin Credential & Session Backend (`server/models/AdminAuth.js`, `server/services/authService.js`, `server/middleware/auth.js`, `server/server.js`: replaced static plaintext key checks with salted `crypto.scryptSync` + `timingSafeEqual`, SHA-256 `tokenHash` session storage in MongoDB with `server/data/admin-auth.json` fallback, startup password seeding from `ADMIN_DEFAULT_PASSWORD`/`ADMIN_API_KEY`, and strict `401` backend enforcement via `requireAdminAuth`) | [x] DONE |
| 2 | `HttpOnly` Cookie Auth, 90-Day "Trust This Device" Auto-Login & Lockout (`server/routes/authRoutes.js`, `admin.html`, `js/admin.js`, `css/admin.css`: implemented `/api/v1/auth/session`, `/login`, `/logout`, removed `DEFAULT_DEV_KEY` & `x-api-key` completely from client JS, added show/hide password toggle, checked-by-default `"Trust this device (90 days)"`, and real session revocation on `Lock`) | [x] DONE |
| 3 | Centered Admin `Security` Modal (`admin.html`, `js/admin.js`, `css/admin.css`, `server/routes/authRoutes.js`: added top-bar `🛡️ Security` button beside `🔒 Lock`, Change Password with auto revocation of other sessions, Trusted/Active Devices viewer with individual Revoke & `Sign Out All Other Devices`, and 5 one-time `XXXX-XXXX-XXXX` Backup Recovery Codes generator with Copy All) | [x] DONE |
| 4 | Dual "Forgot Password" Recovery (`Email OTP` via `nodemailer` + Terminal Dev Fallback & `Backup Recovery Code`) + Env Hygiene (`server/package.json`, `.gitignore`, `.env.example`, `server/.env.example`: rate-limited 6-digit 10-minute OTP + 5-attempt lockout + one-time backup code reset) | [x] DONE |

**Files modified / added in this update:**
- `server/models/AdminAuth.js`, `server/services/authService.js`, `server/routes/authRoutes.js`, `server/middleware/auth.js`, `server/server.js`, `server/package.json` — Database/JSON-backed `scrypt` auth, `HttpOnly` sessions, device tracking, Nodemailer OTP + backup codes, and strict `requireAdminAuth` enforcement.
- `admin.html`, `css/admin.css`, `js/admin.js` — Removed hardcoded client keys, added `HttpOnly` cookie session gate, `"Trust this device (90 days)"`, `🛡️ Security` modal, and Dual `Forgot Password?` modal.
- `.gitignore`, `.env.example`, `server/.env.example` — Added environment templates and secret exclusions (`server/.env`, `server/data/admin-auth.json`).
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.27.0` and logged Part 31 in Section 6 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 32: Pre-Publish `.gitignore` Hardening & Repository Secret Audit [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Comprehensive `.gitignore` Hardening (`.gitignore`, `server/.gitignore`, `server/uploads/.gitkeep`: ignored `.env`, `server/.env`, `*.env`, `*.env.local`, `.env.*`, `*.pem`, `*.key`, `**/admin-auth.json`, session/OTP stores, `node_modules/`, `dist/`, `build/`, `.cache/`, `server/uploads/*`, `media/`, `*.log`, `.DS_Store`, `Thumbs.db`, `desktop.ini`, and `.vscode/*` while explicitly preserving `!.env.example`, `!server/.env.example`, `!server/uploads/.gitkeep`, `!.vscode/extensions.json`, and non-sensitive seed/catalog JSON templates) | [x] DONE |
| 2 | Legacy Secret Cleanup & Full-Repo Audit (`docker-compose.yml`, `DEPLOYMENT.md`: replaced legacy hardcoded `ADMIN_API_KEY=cinehub_secret_admin_key_2026` with parameterized `${ADMIN_DEFAULT_PASSWORD:-change_this_strong_admin_password}`, verified `.env.example` / `server/.env.example` use placeholders only, scanned all non-ignored source/JSON files for plaintext secrets, and untracked cached `.env`, `node_modules/`, and `uploads/*.webp` from the Git index) | [x] DONE |

**Files modified / added in this update:**
- `.gitignore`, `server/.gitignore`, `server/uploads/.gitkeep` — Full secret, auth-store, dependency, upload, and OS/IDE artifact ignore coverage.
- `docker-compose.yml` & `DEPLOYMENT.md` — Replaced hardcoded legacy key reference with `ADMIN_DEFAULT_PASSWORD` placeholder guidance.
- `project_state.md` — Logged Part 32 pre-publish audit in Section 6 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 33: Removal of Test Presets, Auto-Seeding & Dummy Seed Catalog [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Removed Hardcoded Admin Presets & Reset Action (`admin.html`, `js/admin.js`: deleted quick-test preset chips `Dune 2`, `Oppenheimer`, `Blade Runner 2049`, `Stranger Things` next to `Auto-Fetch` and removed the `Reset to Blockbusters` button + `restoreCuratedCatalog()` handler) | [x] DONE |
| 2 | Disabled Auto-Seeding & Purged Seed Catalog Data (`server/routes/movieRoutes.js`, `server/seed.js`, `server/data/movies.json`, `server/data/people.json`, `js/catalog.js`: removed `buildCuratedSeedDocs()`, removed `POST /api/v1/movies/reset`, disabled startup blockbuster auto-seeding and `seed.js`, cleared `MOVIES_CATALOG` to `[]`, set local JSON stores to `[]`, and purged MongoDB `movies` and `people` collections) | [x] DONE |
| 3 | Clean Empty-State Public & Admin UI (`index.html`, `movie.html`, `js/app.js`: replaced hardcoded `Dune: Part Two` hero fallback markup with neutral empty-state spotlight and verified empty-catalog rendering across `index.html` and `admin.html` with zero errors) | [x] DONE |

**Files modified in this update:**
- `admin.html` & `js/admin.js` — Removed quick-lookup preset chips and `Reset to Blockbusters` button/handlers.
- `server/routes/movieRoutes.js`, `server/seed.js`, `server/data/movies.json`, `server/data/people.json`, & `js/catalog.js` — Disabled startup auto-seeding/`/reset` and cleared default seed movies and orphaned people.
- `index.html`, `movie.html`, `js/app.js`, `sw.js`, & `project_state.md` — Added clean zero-movie hero/rail empty states, bumped SW cache to `cinehub-v1.28.0`, and logged Part 33 (`Last Updated: 2026-11-26`).

---

### Phase 10 Post-Verification Part 34: 100% DB-Driven Filters, 6-Category Quick-Filter Bar, Slot Auto-Fill & Inline `+ Add Custom` Editors [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | 100% DB-Driven 8-Dropdown Catalog Filters Popover (`js/taxonomy.js`, `js/app.js`, `js/admin.js`, `index.html`, `admin.html`: extracted `collectCatalogFilterPools()` so all 8 dropdowns—Story Genre, Format & Medium, Film Industry, Age Rating, Production Scale, Sub-Genre / Tag, Language, and Release Year—populate exclusively from live published DB titles and show only `All ...` when empty) | [x] DONE |
| 2 | 6-Category Quick-Filter Bar, Top Nav Languages & People Filter Bar (`js/homepage-defaults.js`, `js/app.js`, `js/admin.js`, `index.html`, `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `server/data/homepage-config.json`: removed all hardcoded pill/language/people lists, upgraded `genrePills` to typed `{ category, value, label }` objects across all 6 taxonomy categories with built-in non-removable `All` & `All Stars`, pruned dead zero-match pills/languages/person filters on Public Home Page, and cleared legacy config pills/languages while keeping Social & Footer config) | [x] DONE |
| 3 | Smart Slot-Limited Auto-Fill (`7 / 9 / 7`) & Dismissed Tracking (`js/homepage-defaults.js`, `server/routes/homepageRoutes.js`, `server/routes/movieRoutes.js`, `server/routes/peopleRoutes.js`, `js/admin.js`: implemented `autoFillHomePageConfig()` + `syncHomePageConfigAutoFill()` triggered on movie/person create/update/sync to auto-populate open slots up to 7 quick-filter pills, 9 nav languages, and 7 people filters while honoring `dismissedQuickFilters`, `dismissedNavLanguages`, `dismissedPeopleFilters` on `✕` removal) | [x] DONE |
| 4 | Movie Editor (SS6) & People Manager `+ Add Custom` Everywhere (`admin.html`, `css/admin.css`, `js/admin.js`, `sw.js`: added glassmorphic inline `+ Add Custom` controls across Official Genres, Film Industry, Audience Age Rating, Format & Medium, Production Scale, Sub-Genres, and a floating multi-select Language picker on Specs & Audio—zero `window.prompt()`; added custom Roles & Industries support in People Manager Modal; bumped SW cache to `cinehub-v1.29.0`) | [x] DONE |

**Files modified in this update:**
- `js/taxonomy.js` & `js/homepage-defaults.js` — Added DB-only pool extractors (`collectCatalogFilterPools`, `collectPeoplePools`), typed pill normalization, slot caps (`7/9/7`), empty defaults, and `autoFillHomePageConfig()`.
- `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `server/routes/movieRoutes.js`, `server/routes/peopleRoutes.js`, & `server/data/homepage-config.json` — Added `Mixed` typed `genrePills` + `dismissed*` persistence, automatic backend slot auto-fill on publish/edit/sync, and cleared legacy hardcoded config lists.
- `index.html`, `js/app.js`, `admin.html`, `css/admin.css`, `js/admin.js`, `sw.js`, & `project_state.md` — Wired 100% DB-driven public/admin filters, categorized builder `+ Add Filter`, dead-pill pruning, glassmorphic inline `+ Add Custom` across all 7 Movie Editor classification fields + People Manager, bumped SW cache to `cinehub-v1.29.0`, and logged Part 34 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 35: Fix Home Initialization Crash in `populateImdbExplorerSelects()` & Add Section Render Guards [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Fixed `populateImdbExplorerSelects()` Runtime Crash (`js/app.js`: converted `populateImdbExplorerSelects()` from removed static taxonomy constants (`COMMON_MICRO_TAGS`, `OFFICIAL_GENRES`, `FORMAT_MEDIUMS`, `FILM_INDUSTRIES`, `AUDIENCE_RATINGS`, `PRODUCTION_SCALES`) to `collectCatalogFilterPools(movies)` so it populates from live DB pools and no longer throws a `ReferenceError` that halted Hero, Quick-Filter Pills, Language Hover Cards, Social Bar, Trending, `All`, and `Find Your Favorite Person` rendering) | [x] DONE |
| 2 | Isolated Section Render Guards & SW Cache Bump (`js/app.js`, `sw.js`, `project_state.md`: wrapped independent `initApp()` UI render calls in `runSafeStep()` guards so optional blocks cannot freeze the page on skeletons, bumped `sw.js` cache to `cinehub-v1.30.0`, and verified `node --check` + live `12 Angry Men` DB hydration cleanly) | [x] DONE |

**Files modified in this update:**
- `js/app.js` — Switched `populateImdbExplorerSelects()` to DB-driven `collectCatalogFilterPools(movies)` and added `runSafeStep()` guards around each Home render section.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.30.0` and logged Part 35 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 36: `8-Category Catalog Filters` Quick-Filter Expansion & YouTube/Embed Video Player Support [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | `8-Category Catalog Filters` Across Quick-Filter Bar, Picker & Auto-Fill (`js/taxonomy.js`, `js/homepage-defaults.js`, `index.html`, `movie.html`, `admin.html`, `js/app.js`, `js/admin.js`: renamed all catalog filter headings from `6-Category` to `8-Category Catalog Filters` and expanded `QUICK_FILTER_CATEGORIES`, `collectCatalogFilterPools().ranked`, `movieMatchesQuickFilter()`, `autoFillHomePageConfig()`, Admin `+ Add Filter` picker, and Public Home pill clicks to support `language` and `releaseYear` alongside the 6 taxonomy categories) | [x] DONE |
| 2 | Automatic YouTube & Iframe Embed Playback (`admin.html`, `js/admin.js`, `js/player.js`, `css/player.css`: updated Primary Stream & Server Mirror fields to accept `.m3u8, .mp4, or YouTube/Embed URL` with smart type auto-detection; updated `getYouTubeEmbedUrl()` to `youtube-nocookie.com/embed/VIDEO_ID?autoplay=1&rel=0&modestbranding=1`, added `resolveStreamPlayback()` + `activateStreamSource()` + `syncEmbedShellControls()` so embeds play cleanly inside the persistent draggable/fullscreen shell while keeping top drag bar, title/source badge, server switcher, Watchlist Heart, Mini-Player toggle & Close `×` active and cleanly tearing down previous `<video>`/`hls.js`/`<iframe>` on source switches) | [x] DONE |
| 3 | Cache Bump & State Log (`sw.js`, `project_state.md`: bumped SW cache to `cinehub-v1.31.0` and logged Part 36 (`Last Updated: 2026-11-27`)) | [x] DONE |

**Files modified in this update:**
- `js/taxonomy.js`, `js/homepage-defaults.js`, `index.html`, `movie.html`, `js/app.js`, & `js/admin.js` — Upgraded Quick-Filter Pills, Admin picker, Auto-Fill, and labels to full 8-Category Catalog Filters (`Language` & `Release Year` included).
- `admin.html`, `js/admin.js`, `js/player.js`, `css/player.css`, `sw.js`, & `project_state.md` — Added YouTube & iframe embed stream playback/server switching inside the persistent player shell, bumped SW cache to `cinehub-v1.31.0`, and logged Part 36 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 37: Hero Spotlights Manager, Smooth Horizontal Auto-Swipe Carousel & Site-Wide Zero-CLS Atomic Filtering [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Admin `★ Manage Spotlights` Modal & Backend `heroSpotlight` Config (`server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `server/data/homepage-config.json`, `js/homepage-defaults.js`, `admin.html`, `css/admin.css`, `js/admin.js`: extended `HomePageConfig` with structured `heroSpotlight` `{ mode, maxItems, intervalSeconds, categoryKey, categoryValue, manualIds }`; built dark glassmorphism Manage Spotlights dialog supporting Automatic, Trending, DB-driven 8-Category Filter, and Manual Selection with search/reorder/overflow preview, bidirectional sync with `Set as Hero` / Movie Editor `Hero Spotlight` toggle, and automatic fallback to `automatic` when manual/category yields `0` titles) | [x] DONE |
| 2 | Smooth Horizontal Hero Carousel & Low-Data Lazy Window (`index.html`, `css/layout.css`, `js/app.js`: refactored Hero Spotlight Banner to `.hero__viewport > .hero__track` horizontal flex carousel using `translate3d(-idx * 100%, 0, 0)` with `0.65s cubic-bezier(0.22, 1, 0.36, 1)` transitions, hover/focus pause, mobile touch swipe drag/snap, arrow/dot timer reset respecting `intervalSeconds`, and Low-Data friendly neighbor-only backdrop loading) | [x] DONE |
| 3 | Site-Wide Zero Layout Shift (CLS) via Height Locking, CSS Skeletons & Atomic Swap (`css/glassmorphism.css`, `css/layout.css`, `css/admin.css`, `js/app.js`, `js/admin.js`, `js/search.js`, `sw.js`: added explicit `min-height` & `aspect-ratio` rules across hero/posters/avatars/rails/grids, pure-CSS person & table skeleton placeholders, instant in-memory filtering on `Find Your Favorite Person`, and height-locked `DocumentFragment` + `replaceChildren()` atomic swaps via `atomicSwapChildren()` eliminating flicker and footer jumps; bumped SW cache to `cinehub-v1.32.0`) | [x] DONE |

**Files modified in this update:**
- `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `server/data/homepage-config.json`, & `js/homepage-defaults.js` — Added `heroSpotlight` schema, normalization (`normalizeHeroSpotlightConfig`), and resolver (`resolveHeroSpotlightMovies`) with automatic fallback.
- `admin.html`, `css/admin.css`, & `js/admin.js` — Built `★ Manage Spotlights` modal UI, 4 source modes, 8-category DB value dropdowns, manual curator & preview strip, two-way `manualIds` <-> `isFeatured` sync, and Zero-CLS table skeleton rows + atomic swaps.
- `index.html`, `css/layout.css`, `css/glassmorphism.css`, `js/app.js`, `js/search.js`, `sw.js`, & `project_state.md` — Implemented GPU-accelerated horizontal hero carousel with neighbor-only backdrop loading and touch swipe, added site-wide Zero-CLS CSS bounds, pure-CSS skeletons, and atomic fragment swaps, bumped SW cache to `cinehub-v1.32.0`, and logged Part 37 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 38: Fix `Manage Spotlights` Save Pipeline & Liquid-Smooth Infinite-Loop Rounded Hero Carousel [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Fix `Apply & Save Live` Save Pipeline in `★ Manage Hero Spotlights` (`js/admin.js`, `admin.html`, `js/homepage-defaults.js`, `server/routes/homepageRoutes.js`, `js/app.js`, `sw.js`: hoisted `saveHomePageConfigAdmin` out of `initHomePageBuilder()` so `initManageSpotlightsModal()` no longer throws `ReferenceError`; read live `<select>` values directly and stripped accidental `" (N)"` counts; returned `{ ok, data, error }` with inline `#spotlight-modal-status` error display keeping modal open on failure; added `Cache-Control: no-store` on `GET /api/v1/homepage-config`, `{ cache: 'no-store' }` on fetches, and bypassed `/api/` stale-while-revalidate caching in `sw.js`) | [x] DONE |
| 2 | Seamless Infinite-Loop Boundary Clone Hero Carousel (`js/app.js`: built `[cloneOfLast, ...realSlides, cloneOfFirst]` initialized silently at track index `1`; moving forward from last real slide glides onto `cloneOfFirst` and silently resets via `is-no-transition` + reflow on `transitionend` + `1380ms` fallback timer; symmetric backward wrap via `cloneOfLast`; rapid-click protection; keeps boundary clones lazy-attached in neighbor window; `slides.length <= 1` stays completely static) | [x] DONE |
| 3 | Liquid-Smooth `1.25s` Glide Physics & Rounded Non-Boxy Slides (`css/layout.css`, `index.html`, `js/app.js`, `sw.js`, `project_state.md`: refined track transition to `1.25s cubic-bezier(0.16, 1, 0.3, 1)` with subtle backdrop wrapper zoom `scale(1.035) -> scale(1)` and content fade/slide ease; wrapped hero slide surfaces in `.hero__slide-surface` with `24px`/`16px` rounded corners, horizontal `mask-image` edge feathering, and radial vignette; bumped `sw.js` to `cinehub-v1.33.0` and logged Part 38 (`Last Updated: 2026-11-27`)) | [x] DONE |

**Files modified in this update:**
- `js/admin.js`, `admin.html`, `js/homepage-defaults.js`, `server/routes/homepageRoutes.js`, & `sw.js` — Fixed top-level `saveHomePageConfigAdmin` scope, live select sync, inline error status, cache-bypassed `/api/v1/homepage-config` persistence, and bumped SW cache to `cinehub-v1.33.0`.
- `index.html`, `css/layout.css`, `js/app.js`, & `project_state.md` — Built infinite-loop `[cloneOfLast, ...realSlides, cloneOfFirst]` carousel, `1.25s` liquid glide physics, sleek rounded `.hero__slide-surface` cards, and logged Part 38 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 39: Full-Bleed Zero-Crease Hero Framing, Multi-Hero `Set as Hero` Sync & Automatic Mode Reset [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Restore Full-Bleed Edge-to-Edge Hero & Zero Bottom Crease (`index.html`, `css/layout.css`, `js/app.js`: removed boxed `.hero__slide-surface` container, margins, border, and card `box-shadow`; added tall multi-stop bottom gradient blending seamlessly into `var(--bg-main)` plus feathered horizontal `mask-image` edges and soft top-corner contour during `1.25s` liquid glides) | [x] DONE |
| 2 | Multi-Movie `Set as Hero` Sync & Automatic Fallback (`server/routes/movieRoutes.js`, `js/admin.js`: removed the 4 `isFeatured: false` wipe blocks on `POST`/`PUT` so multiple movies stay hero-featured simultaneously; wired `Set as Hero` ON -> adds to `manualIds` and switches `heroSpotlight.mode` to `'manual'`, and toggle OFF -> removes from `manualIds` and falls back to `'automatic'` when `0` remain) | [x] DONE |
| 3 | Fix Nav-Button Focus Auto-Swipe Trap & Reset Persisted Mode to `'automatic'` (`js/app.js`, `server/data/homepage-config.json`, MongoDB `HomePageConfig`, `sw.js`, `project_state.md`: fixed `focusin` locking auto-swipe after arrow/dot clicks, added `visibilitychange` loop recovery, reset DB `heroSpotlight.mode` back to `'automatic'` (`maxItems: 5`, `intervalSeconds: 6`) showing all published movies, bumped SW cache to `cinehub-v1.34.0`, and logged Part 39 (`Last Updated: 2026-11-27`)) | [x] DONE |

**Files modified in this update:**
- `index.html`, `css/layout.css`, & `js/app.js` — Restored 100% edge-to-edge hero framing with zero bottom crease, feathered side edges during horizontal glide, fixed arrow/dot click focus trap on auto-swipe, and added `visibilitychange` safety recovery.
- `server/routes/movieRoutes.js` & `js/admin.js` — Enabled multi-movie `isFeatured`/`isHero` persistence and automatic `'manual'` / `'automatic'` spotlight mode switching cleanly synced with `manualIds`.
- `server/data/homepage-config.json`, `sw.js`, & `project_state.md` — Reset live MongoDB + JSON `heroSpotlight.mode` to `'automatic'`, bumped SW cache to `cinehub-v1.34.0`, and logged Part 39 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 40: Dual Seamless Hero Bottom Fade, Deterministic Auto-Swipe `setTimeout` & Strict Mode-Aware Hero Active Sync [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Dual Seamless Bottom Blend Eliminating Edge Crease (`css/layout.css`: added static bottom `.hero::after` scrim, `.hero__backdrop-wrapper::after` 45% multi-stop fade to `var(--bg-main)` `#0a0d14`, nested vertical bottom alpha mask `linear-gradient(to bottom, #000 0%, #000 68%, transparent 96%)` on `img.hero__backdrop` + horizontal side feathering on `.hero__backdrop-wrapper`, and zero top/bottom borders or shadows) | [x] DONE |
| 2 | Deterministic Single `setTimeout` Auto-Swipe Timer (`js/app.js`: replaced `setInterval` with `scheduleNextAutoSwipe()` counting exact `intervalSeconds * 1000` after `finishTransition()` settles, clean `mouseenter`/`mouseleave` `isHoverPaused` without interrupting in-flight glides, touch/tab visibility pause & recovery, and strict `transitionend` + `1400ms` safety timer) | [x] DONE |
| 3 | Strict Mode-Aware `Hero Active` & `Hero Spotlight` Toggle Sync (`js/admin.js`, `server/routes/homepageRoutes.js`, `server/routes/movieRoutes.js`, `sw.js`, `project_state.md`: added `isMovieHeroActiveForConfig()` so non-manual modes never render orange `Hero Active` / `HERO` badges or checked toggles, cleared `manualIds` and all `isFeatured` flags when saving non-manual modes, wired single/multi manual selection + `maxItems` cap + auto fallback to `'automatic'` on empty, purged stale hero flags, bumped SW cache to `cinehub-v1.35.0`, and logged Part 40 (`Last Updated: 2026-11-27`)) | [x] DONE |

**Files modified in this update:**
- `css/layout.css` & `js/app.js` — Applied dual seamless bottom blend (nested vertical + horizontal masks + `::after` fade scrims) and deterministic single `setTimeout` post-transition auto-swipe with clean `isHoverPaused`.
- `js/admin.js`, `server/routes/homepageRoutes.js`, `server/routes/movieRoutes.js`, `sw.js`, & `project_state.md` — Enforced mode-aware `Hero Active` / Movie Editor toggle state machine, cleared stale non-manual hero flags, bumped SW cache to `cinehub-v1.35.0`, and logged Part 40 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 41: AdBlock Audit, Hero Carousel & Social Orange Outlines, Hero YouTube Trailer Button & Card Watchlist Heart Sync [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | AdBlock Implementation Audit (`js/adblock.js`, `index.html`, `movie.html`, `admin.html`: audited Vector 1 DOM bait & Vector 2 Google Ads network probe + `setProxyMode(true)` + dismissible `#adblock-modal`; confirmed `navigator.brave` Brave Shields detection and non-dismissible blocking wall + re-check are absent, so Admin Wall Toggle was intentionally deferred per spec) | [x] DONE |
| 2 | Subtle Orange Borders on Hero Carousel Pill & Social Buttons (`css/layout.css`: added `1px solid rgba(var(--primary-accent-rgb), 0.35)` + soft orange glow to `.hero__carousel-nav` and `1px solid rgba(var(--primary-accent-rgb), 0.38)` resting outline to `.social-pill`; switched `.social-pill:hover, :focus-visible` strictly to `border-color: var(--brand-color)` and `outline: none` with zero orange leak) | [x] DONE |
| 3 | Hero Spotlight YouTube `Trailer` Button (`index.html`, `js/homepage-defaults.js`, `js/player.js`, `js/app.js`: added matching `.btn--trailer` button between `Watch Now` and `More Info` on every Hero slide, hidden when `trailerUrl` is empty, registered `trailer` in `DEFAULT_HERO_ELEMENTS` right after `watch`, wired `playTrailer(movie)` & `cinehub:playervisibility` events to pause/resume Hero auto-swipe cleanly) | [x] DONE |
| 4 | Top-Left Watchlist Heart Toggle Across All Cards (`css/layout.css`, `css/movie-page.css`, `js/app.js`, `js/movie-page.js`, `js/search.js`, `sw.js`, `project_state.md`: added circular glassmorphic `.card-watchlist-btn` on top-left of `buildMovieCard()`, `renderContinueWatchingRail()`, `renderRelatedMovies()`, and compact `.search-item__watchlist-btn` in search dropdown rows with `e.preventDefault(); e.stopPropagation();` + real-time `cinehub:watchlistchange` state sync across all visible UI; bumped SW cache to `cinehub-v1.36.0` and logged Part 41 (`Last Updated: 2026-11-27`)) | [x] DONE |

**Files modified in this update:**
- `css/layout.css` & `css/movie-page.css` — Added Hero nav/social orange resting borders with brand-only hover/focus, `.card-watchlist-btn`, `.search-item__watchlist-btn`, and `.related-card` layout styling.
- `index.html`, `js/homepage-defaults.js`, `js/player.js`, & `js/app.js` — Added Hero Spotlight `Trailer` button (`playTrailer`), Hero Builder action slot, trailer auto-swipe pause listener, and top-left Watchlist Heart toggles with live `cinehub:watchlistchange` sync.
- `js/movie-page.js`, `js/search.js`, `sw.js`, & `project_state.md` — Synced `toggleWatchlist` event dispatch, added top-left heart toggles to `movie.html` related cards and search dropdown rows, bumped SW cache to `cinehub-v1.36.0`, and logged Part 41 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 42: Non-Dismissible AdBlock & Brave Shields Hard Wall + Admin Header ON/OFF Toggle [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | DB-Persisted `adBlockWallEnabled` Flag (`server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `server/data/homepage-config.json`, `js/homepage-defaults.js`: added boolean `adBlockWallEnabled` defaulting to `false` across schema, normalizer, defaults, API persistence & JSON seed config) | [x] DONE |
| 2 | Admin CMS Header `AdBlock Wall` Toggle Pill (`admin.html`, `css/admin.css`, `js/admin.js`: added `#admin-adblock-toggle-btn` next to `Security` and `Lock` showing neutral glass when OFF and glowing amber/orange when ON, persisted via `PUT /api/v1/homepage-config` with `credentials: 'include'` and status toast; admin routes strictly exempt from AdBlock wall) | [x] DONE |
| 3 | Non-Dismissible Hard Wall & Brave Shields Detection (`js/adblock.js`, `css/layout.css`, `index.html`, `movie.html`, `js/app.js`, `js/movie-page.js`: gated execution strictly on `adBlockWallEnabled === true`, combined EasyList DOM bait + online-guarded network probe (`navigator.onLine`), detected Brave via `navigator.brave.isBrave()` for Lion Shields step-by-step instructions, removed dismiss/`sessionStorage` bypass, added scroll/playback lock + `Escape` blocker + `MutationObserver` tamper guard + working `I've Disabled AdBlock — Re-check` button) | [x] DONE |
| 4 | Verification & Cache Bump (`sw.js`, `project_state.md`: bumped SW cache to `cinehub-v1.37.0`, verified `node --check` on all edited JS modules, verified `adBlockWallEnabled` round-trip persistence across API & reloaded server state, and logged Part 42 (`Last Updated: 2026-11-27`)) | [x] DONE |

**Files modified in this update:**
- `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `server/data/homepage-config.json`, & `js/homepage-defaults.js` — Persisted boolean `adBlockWallEnabled` flag (default `false`) across MongoDB, JSON, and normalizers.
- `admin.html`, `css/admin.css`, & `js/admin.js` — Added `#admin-adblock-toggle-btn` pill in Admin CMS top header with live `PUT /api/v1/homepage-config` persistence and toast feedback.
- `js/adblock.js`, `css/layout.css`, `index.html`, `movie.html`, `js/app.js`, `js/movie-page.js`, `sw.js`, & `project_state.md` — Built non-dismissible AdBlock & Brave Shields Hard Wall gated on `adBlockWallEnabled`, bumped SW cache to `cinehub-v1.37.0`, and logged Part 42 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 43: Fix Home Page ES Module Freeze via `client-guard.js` Rename & Isolated Dynamic Boot [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Diagnose Root Cause of Home Page Freeze (`js/app.js`, `js/catalog.js`, `js/player.js`, `js/movie-page.js`, `sw.js`: identified static top-level ES module imports of `adblock.js` across 4 boot modules + `STATIC_ASSETS` cache entry; when AdBlockers/Brave Shields block requests matching `/adblock.js`, the module graph aborts before `initApp()` runs, freezing `index.html` on the skeleton shell) | [x] DONE |
| 2 | Rename to `js/client-guard.js` & Remove Dead Proxy Imports (`js/client-guard.js`, `js/catalog.js`, `js/player.js`, `js/app.js`, `js/movie-page.js`, `index.html`, `movie.html`: moved `js/adblock.js` -> `js/client-guard.js` exporting `initClientGuard` + legacy `initAdblockDetection`, removed unused static `proxyFetch`/`proxyUrl` imports from `catalog.js` & `player.js`, and eliminated all references to `adblock.js`) | [x] DONE |
| 3 | Isolated Post-Hydration Dynamic Import & Cache Reset (`js/app.js`, `js/movie-page.js`, `sw.js`, `project_state.md`: loaded `./client-guard.js` inside defensive `try { await import('./client-guard.js'); ... } catch {}` AFTER homepage hydration and only when `adBlockWallEnabled === true`, bumped SW cache to `cinehub-v1.38.0`, verified all JS imports/exports + `node --check` + HTTP `200` across pages/scripts/APIs, and logged Part 43 (`Last Updated: 2026-11-27`)) | [x] DONE |

**Files modified in this update:**
- `js/client-guard.js` (renamed from `js/adblock.js`) — Neutral non-filterlisted filename with `initClientGuard` export alongside Hard Wall helpers.
- `js/catalog.js` & `js/player.js` — Removed dead static imports of `adblock.js` (`proxyFetch` / `proxyUrl`) from boot-critical modules.
- `js/app.js`, `js/movie-page.js`, `index.html`, `movie.html`, `sw.js`, & `project_state.md` — Isolated dynamic guard loading behind `adBlockWallEnabled === true` post-hydration, replaced SW asset path & bumped cache to `cinehub-v1.38.0`, and logged Part 43 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 44: SW Network-First HTML/JS Fix & 3-Signal Brave Shields Detection [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Diagnose Missing `client-guard.js` Request in Brave (`sw.js`, `js/app.js`, `js/movie-page.js`: identified `sw.js` `Stale-While-Revalidate` on `/` `.html` and `.js` causing active browsers to execute cached pre-update `app.js` bundles even after config updates; switched document & JS routes in `sw.js` to **Network-First with Cache Fallback**, registered `sw.js` with `{ updateViaCache: 'none' }`, wrapped `restorePersistentPlayerState()` in `runSafeStep`, and loaded `./client-guard.js?v=1.39.0` with explicit cache-bust query when `adBlockWallEnabled === true`) | [x] DONE |
| 2 | Upgrade 3-Signal Brave Shields Detection (`js/client-guard.js`: added `checkAdScriptProbe()` injecting `adsbygoogle.js` to catch Brave Shields Standard mode empty `200 OK` surrogate stubs, added `checkNetworkProbe()` testing `securepubads.g.doubleclick.net/tag/js/gpt.js` & `static.ads-twitter.com/uwt.js` under `navigator.onLine === true` guard, preserved multi-class cosmetic DOM bait `checkDomBait()`, and ensured wall only activates when a real probe fails so lowering Brave Shields unlocks access cleanly on Re-check) | [x] DONE |
| 3 | Verify Persistence, Cache Bump & Live Checks (`sw.js`, `project_state.md`: bumped SW cache to `cinehub-v1.39.0`, verified `node --check` on all JS files, verified `adBlockWallEnabled` round-trip persistence via live MongoDB/API/JSON stack + restored clean state, and logged Part 44 (`Last Updated: 2026-11-27`)) | [x] DONE |

**Files modified in this update:**
- `sw.js` — Switched `/` `.html` & `.js` routes to Network-First with Cache Fallback, bypassed cross-origin ad probes cleanly, and bumped SW cache to `cinehub-v1.39.0`.
- `js/app.js` & `js/movie-page.js` — Added `updateViaCache: 'none'` on SW registration, protected `restorePersistentPlayerState` in `runSafeStep`, and cache-busted `./client-guard.js?v=1.39.0` dynamic import.
- `js/client-guard.js` & `project_state.md` — Implemented 3-signal Brave Shields & AdBlock detection (`checkDomBait`, `checkAdScriptProbe`, `checkNetworkProbe`), clean unlock flow, and logged Part 44 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 45: Strict `/api/` Network-Only SW, Anti-Stretch Grid Alignment & Mobile Keyboard Popover Fixes [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Bug #1: Strict `/api/` Network-Only SW & Immediate Non-Blocking Guard Boot (`sw.js`, `js/app.js`, `js/movie-page.js`, `js/client-guard.js`: eliminated `API_CACHE` so ALL `/api/*` requests bypass Service Worker cache and stay 100% live-network; added `?t=${Date.now()}` + `no-store` to `/api/v1/homepage-config`, moved isolated `import('./client-guard.js?v=1.40.0')` immediately after `activeHomePageConfig` resolves with `[Cinehub Guard] AdBlock Wall active — running probe` diagnostics, and bumped SW cache to `cinehub-v1.40.0`) | [x] DONE |
| 2 | Bug #2: Anti-Stretch Grid Alignment & Safe `atomicSwapChildren` (`css/layout.css`, `css/movie-page.css`, `js/app.js`, `js/admin.js`: added `align-items: start; align-content: start;` across `.people-directory-grid`, `.all-catalog-grid-rail`, `.movies-grid`, `.people-grid`, `.movie-grid`, `.catalog-grid` and `height: auto; align-self: start;` on cards; fixed overlapping `rAF` lock trap so temporary `minHeight` never gets captured into `prevMinHeight` or stranded on filtered/searched grids) | [x] DONE |
| 3 | Bug #3: Mobile Virtual-Keyboard Safe Admin Popovers & Select Menus (`js/admin.js`, `js/glass-select.js`, `js/countries.js`, `css/admin.css`, `css/glassmorphism.css`: prevented height-only `resize`, software-keyboard `scroll`/`blur`, and same-tap `pointerdown` races from closing `+ Add Filter`, `+ Add Language`, `+ Add Social`, Filters, Country/Language pickers, or Glass Selects; rendered mobile `<= 768px` popovers as fixed `70dvh` viewport-safe overlays using `visualViewport.height` above the keyboard) | [x] DONE |
| 4 | Live Verification & Cache Bump (`sw.js`, `project_state.md`: verified `node --check` across all edited JS modules, balanced braces across CSS files, verified `GET /api/v1/homepage-config` returns `adBlockWallEnabled: true` cleanly, and logged Part 45 (`Last Updated: 2026-11-27`)) | [x] DONE |

**Files modified in this update:**
- `sw.js`, `js/app.js`, `js/movie-page.js`, & `js/client-guard.js` — Made `/api/*` 100% network-only in SW (`cinehub-v1.40.0`), ran immediate non-blocking guard probe when `adBlockWallEnabled === true`, and added `[Cinehub Guard]` log.
- `css/layout.css`, `css/movie-page.css`, `js/app.js`, & `js/admin.js` — Fixed stretched person/movie grid cards via `align-items/content: start` and eliminated stranded temporary `minHeight` locks in `atomicSwapChildren`.
- `js/admin.js`, `js/glass-select.js`, `js/countries.js`, `css/admin.css`, `css/glassmorphism.css`, & `project_state.md` — Fixed mobile keyboard closing/clipping on Admin popovers and custom pickers, and logged Part 45 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 46: 4-Probe Anti-Surrogate Brave Shields Upgrade & `/ads/prebid-ads.js` Bait Endpoint [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Local EasyList Bait Script Endpoint (`server/server.js`, `sw.js`: added `GET /ads/prebid-ads.js` returning `window.__cinehubAdBaitLoaded = true;` with `application/javascript` + `Cache-Control: no-store`, and ensured `sw.js` `v1.41.0` bypasses `/ads/*` & third-party probes strictly) | [x] DONE |
| 2 | 4-Probe Anti-Surrogate & Non-Surrogated Guard (`js/client-guard.js`, `js/app.js`, `js/movie-page.js`: removed duplicate logs, ran 4 independent signals: local `/ads/prebid-ads.js` load/execution check, non-surrogated ad endpoints `adservice.google.com`, `ads.pubmatic.com`, `pixel.advertising.com` with backend reachability guard, `adsbygoogle.js` Resource Timing (`< 1500B` surrogate) + API signature check, and cosmetic DOM bait `adsbox pub_300x250 text-ad banner_ad ad-unit`; emits single structured `[Cinehub Guard] Probe results:` log and triggers strictly from real probe failures so turning Brave Shields DOWN unlocks cleanly on Re-check) | [x] DONE |
| 3 | Verification & Docs (`sw.js`, `project_state.md`: restarted Express daemon, verified `node --check` across all modified files, verified live `GET /ads/prebid-ads.js` returns `200`, bumped SW cache to `cinehub-v1.41.0`, and logged Part 46 (`Last Updated: 2026-11-27`)) | [x] DONE |

**Files modified in this update:**
- `server/server.js` — Added local `GET /ads/prebid-ads.js` EasyList bait endpoint with `no-store` cache headers.
- `js/client-guard.js`, `js/app.js`, `js/movie-page.js`, `sw.js`, & `project_state.md` — Implemented 4-probe Brave Shields & surrogate detection with single structured DevTools log, bypassed `/ads/*` & bumped SW cache to `cinehub-v1.41.0`, and logged Part 46 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 47: Site-Wide Elimination of Native `<select>` Leaks & Automatic Observer Upgrades [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Hide Native `<select>` Completely (`css/glassmorphism.css`, `js/glass-select.js`: changed `.glass-select__native` from clip/1px box to `display: none !important; visibility: hidden !important; width: 0 !important; height: 0 !important; pointer-events: none !important;`, added inline `display: none` + `focus` redirect onto custom trigger, and safely handled any future `required` attributes on form submit) | [x] DONE |
| 2 | Global `<label>`-to-Trigger Routing (`js/glass-select.js`: added capture-phase `click` handler intercepting `<label for="...">` and wrapping `<label><select>...</select></label>`, calling `preventDefault()`/`stopPropagation()` and opening the custom `.glass-select` menu cleanly without ever activating OS popups) | [x] DONE |
| 3 | Early Initialization & Live `MutationObserver` Auto-Upgrades (`js/glass-select.js`, `js/app.js`, `js/movie-page.js`, `sw.js`, `project_state.md`: added `initGlobalGlassSelectObserver()` to upgrade dynamically injected `<select>` elements automatically unless opted out with `data-native-select="true"`, synced dynamic `<option>`/`disabled` mutations cleanly, invoked `enhanceAllGlassSelects(document)` immediately on boot across pages, bumped SW cache to `cinehub-v1.42.0`, verified `node --check` + zero `<select>` leaks across HTML/JS, and logged Part 47 (`Last Updated: 2026-11-27`)) | [x] DONE |

**Files modified in this update:**
- `css/glassmorphism.css` & `js/glass-select.js` — Replaced 1px native `<select>` clipping with `display: none !important`, routed `<label>` clicks directly to custom triggers, added `MutationObserver` auto-upgrade & dynamic sync, and safeguarded keyboard/mobile interactions.
- `js/app.js`, `js/movie-page.js`, `sw.js`, & `project_state.md` — Upgraded static selects immediately at page boot, bumped SW cache to `cinehub-v1.42.0`, and logged Part 47 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 48: Unified Frosted-Glass & GPU-Lite Low-Data Dropdown Design System [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Centralized `Films`-Derived Surface Tokens (`css/variables.css`, `js/data-mode.js`: extracted `--surface-dropdown-bg`, `--surface-dropdown-blur`, `--surface-dropdown-border`, `--surface-dropdown-shadow`, `--surface-dropdown-radius`, `--surface-dropdown-item-hover`, and `--surface-dropdown-divider` from `.nav-lang-card`; synced `low-data-mode` class + `data-low-data` across `<html>` and `<body>`) | [x] DONE |
| 2 | Unified Floating Dropdowns & Popovers Site-Wide (`css/glassmorphism.css`, `css/layout.css`, `css/player.css`, `css/admin.css`: refactored `.nav-lang-card`, `.search-dropdown` desktop + mobile, `.watchlist-popover`, `.filters-popover`, `#admin-filters-popover`, `.glass-dropdown`, `.glass-select__menu`, `.server-dropdown-menu`, and `.floating-lang-picker` onto the shared tokens) | [x] DONE |
| 3 | GPU-Lite Low Data Mode & Zero-Image Search Rows (`css/variables.css`, `css/glassmorphism.css`, `css/layout.css`, `css/player.css`, `js/search.js`, `sw.js`, `project_state.md`: disabled `backdrop-filter` across all dropdowns/navbars/modals/popovers under Low Data Mode using matte `#10141c`, subtle border, flat shadow, and zero transition cost; skipped `<img>` thumbnails inside `search.js` results when Low Data Mode is ON using compact initial badges; bumped SW cache to `cinehub-v1.43.0` and logged Part 48 (`Last Updated: 2026-11-27`)) | [x] DONE |

**Files modified in this update:**
- `css/variables.css`, `css/glassmorphism.css`, `css/layout.css`, `css/player.css`, & `css/admin.css` — Unified all floating dropdowns, popovers, player menus, and pickers around `--surface-dropdown-*` tokens with matte GPU-lite Low Data Mode overrides.
- `js/data-mode.js`, `js/search.js`, `sw.js`, & `project_state.md` — Synced `low-data-mode` state on `html`/`body`, replaced search result `<img>` tags with compact initial badges in Data Saver mode, bumped SW cache to `cinehub-v1.43.0`, and logged Part 48 (`Last Updated: 2026-11-27`).

---

### Phase 10 Post-Verification Part 49: Built-In Express `/api/v1/m3u8-proxy` HLS Playlist Rewriter & Segment Relay [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Built-In Express M3U8 Proxy & Relay (`server/routes/m3u8ProxyRoutes.js`, `server/server.js`: mounted `/api/v1/m3u8-proxy` forwarding parsed custom `Referer`/`User-Agent`/`Origin`/`Range` headers, unwrapping nested `localhost:8787/m3u8-proxy` links cleanly, rewriting all `.m3u8` variant playlists, media segments, `#EXT-X-KEY` & `#EXT-X-MAP` URIs recursively, streaming binary chunks with `Access-Control-Allow-Origin: *`, blocking non-HTTP schemes + private/loopback SSRF targets, and enforcing `12s` timeouts) | [x] DONE |
| 2 | Player & Admin Stream Modal Integration (`js/player.js`, `admin.html`, `js/admin.js`: rewrote `localhost:8787/m3u8-proxy` / `/m3u8-proxy` links to `${API_BASE}/api/v1/m3u8-proxy` cleanly for `hls.js` & native HLS playback, added bounded fatal network/media retry recovery, changed `#editor-stream-url` to `type="text"` accepting relative/proxied URLs, and auto-detected `m3u8-proxy` URLs in mirror server rows) | [x] DONE |
| 3 | Verification & Cache Bump (`sw.js`, `project_state.md`: explicitly bypassed `m3u8-proxy` & `.m4s` in SW and bumped cache to `cinehub-v1.44.0`, verified `node --check` on all modified JS files, verified playlist rewriting + SSRF guards + live HTTP server `/api/v1/m3u8-proxy` validation responses, and logged Part 49 (`Last Updated: 2026-11-28`)) | [x] DONE |

**Files modified in this update:**
- `server/routes/m3u8ProxyRoutes.js` & `server/server.js` — Implemented and mounted `/api/v1/m3u8-proxy` HLS playlist/key rewriter, header forwarder, Range binary relay, and SSRF protection.
- `js/player.js`, `admin.html`, `js/admin.js`, `sw.js`, & `project_state.md` — Integrated proxy URL normalization + bounded retry recovery in `hls.js` player and Admin stream modal, bumped SW cache to `cinehub-v1.44.0`, and logged Part 49 (`Last Updated: 2026-11-28`).

---

### Phase 10 Post-Verification Part 50: Customizable Welcome / Site Notice Popup + Admin 1:1 WYSIWYG Visual Editor [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Database-Persisted `welcomePopup` Config (`server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `server/data/homepage-config.json`, `js/homepage-defaults.js`: added `welcomePopup` object (`enabled: false`, `version`, `titlePrefix`, `titleHighlight`, `icon`, `messageHtml` supporting `**highlighted**`, `showGraphic`, `showProTip`, `proTipTitle`, `proTipText`, `ctaText`, `showNeverAgain`, `neverAgainLabel`) plus XSS-safe `formatWelcomeMessageHtml()` renderer) | [x] DONE |
| 2 | Public Welcome Popup & Low-Data Support (`css/layout.css`, `js/app.js`, `js/movie-page.js`: built frosted glass Welcome Popup modal with pure-CSS/SVG mini Back-Button illustration, orange PRO TIP box, `×`/CTA/`Enter`/`Escape` close, `localStorage` versioned `Never show again` persistence, automatic AdBlock Hard Wall yield, and GPU-lite solid matte `#10141c` Low Data fallback) | [x] DONE |
| 3 | Admin Header Status Button + 1:1 WYSIWYG Skeleton Editor (`admin.html`, `css/admin.css`, `js/admin.js`, `sw.js`, `project_state.md`: added `#admin-welcome-popup-btn` with live ON/OFF status dot in header next to AdBlock Wall, built 1:1 click-to-edit popup editor modal with visibility toggles & version bump on `Save & Publish Popup`, bumped SW cache to `cinehub-v1.45.0`, verified persistence & checks, and logged Part 50 (`Last Updated: 2026-11-29`)) | [x] DONE |

**Files modified in this update:**
- `server/models/HomePageConfig.js`, `server/routes/homepageRoutes.js`, `server/data/homepage-config.json`, & `js/homepage-defaults.js` — Added persisted `welcomePopup` schema, normalizer, and XSS-safe `**highlight**` formatter.
- `css/layout.css`, `js/app.js`, & `js/movie-page.js` — Implemented public Welcome Popup modal with mini SVG Back-Button graphic, Low Data matte styling, AdBlock Hard Wall yield, and versioned dismissal.
- `admin.html`, `css/admin.css`, `js/admin.js`, `sw.js`, & `project_state.md` — Added Admin header Welcome Popup button + 1:1 WYSIWYG editor modal, bumped SW cache to `cinehub-v1.45.0`, and logged Part 50 (`Last Updated: 2026-11-29`).

---

### Phase 10 Post-Verification Part 51: Hero Spotlight Pull-Back & Glide Transition + Desktop Mouse Drag Swipe [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Pull-Back & Glide GPU Slide Motion (`css/layout.css`, `js/app.js`: upgraded `.hero__track` & `.hero__backdrop-wrapper` with GPU `transform` (`scale(0.93)` <-> `scale(1)`) + `opacity` transitions synchronized with `.is-active-slide` and crisp `.hero__content` fade/slide; disabled scale/transitions cleanly under Low Data Mode for instant zero-GPU swaps) | [x] DONE |
| 2 | Desktop Mouse Click & Drag Swipe (`css/layout.css`, `js/app.js`: added left-button `mousedown`/`mousemove`/`mouseup` horizontal drag-to-advance (`>= 50px` threshold) alongside mobile touch swipe, added `.hero__viewport.is-draggable` `grab`/`grabbing` cursors & `-webkit-user-drag: none`, ignored clicks on `a`, `button`, `input`, `.btn`, `.hero__carousel-nav`, `.social-pill`, and paused/reset auto-swipe timer cleanly around manual drags) | [x] DONE |
| 3 | Verify & Cache Bump (`sw.js`, `project_state.md`: bumped SW cache to `cinehub-v1.46.0`, verified `node --check` on `js/app.js` + `sw.js` and CSS brace balance on `css/layout.css`, and logged Part 51 (`Last Updated: 2026-11-29`)) | [x] DONE |

**Files modified in this update:**
- `css/layout.css` & `js/app.js` — Implemented Hero Pull-Back & Glide GPU transitions (`scale(0.93)` <-> `scale(1)`), Low Data Mode instant swap fallback, and Desktop Mouse Click & Drag swipe with interactive control exclusions.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.46.0` and logged Part 51 (`Last Updated: 2026-11-29`).

---

### Phase 10 Post-Verification Part 52: Admin Backup & Disaster Recovery System (`rclone` + .zip Export/Restore) [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Protected Express Backup & Restore Engine (`server/routes/backupRoutes.js`, `server/server.js`, `server/package.json`, `.gitignore`: added `archiver`, `adm-zip`, `multer`; built admin-authenticated `/api/v1/backup/status`, `/settings`, `/run`, `/download`, and `/restore` backing up `manifest.json`, `movies.json`, `people.json`, `homepage-config.json`, and `server/uploads/`; added `retentionCount` cleanup, `multer` + zip-slip path-traversal protection, and hourly `startBackupScheduler()`) | [x] DONE |
| 2 | Admin Header Button & Backup Modal (`admin.html`, `css/admin.css`, `js/admin.js`: added `#admin-backup-btn` next to Welcome Popup opening `#admin-backup-modal` with manual `.zip` download, Run Server Backup Now, `rclone` path/retention/interval scheduler settings, and one-click file/recent-backup Restore with confirmation dialog) | [x] DONE |
| 3 | Verify & Cache Bump (`sw.js`, `project_state.md`: bumped SW cache to `cinehub-v1.47.0` with `/api/` strict network-only bypass, verified `node --check` + CSS brace balance + full `.zip` backup stream/extract/restore + live `/api/v1/backup/*` checks, and logged Part 52 (`Last Updated: 2026-11-29`)) | [x] DONE |

**Files modified in this update:**
- `server/routes/backupRoutes.js`, `server/server.js`, `server/package.json`, & `.gitignore` — Implemented protected `.zip` backup/restore engine, `rclone`-friendly folder retention scheduler, and ignored generated backup files.
- `admin.html`, `css/admin.css`, `js/admin.js`, `sw.js`, & `project_state.md` — Added Admin Backup header button + modal UI, bumped SW cache to `cinehub-v1.47.0`, and logged Part 52 (`Last Updated: 2026-11-29`).

---

### Phase 10 Post-Verification Part 53: PeerTube Auto-Resolver, IMDb Explorer Fixed Height & Hero Swipe Hardening [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | PeerTube Auto-Resolver & CC Menu (`server/routes/peertubeRoutes.js`, `server/routes/m3u8ProxyRoutes.js`, `server/server.js`, `js/player.js`, `css/player.css`: added SSRF-protected `GET /api/v1/peertube/resolve?url=` supporting `/w/`, `/videos/watch/`, and `/videos/embed/` URLs with HLS/MP4 & `.vtt` caption extraction routed via `/api/v1/m3u8-proxy`; updated `js/player.js` to auto-resolve PeerTube in Primary & Mirror servers without iframes, merge resolved `.vtt` tracks into `#floating-cc-dropdown`, and added keyboard/UI CC controls) | [x] DONE |
| 2 | Admin Default Stream Preset (`admin.html`, `js/admin.js`: made `Custom Stream URL` the default selected preset in Configure Video Stream & Sources and synced custom Glass Select display + PeerTube URL server type detection) | [x] DONE |
| 3 | IMDb Explorer Fixed Height (`css/layout.css`: locked `.imdb-explorer-modal` to `height: min(82vh, 660px)` desktop / `min(86vh, 640px)` mobile with pinned header/controls and scrollable `flex: 1; min-height: 0; align-content: start` body so slider drags never shift layout) | [x] DONE |
| 4 | Hero Spotlight Pointer Swipe & Lock (`js/app.js`, `css/layout.css`: unified Pointer Events (`pointerdown` + `setPointerCapture` + `window` `pointermove`/`pointerup`/`pointercancel`/`blur`) with strict transition lock, active backdrop safety, and `HERO_TRANSITION_MS + 100` (`1050ms`) fallback timer so rapid swipes/background tabs never stick mid-slide or blank) | [x] DONE |
| 5 | Verify & Cache Bump (`sw.js`, `project_state.md`: explicitly bypassed `/api/` and `peertube` in `sw.js`, bumped SW cache to `cinehub-v1.48.0`, verified JS syntax, CSS braces, and live endpoints, and logged Part 53 (`Last Updated: 2026-11-30`)) | [x] DONE |

**Files modified in this update:**
- `server/routes/peertubeRoutes.js`, `server/routes/m3u8ProxyRoutes.js`, & `server/server.js` — Added `GET /api/v1/peertube/resolve` endpoint with SSRF validation and HLS/MP4/WebVTT extraction.
- `js/player.js`, `css/player.css`, `admin.html`, & `js/admin.js` — Auto-resolved PeerTube streams natively in `hls.js`/HTML5 player, added frosted-glass CC track picker popover, and defaulted `Custom Stream URL` preset.
- `css/layout.css`, `js/app.js`, `sw.js`, & `project_state.md` — Fixed IMDb modal viewport height jump, hardened Hero Spotlight pointer swipe + transition safety timers, bumped SW cache to `cinehub-v1.48.0`, and logged Part 53 (`Last Updated: 2026-11-30`).

---

### Phase 10 Post-Verification Part 54: PeerTube Multi-Resolution Quality Switcher, Caption Proxy & Preset Removal [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | PeerTube Multi-Resolution & Caption Proxy (`server/routes/peertubeRoutes.js`: prioritized HLS `streamingPlaylists[0].playlistUrl` via `/api/v1/m3u8-proxy`; collected all MP4 `files` across `video.files` and `streamingPlaylists[].files` sorted highest->lowest resolution into `qualities: [{ label, height, url }]` with highest quality as default `streamUrl`; added SSRF-protected `GET /api/v1/peertube/caption?url=` returning `text/vtt; charset=utf-8` + `Access-Control-Allow-Origin: *`) | [x] DONE |
| 2 | Multi-MP4 Player Quality Switcher & CC Injection (`js/player.js`: updated `startDirectMp4`, `updateLiveResolutionBadge`, and `applyQualityCapping` to populate `#floating-quality-select` with all resolved MP4 resolutions, preserve `currentTime` + play state across switches, respect Low Data Mode capping, and inject proxied PeerTube `.vtt` tracks cleanly into `#floating-cc-dropdown`) | [x] DONE |
| 3 | Remove Demo Presets (`admin.html`, `js/admin.js`: completely removed `#editor-stream-preset` and all 3 demo URLs (`Mux Big Buck Bunny`, `Akamai Sintel`, `Tears of Steel`), placing the Primary Stream URL input directly at the top of the modal) | [x] DONE |
| 4 | Verify & Cache Bump (`sw.js`, `project_state.md`: bumped SW cache to `cinehub-v1.49.0`, verified JS syntax + PeerTube multi-res/caption assertions + live endpoints, and logged Part 54 (`Last Updated: 2026-11-30`)) | [x] DONE |

**Files modified in this update:**
- `server/routes/peertubeRoutes.js` & `js/player.js` — Added HLS-first + sorted multi-MP4 `qualities` array, `/api/v1/peertube/caption` VTT CORS proxy, and seamless MP4 quality switching preserving playback time/state.
- `admin.html`, `js/admin.js`, `sw.js`, & `project_state.md` — Removed all demo test stream presets, bumped SW cache to `cinehub-v1.49.0`, and logged Part 54 (`Last Updated: 2026-11-30`).

---

### Phase 10 Post-Verification Part 55: PeerTube fMP4 Proxy Hardening, Automatic MP4 Fallback & Player Pause Icon Fix [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Proxy fMP4 & PeerTube MP4 Fallback (`server/routes/m3u8ProxyRoutes.js`, `js/player.js`: upgraded `rewriteM3u8Playlist` to rewrite quoted/single-quoted/unquoted `URI=` directives including `#EXT-X-MAP`, `#EXT-X-MEDIA`, and `#EXT-X-KEY`, avoided buffering binary `.mp4`/`.m4s`/`.ts` chunks even without Content-Type, exposed `Accept-Ranges` + forwarded `206 Partial Content`/`Content-Range`; wired `triggerMp4Fallback()` inside `startHls()` so fatal HLS errors on PeerTube automatically fall back to direct multi-MP4 `qualities` preserving `currentTime`) | [x] DONE |
| 2 | Center & Control Bar Pause (`⏸`) Icon Visibility (`index.html`, `movie.html`, `css/player.css`, `js/player.js`: replaced `<rect>` SVGs with clean `<path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z"/>` with `fill="currentColor"`, added explicit SVG dimensions + `.floating-player.is-playing` / `:not(.is-playing)` visibility rules in `css/player.css`, and synced `is-paused`/`is-playing` classes + `hidden` attributes in `syncPlayIcons`) | [x] DONE |
| 3 | Verify & Cache Bump (`sw.js`, `project_state.md`: bumped SW cache to `cinehub-v1.50.0`, verified JS syntax, CSS braces, `m3u8-proxy` fMP4 `#EXT-X-MAP`/`Range`/`206` relay, and live pages, and logged Part 55 (`Last Updated: 2026-11-30`)) | [x] DONE |

**Files modified in this update:**
- `server/routes/m3u8ProxyRoutes.js` & `js/player.js` — Hardened `.m3u8` fMP4 `URI=` rewriting + `Range`/`206` binary streaming and added automatic `hls.js` -> PeerTube multi-MP4 fallback.
- `index.html`, `movie.html`, `css/player.css`, `sw.js`, & `project_state.md` — Fixed Pause (`⏸`) icon markup, CSS state rules, and SVG sizing in both center and bottom-left buttons; bumped SW cache to `cinehub-v1.50.0` (`Last Updated: 2026-11-30`).

---

### Phase 10 Post-Verification Part 56: Hero Spotlight Async Race Guard, Hidden Initial Empty Fallback & Tab Visibility Sync [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Async Catalog vs Config Race Guard (`index.html`, `js/catalog.js`, `js/app.js`: hid static `#hero-title` and `#hero-synopsis` empty fallback by default in `index.html` until catalog confirms `0` movies; blocked `applyHeroElementsConfig()` from revealing `FEATURED SPOTLIGHT` on `#hero-initial-slide` prior to Hero hydration; raised `fetchMoviesCatalog()` timeout to `8000ms` with `getCatalogFetchState()`; hoisted `renderPublicWelcomePopup()` out of `initApp()`, added `renderHeroSpotlight()` with populated-hero empty-overwrite guard + `cinehub:catalogloaded` re-hydration + 1.5s retry self-heal) | [x] DONE |
| 2 | Background-Tab & Transition Desync Hardening (`js/app.js`, `css/layout.css`: added `snapActiveSlideClean()` settling transitions immediately when `document.hidden === true` and snapping the active Hero slide to `transform: none; opacity: 1` with attached backdrop and synced dots on tab return before resuming auto-swipe; reinforced `.hero__slide.is-active-slide` visibility/transform rules in `css/layout.css`) | [x] DONE |
| 3 | Verify & Cache Bump (`sw.js`, `project_state.md`: bumped SW cache to `cinehub-v1.51.0`, verified JS syntax, CSS brace balance, and live HTML/SW/API responses on Express port `5000`, and logged Part 56 (`Last Updated: 2026-12-01`)) | [x] DONE |

**Files modified in this update:**
- `index.html`, `js/catalog.js`, `js/app.js`, & `css/layout.css` — Eliminated Hero static empty-fallback leakage during async hydration/retries and enforced clean active slide reset on `visibilitychange`.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.51.0` and logged Part 56 (`Last Updated: 2026-12-01`).

---

### Phase 10 Post-Verification Part 57: Parenthesized Age Ratings & Mandatory Resolution/Source/Re-encode Architecture [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Friendly Audience Age Ratings (`js/taxonomy.js`, `js/catalog.js`, `js/admin.js`, `server/routes/movieRoutes.js`: standardized parenthesized labels `G / U (All Ages / Family)`, `PG / PG-13 / UA (Parental Guidance / 13+)`, `R / NC-17 / A (18+ Adults Only)` via `normalizeAudienceRatingValue()` with full backward-compatible inference and filter matching) | [x] DONE |
| 2 | Stream Modal Mandatory Resolution, Source & Re-encode Transform (`admin.html`, `css/admin.css`, `js/admin.js`, `js/taxonomy.js`: removed `#dropdown-quality` auto-select in Hero Editor and kept clickable `#editor-badge-quality` pill (`Set Resolution & Source *` / live `4K UHD • WEB-DL` opening Stream modal); added unset mandatory `Video Resolution *` & ordered `Video Source *` selectors, `Re-encoded` toggle with dynamic option transformation + live preview pill, and optional `VIDEO_TECH_TAGS` chip row inside `#editor-stream-modal`) | [x] DONE |
| 3 | Schema Persistence, Strict Validation & Filters (`server/models/Movie.js`, `server/routes/movieRoutes.js`, `js/validation.js`, `index.html`, `movie.html`, `js/app.js`, `js/movie-page.js`: persisted `resolution`, `videoSource`, `effectiveSource`, `isReencoded`, `techTags`, and compact `quality` badge (`4K • WEB-DL` / `1080p • BDRip`); enforced `validateMovieStreamSelection()` in modal Apply, Publish/Save, and backend POST/PUT; added separate Resolution & Source filter dropdowns in Admin Catalog, Home Filters, and IMDb Explorer with legacy fallback; displayed full Resolution + Effective Source + tech tags on Hero & `movie.html`) | [x] DONE |
| 4 | Verify & Cache Bump (`sw.js`, `project_state.md`: bumped SW cache to `cinehub-v1.52.0`, verified JS syntax, CSS brace balance, taxonomy/re-encode/validation unit assertions, and live endpoints, and logged Part 57 (`Last Updated: 2026-12-01`)) | [x] DONE |

**Files modified in this update:**
- `js/taxonomy.js`, `js/validation.js`, `js/catalog.js`, `server/models/Movie.js`, & `server/routes/movieRoutes.js` — Added parenthesized age ratings, Resolution/Source/Re-encode/Tech-Tags schema, shared mandatory validator, and separate Resolution & Source filter pools.
- `admin.html`, `css/admin.css`, `js/admin.js`, `index.html`, `movie.html`, `js/app.js`, `js/movie-page.js`, `sw.js`, & `project_state.md` — Upgraded Stream modal controls, Hero status pill, compact card badges, detail badges, and separate filter dropdowns; bumped SW cache to `cinehub-v1.52.0` (`Last Updated: 2026-12-01`).

---

### Phase 10 Post-Verification Part 58: Browser Back-Nav Hero Blank Root Fix & Friendly `formatAgeRatingLabel` Badges [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Back-Navigation Hero Blank & `bfcache` Fix (`index.html`, `js/app.js`: fixed root cause where navigating to Movie view via `navigateToMovie` hid `homeView` without pausing `#hero-banner`'s auto-swipe timer or resetting transition state in `navigateToHome`, and full `pagehide`/`pageshow` lacked `bfcache` lifecycle cleanup; added `ctrl.onBackgroundPause` / `ctrl.onForegroundResume` wired to `navigateToMovie`, `navigateToHome`, `pagehide`, and `pageshow` (`event.persisted`) snapping active Hero slides to `opacity: 1; transform: none` + re-hydrating non-empty Hero if needed; hid `#hero-badge-row` on `#hero-initial-slide` so empty HTML fallback can never flash) | [x] DONE |
| 2 | User-Facing Age Restriction Badges (`js/taxonomy.js`, `js/movie-page.js`, `js/app.js`: added `formatAgeRatingLabel(rawRating)` mapping both combined buckets and individual certifications (`U`, `G`, `TV-G`, `TV-Y`, `TV-Y7`, `PG`, `TV-PG`, `PG-13`, `UA`, `U/A`, `12`, `12A`, `TV-14`, `R`, `A`, `NC-17`, `18`, `TV-MA`) cleanly; wired `movie.audienceRating || movie.certification` precedence into `#movie-certification` on both `movie.html` and `index.html` plus quick-filter pills and filter dropdowns) | [x] DONE |
| 3 | Verify & Cache Bump (`sw.js`, `project_state.md`: bumped SW cache to `cinehub-v1.53.0`, ran `node --check`, CSS brace balance, `formatAgeRatingLabel` unit assertions, and live HTTP checks, and logged Part 58 (`Last Updated: 2026-12-01`)) | [x] DONE |

**Files modified in this update:**
- `index.html`, `js/app.js`, `js/movie-page.js`, & `js/taxonomy.js` — Fixed Back-nav / `bfcache` Hero blanking with `pagehide`/`pageshow` + SPA pause/resume hooks and added shared `formatAgeRatingLabel()` badges prioritizing `audienceRating`.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.53.0` and logged Part 58 (`Last Updated: 2026-12-01`).

---

### Phase 10 Post-Verification Part 59: `movie.html` Hero Carousel Sync & `setupHeroCarousel` Self-Healing Root Fix [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Deterministic `movie.html` Reload -> Return Hero Fix (`movie.html`, `index.html`, `js/app.js`: diagnosed exact root cause where `F5` on `movie.html?id=...` loaded `movie.html` whose stale `#hero-banner` lacked `#hero-viewport`, `#hero-track`, and `#hero-home-trailer-btn`, causing `setupHeroCarousel()` (`if (!track) return;`) to silently abort while setting `renderedNonEmptyHero = true` and revealing dimmed `opacity: 0.42` `"Cinehub / No titles have been published yet..."` on logo click or `popstate` Back; synced `movie.html` 100% with `index.html`, removed static empty placeholder text from `#hero-title`/`#hero-synopsis`, added `ensureHeroTrackNode()` self-healing in `setupHeroCarousel()`, gated `renderedNonEmptyHero` on actual render success, and added `ensureHomeHeroVisibleAndHydrated()` + `150ms` post-boot/post-navigation health check) | [x] DONE |
| 2 | Verify & Cache Bump (`sw.js`, `project_state.md`: bumped SW cache to `cinehub-v1.54.0`, verified `node --check`, `index.html`/`movie.html` sync, and live Edge CDP exact reproduction (`index.html` -> movie click -> `F5` reload on `movie.html?id=...` -> BOTH Header Logo click AND Browser `history.back()`), and logged Part 59 (`Last Updated: 2026-12-01`)) | [x] DONE |

**Files modified in this update:**
- `index.html`, `movie.html`, & `js/app.js` — Synced `movie.html` SPA shell with `index.html`, stripped static empty Hero copy until JS verifies empty catalog, added `ensureHeroTrackNode()` self-healing inside `setupHeroCarousel()`, and added `150ms` `ensureHomeHeroVisibleAndHydrated()` guards on boot & Home return.
- `sw.js` & `project_state.md` — Bumped SW cache to `cinehub-v1.54.0` and logged Part 59 (`Last Updated: 2026-12-01`).

---

### Phase 10 Post-Verification Part 60: Single-Row Mobile Header & Desktop/Mobile PWA Install UX [COMPLETED ✅]

| Fix / Upgrade | Component | Status |
|---|---|---|
| 1 | Compact Single-Row Mobile Header & Desktop Install Pill (`index.html`, `movie.html`, `css/layout.css`: kept `<= 768px` header strictly single-row (`min-height: 56px`, `flex-wrap: nowrap`, `CINEHUB` left `order: 0`, right action cluster `order: 1` with `gap: 8px` of matching `36px` circular frosted-glass buttons: Data Saver icon + status dot, Watchlist `♥`, and Install `↓` with orange accent border); on Desktop (`>= 769px`) added matching `36px` `↓ Install` pill inside `.pwa-install-wrap` beside `Data Saver` & `♥` on both `index.html` and `movie.html` with full Low Data Mode matte solid fallback) | [x] DONE |
| 2 | PWA Manifest Icons & Hybrid Install Controller (`manifest.json`, `assets/icons/icon-192.png`, `assets/icons/icon-512.png`, `js/app.js`: generated true `192x192` & `512x512` PNG icons with `sharp`, updated `manifest.json` with valid `id`, `start_url`, `scope`, `display: "standalone"`, and `"purpose": "any"` PNG + SVG icons; upgraded `initPWA()` to stay visible unless running in standalone mode or after `appinstalled`, trigger `beforeinstallprompt.prompt()` natively when ready or open `#pwa-install-popover` with OS/browser install steps otherwise, and slot `.pwa-install-wrap` right beside Watchlist/Data Saver inside `applyNavbarConfig()`) | [x] DONE |
| 3 | Verify & Cache Bump (`sw.js`, `project_state.md`: cached `icon-192.png`/`icon-512.png` and bumped SW cache to `cinehub-v1.55.0`, verified `node --check`, CSS brace balance, `manifest.json` icons, and live Edge CDP checks across `1280px`, `375px`, `320px`, Low Data Mode, fallback popover, and `movie.html`, and logged Part 60 (`Last Updated: 2026-12-01`)) | [x] DONE |

**Files modified in this update:**
- `manifest.json`, `assets/icons/icon-192.png`, & `assets/icons/icon-512.png` — Added crisp `192x192`/`512x512` PNG app icons (`purpose: "any"`) and clean standalone manifest metadata for Chromium desktop & mobile installability.
- `index.html`, `movie.html`, `css/layout.css`, & `js/app.js` — Implemented single-row `36px` mobile header controls (`Data Saver + dot`, `♥`, `↓`), desktop `Install` pill aligned beside Watchlist, Low Data Mode matte fallback, standalone-only hiding, and `#pwa-install-popover` fallback guide.
- `sw.js` & `project_state.md` — Cached PNG PWA icons, bumped SW cache to `cinehub-v1.55.0`, and logged Part 60 (`Last Updated: 2026-12-01`).

---

### Phase 11: Codebase Restructuring, Deduplication & Lightweight Optimization [COMPLETED ✅]

> **Last Updated**: 2026-12-01  

| Step | Scope & Changes | Status |
|---|---|---|
| 11.1 | Read-Only Codebase Audit & Baseline Blueprint (`REFACTOR_MAP.md`: exact file weights/line counts, duplicated JS & server logic map, dependency lock list, and phased refactor roadmap) | [x] DONE |
| 11.2A | Frontend JS Orphan Removal, Shared Utils & Continue Watching Fix (`js/movie-page.js` removed, `js/ui-utils.js` & `js/ui-scroll.js` extracted, shared helpers wired into `js/app.js`, `js/player.js`, `js/admin.js`, `js/search.js`, SW cache bumped to `cinehub-v1.56.0`; followed by Continue Watching close-race regression fix snapshotting `currentMovie` metadata on player close and preventing `atomicSwapChildren` race, bumping SW cache to `cinehub-v1.57.0`) | [x] DONE |
| 11.2B | Backend Deduplication, Metadata Extraction & SSRF Proxy Guard (`server/utils/dbHelpers.js` extracted for shared `isDbConnected()`, `slugify()`, `readJsonFileSafe()`, and serialized atomic `writeJsonFileAtomic()` across 7 backend modules; `METADATA_DICTIONARY` & `fetchExternalMetadata()` moved from `server/routes/movieRoutes.js` into `server/services/metadataService.js`; duplicate `formatDurationMinutes()` & `slugify()` removed; `assertSafeUpstreamUrl()` + redirect validation enforced on `GET /api/v1/proxy` in `server/server.js`) | [x] DONE |
| 11.3 | CSS Consolidation, Dead-Rule Removal & `line-clamp` Fix (Removed dead pre-skeleton legacy classes, `.repeating-list/.repeating-row`, `.people-grid/.movie-grid/.catalog-grid`, `.social-pill--x/--threads`, `.glass-modal/.glass-pill/.glass-panel--active`, `.floating-player__unlock-btn/.gesture-indicator--*`, `.search-bar input`, and redundant scrollbar/Low-Data blocks across `css/*.css`; consolidated shared glass/dropdown/modal rules via `--surface-dropdown-*`, `--surface-modal-*`, and `--glass-card-border` while preserving triple Low Data selectors, `contain: paint` exclusions, GPU transforms, mobile single-row header, Admin 2D layout, and IMDb Explorer height; added matching standard `line-clamp` declarations at `layout.css:1467`, `layout.css:2651`, and `movie-page.css:604`; total CSS reduced by `695 lines / 13,902 bytes`) | [x] DONE |
| 11.4 | HTML Shell Unification & SW Route Sync (Registered `app.get(['/movie.html', '/movie', '/movie/:id', '/watch/:id'])` serving `index.html` above `express.static` in `server/server.js`, deleted byte-identical duplicate `movie.html` (`-1,152 lines / -67,479 B`), removed `'/movie.html'` from `STATIC_ASSETS` in `sw.js`, mapped offline `/movie.html`, `/movie/*`, `/watch/*` fallbacks to cached `'/index.html'`, and bumped SW cache to `cinehub-v1.59.0`) | [x] DONE |
| 11.5 | Final Verification & File Weight Audit (`node --check` passed on all 39 JS files (`js/`, `sw.js`, `server/`), `0` CSS brace failures (`7/7`), `0` invalid JSON files (`8/8`), Express HTTP `200` parity verified across `/`, `/index.html`, `/movie.html?id=test`, `/movie/test`, and `/watch/test`, and headless Edge CDP verified `0` console/page errors across `movie.html?id=...` F5 -> Header Logo & `history.back()`, Continue Watching persistence on Floating Player close, Low Data Mode, Desktop/Mobile headers, and `admin.html`) | [x] DONE |

#### Phase 11 Before vs. After File Weight Summary (`REFACTOR_MAP.md` Baseline vs. Final)

| Category | Before (Files / Lines / Bytes) | After (Files / Lines / Bytes) | Net Delta |
|---|---:|---:|---:|
| Root HTML Shells (`index.html`, `admin.html`) | 3 / 3,926 / 225,140 B | 2 / 2,774 / 157,661 B | **-1 file / -1,152 lines / -67,479 B** |
| Stylesheets (`css/*`) | 7 / 12,046 / 274,049 B | 7 / 11,351 / 260,147 B | **-695 lines / -13,902 B** |
| Client JS Modules (`js/*`) | 13 / 22,774 / 826,603 B | 14 / 20,392 / 741,459 B | **-2,382 lines / -85,144 B** |
| **Total Frontend (`HTML + CSS + JS`)** | **23 / 38,746 / 1,325,792 B** | **23 / 34,517 / 1,159,267 B** | **-4,229 lines / -166,525 B (-12.6%)** |
| PWA Root (`sw.js`, `manifest.json`) | 2 / 159 / 4,529 B | 2 / 175 / 5,062 B | +16 lines / +533 B |
| Backend & Data (`server/*` excl. runtime/vendor dirs) | 33 / 14,620 / 487,857 B | 34 / 15,684 / 518,323 B | +1 file / +1,064 lines / +30,466 B *(incl. `dbHelpers.js` & `data/people.json` runtime sync)* |
| **Overall Tracked Project Total** | **58 / 53,525 / 1,818,178 B** | **59 / 50,376 / 1,682,652 B** | **-3,149 lines / -135,526 B (-7.5%)** |

**Files added/removed/modified in Phase 11 (Steps 11.1–11.5):**
- Added `REFACTOR_MAP.md`, `js/ui-utils.js`, `js/ui-scroll.js`, & `server/utils/dbHelpers.js`.
- Removed orphan `js/movie-page.js` (`-2,291 lines / -84,951 B`) and duplicate `movie.html` (`-1,152 lines / -67,479 B`).
- Updated `js/app.js`, `js/player.js`, `js/admin.js`, `js/search.js`, `sw.js` (`cinehub-v1.59.0`), `css/variables.css`, `css/glassmorphism.css`, `css/layout.css`, `css/admin.css`, `css/movie-page.css`, `css/player.css`, `css/style.css`, `server/server.js`, `server/services/metadataService.js`, `server/services/authService.js`, `server/services/peopleService.js`, `server/routes/movieRoutes.js`, `server/routes/backupRoutes.js`, `server/routes/homepageRoutes.js`, `server/routes/imageRoutes.js`, `server/routes/taxonomyRoutes.js`, and `project_state.md` (`Last Updated: 2026-12-01`).

---

### Phase 12: TV Series Season Builder, Multi-Platform Downloads & Liquid Watch-Progress UI [COMPLETED ✅]

> **Last Updated**: 2026-12-01  

| Step | Scope & Changes | Status |
|---|---|---|
| 12.1 | Backend Episode Streams/Downloads Schema, Server-Switch Timestamp Resume & Version-Safe Backup/Restore (`server/models/Movie.js`, `js/catalog.js`, `server/routes/movieRoutes.js`: extended `episodes[]` to support per-episode `streamUrl` (+ `hlsUrl` legacy alias), `resolution`, `videoSource`, `effectiveSource`, `isReencoded`, `servers[]`, `subtitles[]`, and `downloads[]`, and upgraded movie-level & episode `downloads[]` with `platform` (`telegram`, `gdrive`, `mega`, `usersdrive`, `mediafire`, `direct`, `custom`), `label`, `quality`, `size`, and `url` via shared `normalizeDownloadEntries()` & `normalizeEpisodeEntries()`; `js/player.js`: preserved playback position (`savedTime`) & play/pause state (`wasPlaying`) across server/mirror switches with metadata duration guard & OSD notice (`Switched to <Server> • Resumed at <Time>`), plus added `{ season, episode, forceStartTime }` options to `playMovieStream()`; `server/routes/backupRoutes.js`: stamped `schemaVersion: 2` & `appPhase: "phase-12"` in backup manifests while normalizing legacy `schemaVersion: 1` / unversioned archives on restore; bumped `sw.js` cache to `cinehub-v1.60.0`) | [x] DONE |
| 12.2 | Admin Season-by-Season Episode Builder, Multi-Platform Downloads, Separate Series Validation & SWR Image Unification (`js/validation.js`, `server/models/Movie.js`, `server/routes/movieRoutes.js`: updated `validateMovieStreamSelection()` so `contentType === 'series'` requires `resolution`, `videoSource`, and >= 1 valid episode stream on publish while keeping movie-level `hlsUrl` optional, and made `enrichWithHybridTrending()` strictly non-blocking on cold/stale TMDB cache via background refresh; `admin.html`, `css/admin.css`, `js/admin.js`: implemented Season-Grouped Builder with independent per-season episode numbering, preset download slots, and inline drawers; `js/catalog.js`, `js/ui-utils.js`, `js/data-mode.js`, `js/app.js`, `js/search.js`: added canonical `getCanonicalMoviePoster()`/`getCanonicalPosterPair()`, shared `decodedImageCache` + `loadAndDecodeImage()` + `syncImageDecodedState()`, eager priority loading on active Hero + initial visible posters, and instant 0ms SWR boot from `cinehub_catalog_snapshot_v1` & `cinehub_homeconfig_snapshot_v1` with diff-guarded background revalidation; bumped `sw.js` to `cinehub-v1.62.0`) | [x] DONE |
| 12.3 | Public Multi-Platform Download Popups, Episode Download Icons, Left-to-Right Green Water-Fill Watch Progress & Continue Watching Direct-Play (`js/watch-state.js`: centralized `cinehub_watch_progress` + versioned `cinehub_episode_progress_v1` storage with `getMovieWatchStatus()`, `getSeriesWatchSummary()`, `recordEpisodeProgress()`, and shared `applyWatchProgressToCardElement()`, wired into `js/player.js` for episode progress tracking & completion detection and `cinehub:progresschange` events; `js/ui-downloads.js`, `index.html`, `css/movie-page.css`: built glassmorphic `#download-options-modal` supporting Telegram, Google Drive, Mega, UsersDrive, MediaFire & Direct/Custom links with Low Data matte fallback, repositioned `#hero-download-jump-btn` (`Download`) cleanly between `#hero-trailer-btn` & `#watchlist-toggle-btn` (opening modal on Movies, smooth-scrolling/pulsing `#episode-selector` on Series), and added `.episode-dl-icon-btn` (`⬇`) per downloadable episode without starting playback; `css/layout.css`, `js/app.js`, `js/search.js`: added left-to-right green water-fill animation (`.is-water-filling` / `.is-card-water-fill`), solid green completion states (`Watched ✓` / `Completed ✓` / `.is-card-watched`), distinct red/orange-top `.is-next-episode` button styling (`Next: S1 E2`), static Low Data Mode fallbacks, and clean direct-play `#continue-watching-rail` cards with `Next: S1 E3 • Click to Play` badges; added `/js/watch-state.js` & `/js/ui-downloads.js` to `sw.js` `STATIC_ASSETS` and bumped cache to `cinehub-v1.63.0`) | [x] DONE |

**Files added/modified in Phase 12 (Steps 12.1–12.3):**
- Added `js/watch-state.js` & `js/ui-downloads.js`.
- Modified `index.html`, `admin.html`, `sw.js` (`cinehub-v1.63.0`), `css/layout.css`, `css/movie-page.css`, `css/admin.css`, `js/app.js`, `js/admin.js`, `js/player.js`, `js/catalog.js`, `js/ui-utils.js`, `js/data-mode.js`, `js/search.js`, `js/validation.js`, `server/models/Movie.js`, `server/routes/movieRoutes.js`, `server/routes/backupRoutes.js`, & `project_state.md` (`Last Updated: 2026-12-01`).






