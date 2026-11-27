/**
 * Cinehub 6-Category Movie & Series Taxonomy Engine
 * Shared by both Frontend (index/movie/admin) and Backend (Node/Express).
 * Pure ES6+ module with zero DOM dependencies.
 */

export const OFFICIAL_GENRES = [
  'Action',
  'Adult',
  'Adventure',
  'Biography',
  'Comedy',
  'Crime',
  'Drama',
  'Family',
  'Fantasy',
  'Film Noir',
  'History',
  'Horror',
  'Music',
  'Musical',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Sport',
  'Thriller',
  'War',
  'Western',
];

export const FORMAT_MEDIUMS = [
  'Live-Action',
  'Animation',
  'Documentary',
  'Feature Film',
  'Short Film',
  'TV Movie',
  'Experimental / Avant-Garde',
];

export const FILM_INDUSTRIES = [
  'Hollywood',
  'Bollywood',
  'Kollywood',
  'Tollywood',
  'Mollywood',
  'Sinhala Cinema',
  'Korean Cinema (Hallyu)',
  'Japanese Cinema & Anime',
  'Nollywood',
  'World / European Cinema',
];

export const AUDIENCE_RATINGS = [
  'G / U',
  'PG / PG-13 / UA',
  'R / NC-17 / A',
];

export const PRODUCTION_SCALES = [
  'Blockbuster / Studio Film',
  'Independent (Indie) Film',
  'Art House Film',
  'Theatrical Release',
  'Streaming Original',
];

export const COMMON_MICRO_TAGS = [
  'Cyberpunk',
  'Heist',
  'Time Travel',
  'Superhero',
  'Psychological Thriller',
  'Rom-Com',
  'Martial Arts',
  'Space Opera',
  'Dystopian',
  'Neo-Noir',
  'Whodunit',
  'Survival',
  'Espionage / Spy',
  'Vigilante',
  'Multiverse',
  'Biopic',
  'Dark Comedy',
  'Coming of Age',
  'Fantasy Epic',
  'Political Intrigue',
];

/**
 * Merges persisted custom Genres, Film Industries, and Micro-Tags into the live shared arrays
 * so every dropdown and filter across Public & Admin views updates automatically.
 */
export function mergeCustomTaxonomy(customData = {}) {
  if (!customData || typeof customData !== 'object') return;
  const mergeInto = (targetArr, additions) => {
    const existing = new Set(targetArr.map((x) => String(x).toLowerCase()));
    (Array.isArray(additions) ? additions : []).forEach((val) => {
      const clean = String(val || '').trim();
      if (!clean) return;
      if (!existing.has(clean.toLowerCase())) {
        existing.add(clean.toLowerCase());
        targetArr.push(clean);
      }
    });
  };
  mergeInto(OFFICIAL_GENRES, customData.customGenres);
  mergeInto(FILM_INDUSTRIES, customData.customIndustries);
  mergeInto(COMMON_MICRO_TAGS, customData.customSubGenres);
}

const GENRE_ALIASES = {
  'science fiction': ['Sci-Fi'],
  'science-fiction': ['Sci-Fi'],
  'sci-fi': ['Sci-Fi'],
  'sci-fi & fantasy': ['Sci-Fi', 'Fantasy'],
  'action & adventure': ['Action', 'Adventure'],
  'war & politics': ['War'],
  'sports': ['Sport'],
  'film-noir': ['Film Noir'],
  'noir': ['Film Noir'],
  'romantic comedy': ['Romance', 'Comedy'],
  'animation': ['Animation'],
  'documentary': ['Documentary'],
};

const MICRO_TAG_PATTERNS = [
  { tag: 'Cyberpunk', re: /\b(cyberpunk|replicant|neural|cyborg|megacorp|blade runner)\b/i },
  { tag: 'Heist', re: /\b(heist|robbery|bank job|thief|con artist|caper)\b/i },
  { tag: 'Time Travel', re: /\b(time travel|time loop|wormhole|temporal|multiverse|timeline)\b/i },
  { tag: 'Superhero', re: /\b(superhero|superheroine|vigilante|spider-man|batman|green arrow|the flash|dc comics|marvel|metahuman|cape)\b/i },
  { tag: 'Psychological Thriller', re: /\b(psychological|mind-bending|paranoia|memory|subconscious|hallucination|identity)\b/i },
  { tag: 'Rom-Com', re: /\b(rom-com|romantic comedy|meet-cute)\b/i },
  { tag: 'Martial Arts', re: /\b(martial arts|kung fu|karate|hand-to-hand|gun-fu|dojo|samurai)\b/i },
  { tag: 'Space Opera', re: /\b(space opera|arrakis|galaxy|interstellar|spaceship|planet|dune|starfleet)\b/i },
  { tag: 'Dystopian', re: /\b(dystopian|post-apocalyptic|wasteland|totalitarian|tyrannical|apocalypse)\b/i },
  { tag: 'Neo-Noir', re: /\b(neo-noir|noir|detective|hardboiled|gritty crime|underworld)\b/i },
  { tag: 'Whodunit', re: /\b(whodunit|murder mystery|serial killer|sleuth|investigation)\b/i },
  { tag: 'Survival', re: /\b(survival|stranded|desert|outpost|battlefield)\b/i },
  { tag: 'Espionage / Spy', re: /\b(espionage|spy|cia|mi6|secret agent|covert|undercover)\b/i },
  { tag: 'Vigilante', re: /\b(vigilante|revenge|assassin|hitman|masked hero)\b/i },
  { tag: 'Multiverse', re: /\b(multiverse|alternate reality|parallel universe|spider-verse)\b/i },
  { tag: 'Biopic', re: /\b(biography|biopic|true story|physicist|historical figure)\b/i },
  { tag: 'Dark Comedy', re: /\b(dark comedy|black comedy|satire|satirical)\b/i },
  { tag: 'Fantasy Epic', re: /\b(dragons|kingdom|iron throne|westeros|sword|sorcery|epic fantasy)\b/i },
];

function parseRuntimeMinutes(duration = '') {
  const str = String(duration || '').trim();
  if (!str) return null;
  let total = 0;
  const hMatch = str.match(/(\d+)\s*h/i);
  const mMatch = str.match(/(\d+)\s*m/i);
  if (hMatch) total += parseInt(hMatch[1], 10) * 60;
  if (mMatch) total += parseInt(mMatch[1], 10);
  if (!hMatch && !mMatch) {
    const num = parseInt(str, 10);
    if (!Number.isNaN(num)) total = num;
  }
  return total > 0 ? total : null;
}

function parseVotesCount(imdbVotes = '') {
  const digits = String(imdbVotes || '').replace(/[^0-9]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function toTitleTag(str = '') {
  return String(str)
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Normalizes story genres (maps aliases like "Science Fiction" -> "Sci-Fi")
 * while extracting Animation / Documentary cleanly when present.
 */
export function normalizeStoryGenres(rawGenres = []) {
  const list = Array.isArray(rawGenres)
    ? rawGenres
    : String(rawGenres || '').split(',').map((s) => s.trim()).filter(Boolean);

  const out = [];
  const seen = new Set();
  const push = (g) => {
    if (!g) return;
    const key = g.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(g);
    }
  };

  for (const raw of list) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (GENRE_ALIASES[lower]) {
      GENRE_ALIASES[lower].forEach(push);
    } else {
      const official = OFFICIAL_GENRES.find((og) => og.toLowerCase() === lower);
      push(official || toTitleTag(clean));
    }
  }
  return out;
}

/**
 * Infers Category 2: Format & Medium tags.
 */
export function inferFormatMedium(movie = {}) {
  const genres = Array.isArray(movie.genres) ? movie.genres : [];
  const keywords = Array.isArray(movie.keywords) ? movie.keywords : [];
  const subGenres = Array.isArray(movie.subGenres) ? movie.subGenres : [];
  const combined = [...genres, ...keywords, ...subGenres].map((s) => String(s).toLowerCase());
  const synopsisLower = String(movie.synopsis || '').toLowerCase();
  const contentType = movie.contentType === 'series' ? 'series' : 'movie';
  const runtime = parseRuntimeMinutes(movie.duration);

  const formats = new Set();
  const isAnimated = combined.some((t) => /\b(animat|anime|cartoon|spider-verse|cgi)\b/.test(t));
  const isDoc = combined.some((t) => /\bdocumentary|docuseries\b/.test(t));

  if (isAnimated) formats.add('Animation');
  if (isDoc) formats.add('Documentary');
  if (!isAnimated && !isDoc) formats.add('Live-Action');

  if (contentType === 'movie') {
    if (combined.some((t) => t.includes('tv movie') || t.includes('television movie'))) {
      formats.add('TV Movie');
    } else if ((runtime && runtime < 40) || combined.some((t) => t === 'short' || t === 'short film')) {
      formats.add('Short Film');
    } else {
      formats.add('Feature Film');
    }
  }

  if (
    combined.some((t) => /\b(experimental|avant-garde|surreal)\b/.test(t)) ||
    /\bavant-garde\b/.test(synopsisLower)
  ) {
    formats.add('Experimental / Avant-Garde');
  }

  return [...formats];
}

/**
 * Infers Category 3: Film Industry & Origin from Country & Language.
 */
export function inferFilmIndustry(movie = {}) {
  const country = String(movie.country || '').toLowerCase();
  const language = String(movie.language || '').toLowerCase();
  const combined = `${country} ${language}`;

  if (combined.includes('sinhala') || combined.includes('sri lanka')) {
    return 'Sinhala Cinema';
  }
  if (combined.includes('tamil')) {
    return 'Kollywood';
  }
  if (combined.includes('telugu')) {
    return 'Tollywood';
  }
  if (combined.includes('malayalam')) {
    return 'Mollywood';
  }
  if (combined.includes('hindi') || combined.includes('india')) {
    return 'Bollywood';
  }
  if (combined.includes('korean') || combined.includes('south korea') || combined.includes('korea')) {
    return 'Korean Cinema (Hallyu)';
  }
  if (combined.includes('japanese') || combined.includes('japan')) {
    return 'Japanese Cinema & Anime';
  }
  if (combined.includes('nigeria') || combined.includes('yoruba') || combined.includes('igbo') || combined.includes('hausa')) {
    return 'Nollywood';
  }
  if (
    !combined.trim() ||
    /\b(united states|usa|us|canada|united kingdom|uk|australia|new zealand|english)\b/.test(combined)
  ) {
    return 'Hollywood';
  }
  return 'World / European Cinema';
}

/**
 * Maps certification / age rating into the 3 standard Audience Age Rating buckets.
 */
export function inferAudienceRating(movie = {}) {
  const cert = String(movie.certification || '').trim().toUpperCase();
  const genres = (Array.isArray(movie.genres) ? movie.genres : []).map((g) => String(g).toLowerCase());

  if (/^(G|U|TV-G|TV-Y|TV-Y7|ALL|APPROVED)$/.test(cert)) {
    return 'G / U';
  }
  if (/^(R|NC-17|NC17|A|TV-MA|18|18\+|X|MA15\+|ADULT)$/.test(cert)) {
    return 'R / NC-17 / A';
  }
  if (/^(PG|PG-13|PG13|UA|U\/A|TV-PG|TV-14|12|12A|13\+|14\+|15|M)$/.test(cert)) {
    return 'PG / PG-13 / UA';
  }

  // Fallback inference when certification is NR or missing
  if (genres.includes('adult')) return 'R / NC-17 / A';
  if (genres.includes('family') && !genres.includes('horror') && !genres.includes('crime')) return 'G / U';
  if (genres.includes('horror') || (genres.includes('crime') && genres.includes('thriller'))) {
    return 'R / NC-17 / A';
  }
  return 'PG / PG-13 / UA';
}

/**
 * Infers Category 5: Production Scale & Distribution.
 */
export function inferProductionScale(movie = {}) {
  const scales = new Set();
  const keywords = (Array.isArray(movie.keywords) ? movie.keywords : []).map((k) => String(k).toLowerCase());
  const genres = (Array.isArray(movie.genres) ? movie.genres : []).map((g) => String(g).toLowerCase());
  const votes = parseVotesCount(movie.imdbVotes);
  const budget = Number(movie.budget || 0);
  const revenue = Number(movie.revenue || 0);
  const industry = movie.filmIndustry || inferFilmIndustry(movie);
  const networks = String(movie.networkHint || '').toLowerCase();
  const isSeries = movie.contentType === 'series';

  const isStreamingHint =
    isSeries ||
    /\b(netflix|prime video|amazon|apple tv|disney\+|hulu|hbo|max|paramount\+|peacock|streaming)\b/.test(
      `${networks} ${keywords.join(' ')}`
    );

  if (isStreamingHint) {
    scales.add('Streaming Original');
  }

  if (
    budget >= 35000000 ||
    revenue >= 80000000 ||
    votes >= 100000 ||
    (!isSeries && genres.some((g) => ['action', 'sci-fi', 'adventure', 'fantasy'].includes(g)))
  ) {
    scales.add('Blockbuster / Studio Film');
    if (!isSeries) scales.add('Theatrical Release');
  }

  if (
    keywords.some((k) => /\b(independent|indie|sundance|a24|low budget)\b/.test(k)) ||
    (!scales.has('Blockbuster / Studio Film') && !isSeries)
  ) {
    scales.add('Independent (Indie) Film');
  }

  if (
    keywords.some((k) => /\b(art house|arthouse|experimental|cannes|venice|berlin|criterion)\b/.test(k)) ||
    industry === 'World / European Cinema'
  ) {
    scales.add('Art House Film');
  }

  if (!isSeries && !scales.has('Streaming Original') && !scales.has('Theatrical Release')) {
    scales.add('Theatrical Release');
  }

  return [...scales];
}

/**
 * Infers Category 6: Sub-Genres & Micro-Tags from keywords, synopsis, genres, and title.
 */
export function inferSubGenres(movie = {}) {
  const tags = new Set();
  const rawKeywords = Array.isArray(movie.keywords) ? movie.keywords : [];
  const rawSub = Array.isArray(movie.subGenres) ? movie.subGenres : [];
  const rawGenres = Array.isArray(movie.genres) ? movie.genres : [];

  // Keep existing valid subGenres / micro-tags (and Cyberpunk if present in genres)
  rawSub.forEach((t) => {
    const clean = toTitleTag(t);
    if (clean) tags.add(clean);
  });

  rawGenres.forEach((g) => {
    if (String(g).toLowerCase() === 'cyberpunk') tags.add('Cyberpunk');
  });

  // Match curated micro-tag patterns across title, synopsis, keywords, and genres
  const corpus = [
    movie.title || '',
    movie.synopsis || '',
    ...rawKeywords,
    ...rawGenres,
  ].join(' ');

  for (const { tag, re } of MICRO_TAG_PATTERNS) {
    if (re.test(corpus)) tags.add(tag);
  }

  // Promote descriptive TMDB keywords (skip generic single-word genres already covered)
  const genericSet = new Set(OFFICIAL_GENRES.map((g) => g.toLowerCase()));
  for (const kw of rawKeywords) {
    const clean = toTitleTag(kw);
    if (!clean || clean.length < 3 || clean.length > 28) continue;
    if (genericSet.has(clean.toLowerCase())) continue;
    tags.add(clean);
    if (tags.size >= 10) break;
  }

  return [...tags].slice(0, 12);
}

/**
 * Ensures all 6 taxonomy fields exist on a movie/series object.
 * When preserveManual is true, keeps already-set non-empty manual values.
 */
export function inferMovieTaxonomy(movie = {}, { preserveManual = true } = {}) {
  const normalizedGenres = normalizeStoryGenres(movie.genres || []);

  const hasFormats = preserveManual && Array.isArray(movie.formatMedium) && movie.formatMedium.length > 0;
  const formatMedium = hasFormats ? movie.formatMedium : inferFormatMedium({ ...movie, genres: normalizedGenres });

  const hasIndustry = preserveManual && typeof movie.filmIndustry === 'string' && movie.filmIndustry.trim();
  const filmIndustry = hasIndustry ? movie.filmIndustry.trim() : inferFilmIndustry(movie);

  const hasRating = preserveManual && typeof movie.audienceRating === 'string' && movie.audienceRating.trim();
  const audienceRating = hasRating ? movie.audienceRating.trim() : inferAudienceRating({ ...movie, genres: normalizedGenres });

  const hasScale = preserveManual && Array.isArray(movie.productionScale) && movie.productionScale.length > 0;
  const productionScale = hasScale
    ? movie.productionScale
    : inferProductionScale({ ...movie, genres: normalizedGenres, filmIndustry });

  const hasSub = preserveManual && Array.isArray(movie.subGenres) && movie.subGenres.length > 0;
  const subGenres = hasSub ? movie.subGenres : inferSubGenres({ ...movie, genres: normalizedGenres });

  return {
    genres: normalizedGenres,
    formatMedium,
    filmIndustry,
    audienceRating,
    productionScale,
    subGenres,
  };
}

export const QUICK_FILTER_CATEGORIES = [
  { key: 'storyGenre',      label: 'Story Genre',      field: 'genres',          multi: true },
  { key: 'formatMedium',    label: 'Format & Medium',  field: 'formatMedium',    multi: true },
  { key: 'filmIndustry',    label: 'Film Industry',    field: 'filmIndustry',    multi: false },
  { key: 'ageRating',       label: 'Age Rating',       field: 'audienceRating',  multi: false },
  { key: 'productionScale', label: 'Production Scale', field: 'productionScale', multi: true },
  { key: 'subGenre',        label: 'Sub-Genre / Tag',  field: 'subGenres',       multi: true },
  { key: 'language',        label: 'Language',         field: 'language',        multi: true },
  { key: 'releaseYear',     label: 'Release Year',     field: 'year',            multi: false },
];

export const QUICK_FILTER_CATEGORY_LABELS = Object.fromEntries(
  QUICK_FILTER_CATEGORIES.map((c) => [c.key, c.label])
);

export function splitLanguageTokens(rawLang = '') {
  const seen = new Set();
  const out = [];
  String(rawLang || '')
    .split(',')
    .forEach((part) => {
      const clean = part.trim();
      if (!clean || clean.toUpperCase() === 'N/A' || clean.toLowerCase() === 'all') return;
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        out.push(clean);
      }
    });
  return out;
}

/**
 * Extracts strictly DB-present filter values and frequency counts across all 8 filter dimensions
 * from published movies/series. Returns empty arrays when catalog has 0 titles.
 */
export function collectCatalogFilterPools(movies = []) {
  const list = Array.isArray(movies) ? movies : [];
  const maps = {
    storyGenre: new Map(),
    formatMedium: new Map(),
    filmIndustry: new Map(),
    ageRating: new Map(),
    productionScale: new Map(),
    subGenre: new Map(),
    language: new Map(),
    filmLanguage: new Map(),
    seriesLanguage: new Map(),
    yearCounts: new Map(),
    year: new Set(),
  };

  const bump = (map, rawVal) => {
    const clean = String(rawVal || '').trim();
    if (!clean || clean.toUpperCase() === 'N/A') return;
    const key = clean.toLowerCase();
    const existing = map.get(key);
    if (existing) existing.count += 1;
    else map.set(key, { value: clean, count: 1 });
  };

  list.forEach((m) => {
    if (!m) return;
    const tax = inferMovieTaxonomy(m, { preserveManual: true });
    (tax.genres || []).forEach((g) => bump(maps.storyGenre, g));
    (tax.formatMedium || []).forEach((f) => bump(maps.formatMedium, f));
    if (tax.filmIndustry) bump(maps.filmIndustry, tax.filmIndustry);
    if (tax.audienceRating) bump(maps.ageRating, tax.audienceRating);
    (tax.productionScale || []).forEach((p) => bump(maps.productionScale, p));
    (tax.subGenres || []).forEach((s) => bump(maps.subGenre, s));

    const isSeries = m.contentType === 'series';
    splitLanguageTokens(m.language).forEach((lang) => {
      bump(maps.language, lang);
      bump(isSeries ? maps.seriesLanguage : maps.filmLanguage, lang);
    });

    const yr = parseInt(m.year, 10);
    if (Number.isFinite(yr) && yr >= 1888 && yr <= 2100) {
      maps.year.add(yr);
      bump(maps.yearCounts, String(yr));
    }
  });

  const sortedAlpha = (map) =>
    Array.from(map.values())
      .map((e) => e.value)
      .sort((a, b) => a.localeCompare(b));

  const sortedByCount = (map) =>
    Array.from(map.values()).sort((a, b) => (b.count - a.count) || a.value.localeCompare(b.value));

  return {
    genres: sortedAlpha(maps.storyGenre),
    formatMediums: sortedAlpha(maps.formatMedium),
    filmIndustries: sortedAlpha(maps.filmIndustry),
    audienceRatings: sortedAlpha(maps.ageRating),
    productionScales: sortedAlpha(maps.productionScale),
    subGenres: sortedAlpha(maps.subGenre),
    languages: sortedAlpha(maps.language),
    filmLanguages: sortedAlpha(maps.filmLanguage),
    seriesLanguages: sortedAlpha(maps.seriesLanguage),
    years: Array.from(maps.year).sort((a, b) => b - a).map(String),
    ranked: {
      storyGenre: sortedByCount(maps.storyGenre),
      formatMedium: sortedByCount(maps.formatMedium),
      filmIndustry: sortedByCount(maps.filmIndustry),
      ageRating: sortedByCount(maps.ageRating),
      productionScale: sortedByCount(maps.productionScale),
      subGenre: sortedByCount(maps.subGenre),
      language: sortedByCount(maps.language),
      releaseYear: Array.from(maps.yearCounts.values()).sort((a, b) => (b.count - a.count) || Number(b.value) - Number(a.value)),
    },
  };
}

/**
 * Checks whether a single movie matches a typed 8-category quick filter pill { category, value }.
 */
export function movieMatchesQuickFilter(movie, pill) {
  if (!movie || !pill) return false;
  const category = String(pill.category || 'storyGenre').trim();
  const value = String(pill.value || pill.label || '').trim();
  if (!value || category === 'all' || value.toLowerCase() === 'all') return true;

  const targetLower = value.toLowerCase();
  const tax = inferMovieTaxonomy(movie, { preserveManual: true });

  switch (category) {
    case 'storyGenre':
      return (tax.genres || []).some((g) => String(g).toLowerCase() === targetLower);
    case 'formatMedium':
      return (tax.formatMedium || []).some((f) => String(f).toLowerCase() === targetLower);
    case 'filmIndustry':
      return String(tax.filmIndustry || '').trim().toLowerCase() === targetLower;
    case 'ageRating':
      return String(tax.audienceRating || '').trim().toLowerCase() === targetLower;
    case 'productionScale':
      return (tax.productionScale || []).some((p) => String(p).toLowerCase() === targetLower);
    case 'subGenre':
      return (tax.subGenres || []).some((s) => String(s).toLowerCase() === targetLower);
    case 'language':
      return splitLanguageTokens(movie.language).some((tok) => tok.toLowerCase() === targetLower);
    case 'releaseYear':
      return String(movie.year ?? '').trim() === value;
    default:
      return (tax.genres || []).some((g) => String(g).toLowerCase() === targetLower);
  }
}

export function formatPersonRoleLabel(role = '') {
  const r = String(role || '').trim();
  if (!r) return '';
  const lower = r.toLowerCase();
  if (lower === 'actor') return 'Actors';
  if (lower === 'actress') return 'Actresses';
  if (lower === 'director') return 'Directors';
  if (lower === 'writer') return 'Writers';
  if (lower === 'producer') return 'Producers';
  return r.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Checks whether a person record matches a filter string ("all", "role:...", or "industry:...").
 */
export function personMatchesFilter(person, filterStr = 'all') {
  if (!person) return false;
  const f = String(filterStr || 'all').trim();
  if (!f || f.toLowerCase() === 'all') return true;
  if (f.toLowerCase().startsWith('role:')) {
    const targetRole = f.slice(5).trim().toLowerCase();
    return (Array.isArray(person.roles) ? person.roles : []).some(
      (r) => String(r || '').trim().toLowerCase() === targetRole
    );
  }
  if (f.toLowerCase().startsWith('industry:')) {
    const targetInd = f.slice(9).trim().toLowerCase();
    return String(person.industry || '').trim().toLowerCase() === targetInd;
  }
  return true;
}

/**
 * Extracts strictly DB-present person roles, industries, languages, and filter presets
 * from live People DB records. Returns empty pools when People DB has 0 records.
 */
export function collectPeoplePools(people = []) {
  const list = Array.isArray(people) ? people : [];
  const roleMap = new Map();
  const industryMap = new Map();
  const languageMap = new Map();

  const bump = (map, rawVal, extra = {}) => {
    const clean = String(rawVal || '').trim();
    if (!clean || clean.toUpperCase() === 'N/A') return;
    const key = clean.toLowerCase();
    const existing = map.get(key);
    if (existing) existing.count += 1;
    else map.set(key, { value: clean, count: 1, ...extra });
  };

  list.forEach((p) => {
    if (!p) return;
    (Array.isArray(p.roles) ? p.roles : []).forEach((r) => {
      const clean = String(r || '').trim();
      if (clean) bump(roleMap, clean.toLowerCase(), { label: formatPersonRoleLabel(clean), filter: `role:${clean.toLowerCase()}` });
    });
    if (p.industry) {
      const ind = String(p.industry).trim();
      bump(industryMap, ind, { label: ind, filter: `industry:${ind}` });
    }
    splitLanguageTokens(p.language).forEach((lang) => bump(languageMap, lang));
  });

  const sortedByCount = (map) =>
    Array.from(map.values()).sort((a, b) => (b.count - a.count) || String(a.label || a.value).localeCompare(String(b.label || b.value)));

  return {
    roles: Array.from(roleMap.values()).map((r) => ({ value: r.value, label: r.label, filter: r.filter })).sort((a, b) => a.label.localeCompare(b.label)),
    industries: Array.from(industryMap.values()).map((i) => i.value).sort((a, b) => a.localeCompare(b)),
    languages: Array.from(languageMap.values()).map((l) => l.value).sort((a, b) => a.localeCompare(b)),
    rankedRoles: sortedByCount(roleMap),
    rankedIndustries: sortedByCount(industryMap),
    rankedLanguages: sortedByCount(languageMap),
  };
}

/**
 * Checks whether a movie matches a multi-category filter state object.
 * Filter shape: { contentType, genre, formatMedium, filmIndustry, audienceRating, productionScale, subGenre, q }
 */
export function matchesTaxonomyFilters(movie, filters = {}) {
  if (!movie) return false;
  const {
    contentType = 'all',
    genre = 'all',
    formatMedium = '',
    filmIndustry = '',
    audienceRating = '',
    productionScale = '',
    subGenre = '',
    language = '',
    releaseYear = '',
    q = '',
  } = filters;

  if (contentType && contentType !== 'all') {
    const isSeries = movie.contentType === 'series';
    if (contentType === 'series' && !isSeries) return false;
    if (contentType === 'movie' && isSeries) return false;
  }

  const tax = inferMovieTaxonomy(movie, { preserveManual: true });

  if (genre && genre !== 'all') {
    const gLower = String(genre).toLowerCase();
    const normalizedGenres = normalizeStoryGenres(tax.genres);
    const inGenres =
      tax.genres.some((g) => String(g).toLowerCase() === gLower) ||
      normalizedGenres.some((g) => String(g).toLowerCase() === gLower);
    const inSub = tax.subGenres.some((t) => String(t).toLowerCase() === gLower);
    const inFormats = tax.formatMedium.some((f) => String(f).toLowerCase() === gLower);
    if (!inGenres && !inSub && !inFormats) return false;
  }

  if (formatMedium) {
    const fLower = String(formatMedium).toLowerCase();
    if (!tax.formatMedium.some((f) => String(f).toLowerCase() === fLower)) return false;
  }

  if (filmIndustry) {
    if (String(tax.filmIndustry || '').toLowerCase() !== String(filmIndustry).toLowerCase()) return false;
  }

  if (audienceRating) {
    if (String(tax.audienceRating || '').toLowerCase() !== String(audienceRating).toLowerCase()) return false;
  }

  if (productionScale) {
    const pLower = String(productionScale).toLowerCase();
    if (!tax.productionScale.some((p) => String(p).toLowerCase() === pLower)) return false;
  }

  if (subGenre) {
    const sLower = String(subGenre).toLowerCase();
    const keywords = Array.isArray(movie.keywords) ? movie.keywords : [];
    const inSub = tax.subGenres.some((t) => String(t).toLowerCase() === sLower);
    const inKw = keywords.some((k) => String(k).toLowerCase() === sLower);
    if (!inSub && !inKw) return false;
  }

  if (language) {
    const lLower = String(language).trim().toLowerCase();
    const tokens = splitLanguageTokens(movie.language);
    if (!tokens.some((tok) => tok.toLowerCase() === lLower)) return false;
  }

  if (releaseYear) {
    const targetYear = String(releaseYear).trim();
    const movieYear = String(movie.year ?? '').trim();
    if (!movieYear || movieYear !== targetYear) return false;
  }

  if (q && String(q).trim()) {
    const query = String(q).trim().toLowerCase();
    const matchText = [
      movie.title,
      movie.imdbId,
      movie.director,
      movie.country,
      movie.language,
      tax.filmIndustry,
      tax.audienceRating,
      ...tax.genres,
      ...tax.formatMedium,
      ...tax.productionScale,
      ...tax.subGenres,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!matchText.includes(query)) return false;
  }

  return true;
}
