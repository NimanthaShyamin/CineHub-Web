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
    const movieLang = String(movie.language || '').toLowerCase();
    if (!movieLang || !movieLang.includes(lLower)) return false;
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
