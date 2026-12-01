// server/services/metadataService.js
import { inferMovieTaxonomy } from '../../js/taxonomy.js';

/**
 * Format minutes into a user-friendly duration string (e.g. 166 -> "2h 46m").
 */
export function formatDurationMinutes(mins) {
  if (!mins || Number.isNaN(mins)) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

function getTmdbAuthHeadersAndQuery(tmdbKey) {
  const cleanKey = String(tmdbKey || '').trim();
  const isV4Token = cleanKey.startsWith('eyJ') || cleanKey.length > 48;
  return isV4Token
    ? { queryParam: '', headers: { Authorization: `Bearer ${cleanKey}` } }
    : { queryParam: `api_key=${encodeURIComponent(cleanKey)}`, headers: {} };
}

async function fetchTmdbJson(pathWithQuery, tmdbKey, timeoutMs = 6000) {
  const { queryParam, headers } = getTmdbAuthHeadersAndQuery(tmdbKey);
  const sep = pathWithQuery.includes('?') ? '&' : '?';
  const url = queryParam
    ? `https://api.themoviedb.org/3${pathWithQuery}${sep}${queryParam}`
    : `https://api.themoviedb.org/3${pathWithQuery}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) return null;
  return res.json();
}

/**
 * Fetch rich metadata from The Movie Database (TMDB) API v3/v4.
 * Supports IMDb ID (tt15239678), TMDB ID (693134), or search title.
 */
export async function fetchTmdbMetadata(query) {
  const tmdbKey = process.env.TMDB_API_KEY?.trim();
  if (!tmdbKey) return null;

  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return null;

  const isImdbId = /^tt\d+$/i.test(cleanQuery);
  const isTmdbId = /^(?:tmdb:)?(\d+)$/i.test(cleanQuery);

  let mediaType = 'movie';
  let tmdbId = null;

  try {
    if (isImdbId) {
      const findData = await fetchTmdbJson(
        `/find/${encodeURIComponent(cleanQuery)}?external_source=imdb_id`,
        tmdbKey,
        6500
      );
      if (findData) {
        if (findData.movie_results && findData.movie_results.length > 0) {
          mediaType = 'movie';
          tmdbId = findData.movie_results[0].id;
        } else if (findData.tv_results && findData.tv_results.length > 0) {
          mediaType = 'tv';
          tmdbId = findData.tv_results[0].id;
        }
      }
    } else if (isTmdbId) {
      const match = cleanQuery.match(/^(?:tmdb:)?(\d+)$/i);
      tmdbId = match ? match[1] : null;
    } else {
      const searchData = await fetchTmdbJson(
        `/search/multi?query=${encodeURIComponent(cleanQuery)}&include_adult=false`,
        tmdbKey,
        6500
      );
      if (searchData) {
        const results = searchData.results || [];
        const topHit = results.find((r) => r.media_type === 'movie' || r.media_type === 'tv') || results[0];
        if (topHit) {
          mediaType = topHit.media_type === 'tv' ? 'tv' : 'movie';
          tmdbId = topHit.id;
        }
      }
    }

    if (!tmdbId) return null;

    const appendParam = mediaType === 'tv'
      ? 'credits,videos,keywords,content_ratings,similar,external_ids'
      : 'credits,videos,keywords,release_dates,similar,external_ids';

    const detailData = await fetchTmdbJson(
      `/${mediaType}/${tmdbId}?append_to_response=${appendParam}`,
      tmdbKey,
      7500
    );
    if (!detailData) {
      if (mediaType === 'movie' && isTmdbId) {
        const tvData = await fetchTmdbJson(
          `/tv/${tmdbId}?append_to_response=credits,videos,keywords,content_ratings,similar,external_ids`,
          tmdbKey,
          7500
        );
        if (!tvData) return null;
        return parseTmdbPayload(tvData, 'tv');
      }
      return null;
    }

    return parseTmdbPayload(detailData, mediaType);
  } catch (err) {
    console.warn('[Cinehub] TMDB lookup error:', err.message);
    return null;
  }
}

function parseTmdbPayload(d, mediaType) {
  const isTv = mediaType === 'tv';
  const title = d.title || d.name || '';
  const originalTitle = d.original_title || d.original_name || '';
  const releaseDate = d.release_date || d.first_air_date || '';
  const year = releaseDate ? parseInt(releaseDate.slice(0, 4), 10) : null;

  // Runtime
  let runtimeMins = null;
  if (!isTv && d.runtime) {
    runtimeMins = d.runtime;
  } else if (isTv && Array.isArray(d.episode_run_time) && d.episode_run_time[0]) {
    runtimeMins = d.episode_run_time[0];
  }
  const duration = runtimeMins ? formatDurationMinutes(runtimeMins) : '';

  // Certification / Age Rating
  let certification = '';
  if (!isTv && d.release_dates && Array.isArray(d.release_dates.results)) {
    const usEntry = d.release_dates.results.find((r) => r.iso_3166_1 === 'US') || d.release_dates.results[0];
    if (usEntry && Array.isArray(usEntry.release_dates)) {
      const match = usEntry.release_dates.find((x) => x.certification && x.certification.trim());
      if (match) certification = match.certification.trim();
    }
  } else if (isTv && d.content_ratings && Array.isArray(d.content_ratings.results)) {
    const usEntry = d.content_ratings.results.find((r) => r.iso_3166_1 === 'US') || d.content_ratings.results[0];
    if (usEntry && usEntry.rating) certification = usEntry.rating.trim();
  }

  // Official YouTube Trailer
  let trailerUrl = '';
  if (d.videos && Array.isArray(d.videos.results)) {
    const videos = d.videos.results;
    const officialTrailer = videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official);
    const anyTrailer = videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer');
    const anyVideo = videos.find((v) => v.site === 'YouTube');
    const chosen = officialTrailer || anyTrailer || anyVideo;
    if (chosen && chosen.key) {
      trailerUrl = `https://www.youtube.com/watch?v=${chosen.key}`;
    }
  }

  // Credits
  const crew = d.credits?.crew || [];
  const castRaw = d.credits?.cast || [];

  const directors = crew.filter((c) => c.job === 'Director').map((c) => c.name);
  if (isTv && Array.isArray(d.created_by)) {
    d.created_by.forEach((c) => {
      if (c.name && !directors.includes(c.name)) directors.push(c.name);
    });
  }
  if (!directors.length && isTv && Array.isArray(crew)) {
    const creators = crew.filter((c) => ['Creator', 'Executive Producer'].includes(c.job)).map((c) => c.name);
    directors.push(...creators.slice(0, 3));
  }
  const director = [...new Set(directors)].join(', ');

  const writers = [
    ...new Set(
      crew
        .filter((c) => ['Writer', 'Screenplay', 'Author', 'Story', 'Characters'].includes(c.job) || c.department === 'Writing')
        .map((c) => c.name)
    ),
  ].slice(0, 5);

  const producers = [
    ...new Set(
      crew
        .filter((c) => ['Producer', 'Executive Producer'].includes(c.job))
        .map((c) => c.name)
    ),
  ].slice(0, 5);

  const cast = castRaw.slice(0, 15).map((c) => ({
    name: c.name,
    character: c.character || '',
    profileUrl: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : '',
  }));

  // Country
  let country = '';
  if (Array.isArray(d.production_countries) && d.production_countries.length > 0) {
    country = d.production_countries.map((c) => c.name).join(', ');
  } else if (Array.isArray(d.origin_country) && d.origin_country.length > 0) {
    const isoMap = {
      US: 'United States', GB: 'United Kingdom', CA: 'Canada', AU: 'Australia',
      JP: 'Japan', KR: 'South Korea', IN: 'India', LK: 'Sri Lanka',
      FR: 'France', DE: 'Germany', IT: 'Italy', ES: 'Spain', CN: 'China',
      HK: 'Hong Kong', TW: 'Taiwan', MX: 'Mexico', BR: 'Brazil', RU: 'Russia',
      TH: 'Thailand', ID: 'Indonesia', PH: 'Philippines', VN: 'Vietnam', TR: 'Turkey',
      NG: 'Nigeria', SE: 'Sweden', NO: 'Norway', DK: 'Denmark',
    };
    country = d.origin_country.map((code) => isoMap[code] || code).join(', ');
  }

  const langCodeMap = {
    en: 'English', te: 'Telugu', hi: 'Hindi', ta: 'Tamil', ml: 'Malayalam',
    kn: 'Kannada', si: 'Sinhala', ko: 'Korean', ja: 'Japanese', fr: 'French',
    es: 'Spanish', de: 'German', it: 'Italian', zh: 'Chinese', pt: 'Portuguese',
    ru: 'Russian', th: 'Thai', ar: 'Arabic', tr: 'Turkish',
  };
  const resolvedLang = d.spoken_languages?.[0]?.english_name
    || langCodeMap[String(d.original_language || '').toLowerCase()]
    || d.original_language
    || '';

  // Keywords
  let keywords = [];
  if (d.keywords) {
    const list = Array.isArray(d.keywords.keywords)
      ? d.keywords.keywords
      : Array.isArray(d.keywords.results)
        ? d.keywords.results
        : [];
    keywords = list.map((k) => k.name).filter(Boolean).slice(0, 10);
  }

  // Similar Titles
  const similarTitles = Array.isArray(d.similar?.results)
    ? d.similar.results.slice(0, 8).map((s) => s.title || s.name).filter(Boolean)
    : [];

  const baseResult = {
    source: 'tmdb',
    tmdbId: d.id,
    imdbId: d.external_ids?.imdb_id || d.imdb_id || '',
    title,
    originalTitle,
    releaseDate,
    year,
    rating: d.vote_average ? d.vote_average.toFixed(1) : 'NR',
    imdbVotes: d.vote_count ? d.vote_count.toLocaleString() : '',
    duration,
    genres: Array.isArray(d.genres) ? d.genres.map((g) => g.name) : [],
    cast,
    director,
    writers,
    producers,
    country,
    language: resolvedLang,
    synopsis: d.overview || '',
    certification,
    posterNormal: d.poster_path ? `https://image.tmdb.org/t/p/w780${d.poster_path}` : '',
    posterLow: d.poster_path ? `https://image.tmdb.org/t/p/w185${d.poster_path}` : '',
    backdropUrl: d.backdrop_path ? `https://image.tmdb.org/t/p/w1280${d.backdrop_path}` : '',
    trailerUrl: trailerUrl || '',
    keywords,
    similarTitles,
    contentType: isTv ? 'series' : 'movie',
  };

  const taxonomy = inferMovieTaxonomy({
    ...baseResult,
    budget: d.budget || 0,
    revenue: d.revenue || 0,
    networkHint: Array.isArray(d.networks) ? d.networks.map((n) => n.name).join(' ') : '',
  }, { preserveManual: false });

  return {
    ...baseResult,
    ...taxonomy,
  };
}

/**
 * Fetch metadata from OMDb API.
 */
export async function fetchOmdbMetadata(query, imdbId = '') {
  const omdbKey = process.env.OMDB_API_KEY?.trim();
  if (!omdbKey) return null;

  const cleanQuery = String(query || '').trim();
  const cleanImdb = String(imdbId || '').trim();
  const targetId = cleanImdb || (/^tt\d+$/i.test(cleanQuery) ? cleanQuery : '');
  const param = targetId ? `i=${encodeURIComponent(targetId)}` : `t=${encodeURIComponent(cleanQuery)}`;

  try {
    const res = await fetch(`https://www.omdbapi.com/?apikey=${encodeURIComponent(omdbKey)}&${param}&plot=full`, {
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return null;
    const d = await res.json();
    if (d.Response !== 'True') return null;

    const runtimeMins = parseInt(d.Runtime, 10);
    return {
      source: 'omdb',
      imdbId: d.imdbID || targetId || '',
      title: d.Title || cleanQuery,
      year: parseInt(d.Year, 10) || null,
      rating: d.imdbRating && d.imdbRating !== 'N/A' ? d.imdbRating : '',
      imdbVotes: d.imdbVotes && d.imdbVotes !== 'N/A' ? d.imdbVotes : '',
      certification: d.Rated && d.Rated !== 'N/A' ? d.Rated : '',
      duration: !Number.isNaN(runtimeMins) ? formatDurationMinutes(runtimeMins) : (d.Runtime && d.Runtime !== 'N/A' ? d.Runtime : ''),
      genres: d.Genre && d.Genre !== 'N/A' ? d.Genre.split(',').map((g) => g.trim()) : [],
      cast: d.Actors && d.Actors !== 'N/A' ? d.Actors.split(',').map((c) => ({ name: c.trim(), character: '', profileUrl: '' })) : [],
      director: d.Director && d.Director !== 'N/A' ? d.Director : '',
      writers: d.Writer && d.Writer !== 'N/A' ? d.Writer.split(',').map((w) => w.trim().replace(/\s*\(.*?\)/g, '')) : [],
      country: d.Country && d.Country !== 'N/A' ? d.Country : '',
      language: d.Language && d.Language !== 'N/A' ? d.Language : '',
      synopsis: d.Plot && d.Plot !== 'N/A' ? d.Plot : '',
      posterNormal: d.Poster && d.Poster !== 'N/A' ? d.Poster : '',
      contentType: d.Type === 'series' ? 'series' : 'movie',
    };
  } catch (err) {
    console.warn('[Cinehub] OMDb lookup error:', err.message);
    return null;
  }
}

/**
 * Dual TMDB + OMDb Auto-Fetch Engine.
 * Concurrently calls both services (when keys are configured) and merges them:
 * - TMDB provides high-res artwork, trailers, structured cast photos, keywords, and recommendations.
 * - OMDb provides official IMDb ratings and vote counts.
 */
export async function fetchDualApiMetadata(query) {
  const isImdbId = /^tt\d+$/i.test(query);

  // 1. Try TMDB & OMDb concurrently
  const [tmdbResult, omdbResult] = await Promise.allSettled([
    fetchTmdbMetadata(query),
    fetchOmdbMetadata(query, isImdbId ? query : ''),
  ]);

  const tmdb = tmdbResult.status === 'fulfilled' ? tmdbResult.value : null;
  const omdb = omdbResult.status === 'fulfilled' ? omdbResult.value : null;

  // Case 1: Both succeeded — merge best of both worlds!
  if (tmdb && omdb) {
    const merged = {
      ...tmdb,
      imdbId: omdb.imdbId || tmdb.imdbId,
      rating: (omdb.rating && omdb.rating !== 'NR') ? omdb.rating : tmdb.rating,
      imdbVotes: omdb.imdbVotes || tmdb.imdbVotes,
      certification: tmdb.certification || omdb.certification || '',
      duration: tmdb.duration || omdb.duration || '',
      director: tmdb.director || omdb.director || '',
      country: tmdb.country || omdb.country || '',
      language: tmdb.language || omdb.language || '',
      synopsis: tmdb.synopsis || omdb.synopsis || '',
      writers: tmdb.writers.length ? tmdb.writers : omdb.writers,
      source: 'tmdb+omdb',
    };
    const taxonomy = inferMovieTaxonomy(merged, { preserveManual: false });
    return { ...merged, ...taxonomy };
  }

  // Case 2: TMDB succeeded alone
  if (tmdb) {
    // If TMDB provided an IMDb ID and OMDb wasn't queried yet, try quick OMDb lookup for votes/rating
    if (tmdb.imdbId && process.env.OMDB_API_KEY) {
      try {
        const omdbExtra = await fetchOmdbMetadata('', tmdb.imdbId);
        if (omdbExtra) {
          if (omdbExtra.rating !== 'NR') tmdb.rating = omdbExtra.rating;
          if (omdbExtra.imdbVotes) tmdb.imdbVotes = omdbExtra.imdbVotes;
          if (!tmdb.certification && omdbExtra.certification) tmdb.certification = omdbExtra.certification;
          tmdb.source = 'tmdb+omdb';
        }
      } catch {}
    }
    const taxonomy = inferMovieTaxonomy(tmdb, { preserveManual: false });
    return { ...tmdb, ...taxonomy };
  }

  // Case 3: OMDb succeeded alone
  if (omdb) {
    const merged = {
      ...omdb,
      originalTitle: omdb.title,
      releaseDate: omdb.year ? `${omdb.year}-01-01` : '',
      producers: [],
      keywords: [],
      similarTitles: [],
      posterLow: omdb.posterNormal,
      backdropUrl: '',
      trailerUrl: '',
    };
    const taxonomy = inferMovieTaxonomy(merged, { preserveManual: false });
    return { ...merged, ...taxonomy };
  }

  return null;
}

/**
 * Public TVMaze API Auto-Fetch Engine for TV Series (No API key required).
 * Supports search by title or direct IMDb ID lookup.
 */
export async function fetchTvMazeMetadata(query) {
  if (!query) return null;
  const isImdbId = /^tt\d+$/i.test(query);

  const url = isImdbId
    ? `https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(query)}`
    : `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(query)}&embed[]=cast&embed[]=crew`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    let show = await res.json();
    if (!show || !show.name) return null;

    // If fetched via imdb lookup, cast & crew might not be embedded, so fetch single with embeds
    if (isImdbId && (!show._embedded || !show._embedded.cast)) {
      try {
        const fullRes = await fetch(`https://api.tvmaze.com/shows/${show.id}?embed[]=cast&embed[]=crew`, {
          signal: AbortSignal.timeout(5000),
        });
        if (fullRes.ok) show = await fullRes.json();
      } catch {}
    }

    const premiered = show.premiered || '';
    const year = premiered ? parseInt(premiered.slice(0, 4), 10) : null;
    const genres = Array.isArray(show.genres) ? show.genres : [];

    const rawCast = Array.isArray(show._embedded?.cast) ? show._embedded.cast : [];
    const cast = rawCast.slice(0, 15).map((c) => ({
      name: c.person?.name || '',
      character: c.character?.name || '',
      profileUrl: c.person?.image?.medium || '',
    })).filter((c) => c.name);

    const crew = Array.isArray(show._embedded?.crew) ? show._embedded.crew : [];
    const creators = [
      ...new Set(
        crew.filter((c) => ['Creator', 'Director', 'Executive Producer'].includes(c.type)).map((c) => c.person?.name).filter(Boolean)
      ),
    ].slice(0, 3);
    const director = creators.join(', ');

    const writers = [
      ...new Set(
        crew.filter((c) => ['Creator', 'Writer'].includes(c.type)).map((c) => c.person?.name).filter(Boolean)
      ),
    ].slice(0, 5);

    const producers = [
      ...new Set(
        crew.filter((c) => ['Executive Producer', 'Producer'].includes(c.type)).map((c) => c.person?.name).filter(Boolean)
      ),
    ].slice(0, 5);

    const country = show.network?.country?.name || show.webChannel?.country?.name || '';
    const rating = show.rating?.average ? String(show.rating.average) : '';
    const synopsis = (show.summary || '').replace(/<[^>]*>/g, '').trim();
    const posterNormal = show.image?.original || show.image?.medium || '';
    const posterLow = show.image?.medium || show.image?.original || '';
    const duration = show.averageRuntime ? `${show.averageRuntime}m / ep` : (show.runtime ? `${show.runtime}m / ep` : '');

    const baseShow = {
      source: 'tvmaze',
      imdbId: show.externals?.imdb || (isImdbId ? query : ''),
      title: show.name,
      originalTitle: show.name,
      releaseDate: premiered,
      year,
      rating,
      imdbVotes: '',
      certification: genres.some((g) => ['Crime', 'Horror'].includes(g)) ? 'TV-MA' : (genres.length ? 'TV-14' : ''),
      duration,
      genres,
      cast,
      director,
      writers,
      producers,
      country,
      language: show.language || '',
      synopsis,
      posterNormal,
      posterLow,
      backdropUrl: posterNormal,
      trailerUrl: '',
      keywords: genres,
      similarTitles: [],
      contentType: 'series',
    };
    const taxonomy = inferMovieTaxonomy({
      ...baseShow,
      networkHint: show.webChannel?.name || show.network?.name || '',
    }, { preserveManual: false });
    return { ...baseShow, ...taxonomy };
  } catch (err) {
    console.warn('[Cinehub] TVMaze lookup error:', err.message);
    return null;
  }
}

export const METADATA_DICTIONARY = [
  {
    imdbId: 'tt15239678',
    title: 'Dune: Part Two',
    originalTitle: 'Dune: Part Two',
    releaseDate: '2024-03-01',
    year: 2024,
    rating: '8.5',
    imdbVotes: '530,000',
    certification: 'PG-13',
    duration: '2h 46m',
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    cast: [
      { name: 'Timothee Chalamet', character: 'Paul Atreides', profileUrl: 'https://image.tmdb.org/t/p/w185/BE2sdjpgsa2rNTFa66f7upkaOP.jpg' },
      { name: 'Zendaya', character: 'Chani', profileUrl: 'https://image.tmdb.org/t/p/w185/r3A7drrtun9Ns9rXYTaQImRI2Ut.jpg' },
      { name: 'Rebecca Ferguson', character: 'Lady Jessica', profileUrl: 'https://image.tmdb.org/t/p/w185/6NRL2QI5Fug9WnIIP5NszvL4Pwf.jpg' },
      { name: 'Javier Bardem', character: 'Stilgar', profileUrl: 'https://image.tmdb.org/t/p/w185/p0tVdO2wU3Xj1N08G9g2Yn0mY2R.jpg' },
    ],
    director: 'Denis Villeneuve',
    writers: ['Denis Villeneuve', 'Jon Spaihts', 'Frank Herbert'],
    producers: ['Mary Parent', 'Cale Boyter', 'Denis Villeneuve'],
    country: 'United States',
    language: 'English',
    synopsis: 'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family, facing a choice between love and the fate of the universe.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=Way9Dexny3w',
    keywords: ['desert', 'spice', 'prophecy', 'sequel', 'messiah'],
    similarTitles: ['Dune', 'Blade Runner 2049', 'Interstellar'],
  },
  {
    imdbId: 'tt15398776',
    title: 'Oppenheimer',
    originalTitle: 'Oppenheimer',
    releaseDate: '2023-07-21',
    year: 2023,
    rating: '8.3',
    imdbVotes: '780,000',
    certification: 'R',
    duration: '3h 00m',
    genres: ['Drama', 'Thriller'],
    cast: [
      { name: 'Cillian Murphy', character: 'J. Robert Oppenheimer', profileUrl: 'https://image.tmdb.org/t/p/w185/37OZX1t2j9wS2f4F9ZfL9L9gD2e.jpg' },
      { name: 'Emily Blunt', character: 'Katherine Oppenheimer', profileUrl: 'https://image.tmdb.org/t/p/w185/hV4Oa7w6L3c6C1L9Q9k2r8V3t6.jpg' },
      { name: 'Matt Damon', character: 'Leslie Groves', profileUrl: 'https://image.tmdb.org/t/p/w185/elSlNg0WqjKj9eK9b2uQj1L9gR2.jpg' },
      { name: 'Robert Downey Jr.', character: 'Lewis Strauss', profileUrl: 'https://image.tmdb.org/t/p/w185/1YjdSym1jA7LnUXw3F6F2G6g7e.jpg' },
    ],
    director: 'Christopher Nolan',
    writers: ['Christopher Nolan', 'Kai Bird', 'Martin J. Sherwin'],
    producers: ['Emma Thomas', 'Charles Roven', 'Christopher Nolan'],
    country: 'United States',
    language: 'English',
    synopsis: 'The story of American theoretical physicist J. Robert Oppenheimer and his pivotal role in leading the Manhattan Project to develop the first nuclear weapons.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BN2JkMDc5MGQtZjg3YS00NmFiLWIyZmQtZTJmNTM5MjVmYTQ4XkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BN2JkMDc5MGQtZjg3YS00NmFiLWIyZmQtZTJmNTM5MjVmYTQ4XkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=uYPbbksJxIg',
    keywords: ['manhattan project', 'atomic bomb', 'physicist', 'world war ii', 'biography'],
    similarTitles: ['Interstellar', 'The Prestige', 'Inception'],
  },
  {
    imdbId: 'tt10366206',
    title: 'John Wick: Chapter 4',
    originalTitle: 'John Wick: Chapter 4',
    releaseDate: '2023-03-24',
    year: 2023,
    rating: '7.7',
    imdbVotes: '360,000',
    certification: 'R',
    duration: '2h 49m',
    genres: ['Action', 'Thriller'],
    cast: [
      { name: 'Keanu Reeves', character: 'John Wick', profileUrl: 'https://image.tmdb.org/t/p/w185/4D0PpNI0kmP58hgrwGC3wC5x0Ry.jpg' },
      { name: 'Donnie Yen', character: 'Caine', profileUrl: 'https://image.tmdb.org/t/p/w185/hTlhrp3X7A9jL8f3G6Q2D7e6V8.jpg' },
      { name: 'Bill Skarsgard', character: 'Marquis', profileUrl: 'https://image.tmdb.org/t/p/w185/h2g2P6k8b2L9n5g7L4K9V1r8T3.jpg' },
      { name: 'Laurence Fishburne', character: 'Bowery King', profileUrl: 'https://image.tmdb.org/t/p/w185/8suOhUmPbfKqFs17NaJqPz8VWv8.jpg' },
    ],
    director: 'Chad Stahelski',
    writers: ['Shay Hatten', 'Michael Finch', 'Derek Kolstad'],
    producers: ['Basil Iwanyk', 'Erica Lee', 'Chad Stahelski'],
    country: 'United States',
    language: 'English',
    synopsis: 'John Wick uncovers a path to defeating The High Table, but before he can earn his freedom he must face off against a ruthless new enemy with alliances across the globe.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BY2Q2ZmI5ZjUtNWVhMC00YzJkLTlmYjMtY2RmZDhkNzEzYjZhXkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BY2Q2ZmI5ZjUtNWVhMC00YzJkLTlmYjMtY2RmZDhkNzEzYjZhXkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=qEVUtrk8_B4',
    keywords: ['assassin', 'high table', 'revenge', 'martial arts', 'gun fu'],
    similarTitles: ['John Wick', 'Nobody', 'Extraction'],
  },
  {
    imdbId: 'tt1877830',
    title: 'The Batman',
    originalTitle: 'The Batman',
    releaseDate: '2022-03-04',
    year: 2022,
    rating: '7.8',
    imdbVotes: '740,000',
    certification: 'PG-13',
    duration: '2h 56m',
    genres: ['Action', 'Drama', 'Thriller'],
    cast: [
      { name: 'Robert Pattinson', character: 'Bruce Wayne / Batman', profileUrl: 'https://image.tmdb.org/t/p/w185/8A4PS5iG7olB2C6g8e6B6H6r8V4.jpg' },
      { name: 'Zoe Kravitz', character: 'Selina Kyle / Catwoman', profileUrl: 'https://image.tmdb.org/t/p/w185/8k2L9g4Q6L3c6C1L9Q9k2r8V3t6.jpg' },
      { name: 'Paul Dano', character: 'Edward Nashton / Riddler', profileUrl: 'https://image.tmdb.org/t/p/w185/j3L9g7L4K9V1r8T3e6B6H6r8V4.jpg' },
      { name: 'Colin Farrell', character: 'Oswald Cobblepot / Penguin', profileUrl: 'https://image.tmdb.org/t/p/w185/l4L9Q9k2r8V3t6hV4Oa7w6L3c6.jpg' },
    ],
    director: 'Matt Reeves',
    writers: ['Matt Reeves', 'Peter Craig', 'Bob Kane'],
    producers: ['Dylan Clark', 'Matt Reeves'],
    country: 'United States',
    language: 'English',
    synopsis: 'When a sadistic serial killer begins murdering key political figures in Gotham, Batman is forced to investigate the city underworld and confront his family past.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BMmU5NGJlMzAtMGNmOC00YjJjLTgyMzUtNjAyYmE4Njg5YWMyXkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BMmU5NGJlMzAtMGNmOC00YjJjLTgyMzUtNjAyYmE4Njg5YWMyXkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=mqqft2x_Aa4',
    keywords: ['detective', 'gotham city', 'serial killer', 'corruption', 'dc comics'],
    similarTitles: ['The Dark Knight', 'Joker', 'Se7en'],
  },
  {
    imdbId: 'tt9362722',
    title: 'Spider-Man: Across the Spider-Verse',
    originalTitle: 'Spider-Man: Across the Spider-Verse',
    releaseDate: '2023-06-02',
    year: 2023,
    rating: '8.5',
    imdbVotes: '380,000',
    certification: 'PG',
    duration: '2h 20m',
    genres: ['Action', 'Adventure', 'Sci-Fi'],
    cast: [
      { name: 'Shameik Moore', character: 'Miles Morales / Spider-Man', profileUrl: 'https://image.tmdb.org/t/p/w185/8A4PS5iG7olB2C6g8e6B6H6r8V4.jpg' },
      { name: 'Hailee Steinfeld', character: 'Gwen Stacy / Spider-Woman', profileUrl: 'https://image.tmdb.org/t/p/w185/8k2L9g4Q6L3c6C1L9Q9k2r8V3t6.jpg' },
      { name: 'Oscar Isaac', character: 'Miguel O\'Hara / Spider-Man 2099', profileUrl: 'https://image.tmdb.org/t/p/w185/j3L9g7L4K9V1r8T3e6B6H6r8V4.jpg' },
      { name: 'Jake Johnson', character: 'Peter B. Parker', profileUrl: 'https://image.tmdb.org/t/p/w185/l4L9Q9k2r8V3t6hV4Oa7w6L3c6.jpg' },
    ],
    director: 'Joaquim Dos Santos, Kemp Powers',
    writers: ['Phil Lord', 'Christopher Miller', 'Dave Callaham'],
    producers: ['Avi Arad', 'Amy Pascal', 'Phil Lord', 'Christopher Miller'],
    country: 'United States',
    language: 'English',
    synopsis: 'Miles Morales catapults across the Multiverse, where he encounters the Spider-Society charged with protecting its very existence from a catastrophic threat.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BNThiZjA3MjItZGY5Ni00ZmJhLWEwN2EtOTBlYTA4Y2E0M2ZmXkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BNThiZjA3MjItZGY5Ni00ZmJhLWEwN2EtOTBlYTA4Y2E0M2ZmXkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=cqGjhVJWtEg',
    keywords: ['multiverse', 'spider-man', 'spider-society', 'superhero', 'animation'],
    similarTitles: ['Spider-Man: Into the Spider-Verse', 'Spider-Man: No Way Home', 'The Incredibles'],
  },
  {
    imdbId: 'tt1856101',
    title: 'Blade Runner 2049',
    originalTitle: 'Blade Runner 2049',
    releaseDate: '2017-10-06',
    year: 2017,
    rating: '8.0',
    imdbVotes: '650,000',
    certification: 'R',
    duration: '2h 44m',
    genres: ['Sci-Fi', 'Cyberpunk', 'Thriller'],
    cast: [
      { name: 'Ryan Gosling', character: 'Officer K', profileUrl: 'https://image.tmdb.org/t/p/w185/lyUyVARQKhGxaxy0FbPJCQRpiaW.jpg' },
      { name: 'Harrison Ford', character: 'Rick Deckard', profileUrl: 'https://image.tmdb.org/t/p/w185/7CcoVFTogQE5nG4VTM59Z5xHjB.jpg' },
      { name: 'Ana de Armas', character: 'Joi', profileUrl: 'https://image.tmdb.org/t/p/w185/14xEMXh4w1K9k2r8V3t6hV4Oa7w.jpg' },
      { name: 'Jared Leto', character: 'Niander Wallace', profileUrl: 'https://image.tmdb.org/t/p/w185/8k2L9g4Q6L3c6C1L9Q9k2r8V3t6.jpg' },
    ],
    director: 'Denis Villeneuve',
    writers: ['Hampton Fancher', 'Michael Green', 'Philip K. Dick'],
    producers: ['Andrew A. Kosove', 'Broderick Johnson', 'Bud Yorkin'],
    country: 'United States',
    language: 'English',
    synopsis: 'Young Blade Runner K unearths a long-buried secret with the potential to plunge society into chaos, leading him on a quest to find former blade runner Rick Deckard.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=gCcx85zbxz4',
    keywords: ['cyberpunk', 'replicant', 'future', 'dystopia', 'artificial intelligence'],
    similarTitles: ['Blade Runner', 'Dune: Part Two', 'Arrival'],
  },
  {
    imdbId: 'tt1392190',
    title: 'Mad Max: Fury Road',
    originalTitle: 'Mad Max: Fury Road',
    releaseDate: '2015-05-15',
    year: 2015,
    rating: '8.1',
    imdbVotes: '1,100,000',
    certification: 'R',
    duration: '2h 00m',
    genres: ['Action', 'Adventure', 'Sci-Fi'],
    cast: [
      { name: 'Tom Hardy', character: 'Max Rockatansky', profileUrl: 'https://image.tmdb.org/t/p/w185/yVGF93vbhGhgWukRJ7KiVIz7LlK.jpg' },
      { name: 'Charlize Theron', character: 'Imperator Furiosa', profileUrl: 'https://image.tmdb.org/t/p/w185/1p3b4c9g4Q6L3c6C1L9Q9k2r8V3.jpg' },
      { name: 'Nicholas Hoult', character: 'Nux', profileUrl: 'https://image.tmdb.org/t/p/w185/8k2L9g4Q6L3c6C1L9Q9k2r8V3t6.jpg' },
      { name: 'Hugh Keays-Byrne', character: 'Immortan Joe', profileUrl: 'https://image.tmdb.org/t/p/w185/j3L9g7L4K9V1r8T3e6B6H6r8V4.jpg' },
    ],
    director: 'George Miller',
    writers: ['George Miller', 'Brendan McCarthy', 'Nico Lathouris'],
    producers: ['Doug Mitchell', 'George Miller'],
    country: 'Australia, United States',
    language: 'English',
    synopsis: 'In a post-apocalyptic wasteland, a woman rebels against a tyrannical ruler in search of her homeland with the aid of a group of prisoners and a drifter named Max.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BZDRkODJhOTgtOTc1OC00NTgzLTk4NjItNDgxZDY4YjlmNDY2XkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BZDRkODJhOTgtOTc1OC00NTgzLTk4NjItNDgxZDY4YjlmNDY2XkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=hEJnMQG9ev8',
    keywords: ['post-apocalyptic', 'wasteland', 'car chase', 'desert', 'survival'],
    similarTitles: ['Furiosa: A Mad Max Saga', 'Dune: Part Two', 'Terminator 2'],
  },
  {
    imdbId: 'tt1375666',
    title: 'Inception',
    originalTitle: 'Inception',
    releaseDate: '2010-07-16',
    year: 2010,
    rating: '8.8',
    imdbVotes: '2,600,000',
    certification: 'PG-13',
    duration: '2h 28m',
    genres: ['Action', 'Sci-Fi', 'Thriller'],
    cast: [
      { name: 'Leonardo DiCaprio', character: 'Dom Cobb', profileUrl: 'https://image.tmdb.org/t/p/w185/wo2hJpn04vbtmh0B9utCFdsQhxM.jpg' },
      { name: 'Joseph Gordon-Levitt', character: 'Arthur', profileUrl: 'https://image.tmdb.org/t/p/w185/4DalBpqK0nFf6v1L9Q9k2r8V3t6.jpg' },
      { name: 'Elliot Page', character: 'Ariadne', profileUrl: 'https://image.tmdb.org/t/p/w185/7CcoVFTogQE5nG4VTM59Z5xHjB.jpg' },
      { name: 'Tom Hardy', character: 'Eames', profileUrl: 'https://image.tmdb.org/t/p/w185/yVGF93vbhGhgWukRJ7KiVIz7LlK.jpg' },
    ],
    director: 'Christopher Nolan',
    writers: ['Christopher Nolan'],
    producers: ['Emma Thomas', 'Christopher Nolan'],
    country: 'United States',
    language: 'English',
    synopsis: 'A thief who steals corporate secrets through dream-sharing technology is given the inverse task of planting an idea into the subconscious of a powerful CEO.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=YoHD9XEInc0',
    keywords: ['dream', 'subconscious', 'heist', 'mind-bending', 'architecture'],
    similarTitles: ['Interstellar', 'The Matrix', 'Shutter Island'],
  },
  {
    imdbId: 'tt0816692',
    title: 'Interstellar',
    originalTitle: 'Interstellar',
    releaseDate: '2014-11-07',
    year: 2014,
    rating: '8.7',
    imdbVotes: '2,100,000',
    certification: 'PG-13',
    duration: '2h 49m',
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    cast: [
      { name: 'Matthew McConaughey', character: 'Joseph Cooper', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/3/8927.jpg' },
      { name: 'Anne Hathaway', character: 'Dr. Amelia Brand', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/254/635982.jpg' },
      { name: 'Jessica Chastain', character: 'Murphy Cooper', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/62/157467.jpg' },
      { name: 'Michael Caine', character: 'Professor John Brand', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/32/81180.jpg' },
    ],
    director: 'Christopher Nolan',
    writers: ['Jonathan Nolan', 'Christopher Nolan'],
    producers: ['Emma Thomas', 'Christopher Nolan', 'Lynda Obst'],
    country: 'United States',
    language: 'English',
    synopsis: 'When Earth becomes uninhabitable in the future, a former NASA pilot leads a team of explorers through a wormhole near Saturn to secure humanity a new home.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BYzdjMDAxZGItMjI2My00ODA1LTlkNzItOWFjMDU5ZDJlYWY3XkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BYzdjMDAxZGItMjI2My00ODA1LTlkNzItOWFjMDU5ZDJlYWY3XkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=zSWdZVtXT7E',
    keywords: ['space', 'wormhole', 'black hole', 'relativity', 'time travel'],
    similarTitles: ['Inception', 'Contact', '2001: A Space Odyssey'],
  },
  {
    imdbId: 'tt1745960',
    title: 'Top Gun: Maverick',
    originalTitle: 'Top Gun: Maverick',
    releaseDate: '2022-05-27',
    year: 2022,
    rating: '8.2',
    imdbVotes: '680,000',
    certification: 'PG-13',
    duration: '2h 10m',
    genres: ['Action', 'Drama'],
    cast: [
      { name: 'Tom Cruise', character: 'Capt. Pete "Maverick" Mitchell', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/31/79932.jpg' },
      { name: 'Miles Teller', character: 'Lt. Bradley "Rooster" Bradshaw', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/44/111815.jpg' },
      { name: 'Jennifer Connelly', character: 'Penny Benjamin', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/5/13303.jpg' },
      { name: 'Jon Hamm', character: 'Vice Adm. Beau "Cyclone" Simpson', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/1/4093.jpg' },
    ],
    director: 'Joseph Kosinski',
    writers: ['Ehren Kruger', 'Eric Warren Singer', 'Christopher McQuarrie'],
    producers: ['Jerry Bruckheimer', 'Tom Cruise', 'Christopher McQuarrie', 'David Ellison'],
    country: 'United States',
    language: 'English',
    synopsis: 'After thirty years as one of the Navy top aviators, Pete Maverick Mitchell must train a detachment of Top Gun graduates for a specialized mission against the clock.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BMDBkZDNjMWEtOTdmMi00NmExLTg5MmMtNTFlYTJlNWY5YTdmXkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BMDBkZDNjMWEtOTdmMi00NmExLTg5MmMtNTFlYTJlNWY5YTdmXkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=giXco2jaZ_4',
    keywords: ['fighter jet', 'navy pilot', 'dogfight', 'sequel', 'aviation'],
    similarTitles: ['Top Gun', 'Mission: Impossible - Fallout', 'First Man'],
  },
  {
    imdbId: 'tt2193021',
    title: 'Arrow',
    originalTitle: 'Arrow',
    releaseDate: '2012-10-10',
    year: 2012,
    rating: '7.5',
    imdbVotes: '440,000',
    certification: 'TV-14',
    duration: '42m / ep',
    genres: ['Action', 'Adventure', 'Crime', 'Drama', 'Sci-Fi'],
    cast: [
      { name: 'Stephen Amell', character: 'Oliver Queen / Green Arrow', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/506/1267106.jpg' },
      { name: 'Katie Cassidy', character: 'Laurel Lance / Black Canary', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/97/243909.jpg' },
      { name: 'David Ramsey', character: 'John Diggle / Spartan', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/1/2927.jpg' },
      { name: 'Emily Bett Rickards', character: 'Felicity Smoak / Overwatch', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/2/6079.jpg' },
    ],
    director: 'Greg Berlanti, Marc Guggenheim, Andrew Kreisberg',
    writers: ['Greg Berlanti', 'Marc Guggenheim', 'Andrew Kreisberg', 'Mort Weisinger', 'George Papp'],
    producers: ['Greg Berlanti', 'Marc Guggenheim', 'Andrew Kreisberg'],
    country: 'United States',
    language: 'English',
    synopsis: 'Spoiled billionaire playboy Oliver Queen is missing and presumed dead when his yacht is lost at sea. He returns five years later, a changed man, determined to clean up the city as a hooded vigilante armed with a bow.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BNjRlNjNlY2YtYzQxNS00ZTUzLTkwMTQtMjM0YjZlOWQwZmFkXkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BNjRlNjNlY2YtYzQxNS00ZTUzLTkwMTQtMjM0YjZlOWQwZmFkXkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=XQS7JSTpeU4',
    keywords: ['superhero', 'vigilante', 'dc comics', 'archer', 'secret identity'],
    similarTitles: ['The Flash', 'Daredevil', 'Gotham'],
    contentType: 'series',
  },
  {
    imdbId: 'tt0944947',
    title: 'Game of Thrones',
    originalTitle: 'Game of Thrones',
    releaseDate: '2011-04-17',
    year: 2011,
    rating: '9.2',
    imdbVotes: '2,300,000',
    certification: 'TV-MA',
    duration: '57m / ep',
    genres: ['Action', 'Adventure', 'Drama', 'Fantasy'],
    cast: [
      { name: 'Emilia Clarke', character: 'Daenerys Targaryen', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/460/1150100.jpg' },
      { name: 'Kit Harington', character: 'Jon Snow', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/1/3229.jpg' },
      { name: 'Peter Dinklage', character: 'Tyrion Lannister', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/593/1483516.jpg' },
      { name: 'Lena Headey', character: 'Cersei Lannister', profileUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/458/1145115.jpg' },
    ],
    director: 'David Benioff, D.B. Weiss',
    writers: ['David Benioff', 'D.B. Weiss', 'George R.R. Martin'],
    producers: ['David Benioff', 'D.B. Weiss', 'Carolyn Strauss'],
    country: 'United States, United Kingdom',
    language: 'English',
    synopsis: 'Nine noble families fight for control over the lands of Westeros, while an ancient enemy returns after being dormant for millennia.',
    posterNormal: 'https://m.media-amazon.com/images/M/MV5BNGYxOGJkMjItZjVkZC00OGEzLWExNjktOTZmNGZhZmRlMTk2XkEyXkFqcGc@._V1_UX500_.jpg',
    backdropUrl: 'https://m.media-amazon.com/images/M/MV5BNGYxOGJkMjItZjVkZC00OGEzLWExNjktOTZmNGZhZmRlMTk2XkEyXkFqcGc@._V1_UX1200_.jpg',
    trailerUrl: 'https://www.youtube.com/watch?v=KPLWWIOCOOQ',
    keywords: ['iron throne', 'dragons', 'medieval fantasy', 'dynasty', 'white walkers'],
    similarTitles: ['House of the Dragon', 'The Witcher', 'Vikings'],
    contentType: 'series',
  },
];

/**
 * Resolves metadata from dual TMDB/OMDb APIs, built-in dictionary fallback,
 * TVMaze, and key-free IMDb/iTunes suggestion endpoints.
 */
export async function fetchExternalMetadata(rawQuery) {
  const query = String(rawQuery || '').trim();
  if (!query) return null;

  // 1. Dual TMDB + OMDb API Auto-Fetch Engine (Phase 9)
  const dualResult = await fetchDualApiMetadata(query);
  if (dualResult) return dualResult;

  // 2. Built-in rich cinema dictionary (works offline and gives full plots/ratings)
  const qLower = query.toLowerCase();
  const dictHit = METADATA_DICTIONARY.find(
    (m) => m.imdbId.toLowerCase() === qLower || m.title.toLowerCase().includes(qLower)
  );
  if (dictHit) return { ...dictHit, source: 'dictionary' };

  // 3. Public TVMaze API for TV Series (No API key needed)
  try {
    const tvHit = await fetchTvMazeMetadata(query);
    if (tvHit && tvHit.synopsis) return tvHit;
  } catch {}

  // 4. Public key-free IMDb suggestion + optional iTunes Search enrichment (title queries only)
  const isImdbId = /^tt\d+$/i.test(query);
  const firstChar = (qLower.replace(/[^a-z0-9]/g, '')[0] || 'a');
  const imdbUrl = `https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encodeURIComponent(query)}.json`;
  const [imdbResult, itunesResult] = await Promise.allSettled([
    fetch(imdbUrl, { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null)),
    isImdbId
      ? Promise.resolve(null)
      : fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=movie&limit=3`, {
          signal: AbortSignal.timeout(5000),
        }).then((r) => (r.ok ? r.json() : null)),
  ]);

  const imdbList = imdbResult.status === 'fulfilled' && imdbResult.value?.d ? imdbResult.value.d : [];
  const imdbHit = (isImdbId
    ? imdbList.find((x) => String(x.id || '').toLowerCase() === qLower)
    : null)
    || imdbList.find((x) => x.qid === 'movie' || x.q === 'feature' || x.qid === 'tvSeries')
    || imdbList[0];

  const itResults = itunesResult.status === 'fulfilled' && Array.isArray(itunesResult.value?.results) ? itunesResult.value.results : [];
  const itHit = !isImdbId
    ? (itResults.find((x) => ['feature-movie', 'tv-episode', 'tv-season'].includes(x.kind || x.wrapperType)) || itResults[0])
    : null;

  if (!imdbHit && !itHit) return null;

  const rawPoster = imdbHit?.i?.imageUrl || (itHit?.artworkUrl100 ? itHit.artworkUrl100.replace('100x100bb', '600x900bb') : '');
  const sizedPoster = rawPoster.includes('._V1_')
    ? rawPoster.replace(/\._V1_.*?\.jpg$/i, '._V1_UX500_.jpg')
    : rawPoster;

  const castStr = imdbHit?.s || '';
  const mins = itHit?.trackTimeMillis ? Math.round(itHit.trackTimeMillis / 60000) : null;
  const relDate = itHit?.releaseDate ? itHit.releaseDate.slice(0, 10) : '';
  const isSeries = imdbHit?.qid === 'tvSeries' || imdbHit?.qid === 'tvMiniSeries' || itHit?.kind === 'tv-episode' || itHit?.wrapperType === 'tv-season';

  return {
    source: 'imdb-suggestion',
    imdbId: imdbHit?.id || (isImdbId ? query : ''),
    title: imdbHit?.l || itHit?.trackName || itHit?.collectionName || query,
    originalTitle: imdbHit?.l || itHit?.trackName || query,
    releaseDate: relDate,
    year: imdbHit?.y || (itHit?.releaseDate ? new Date(itHit.releaseDate).getUTCFullYear() : null),
    rating: '',
    imdbVotes: '',
    certification: '',
    duration: formatDurationMinutes(mins) || '',
    genres: itHit?.primaryGenreName ? [itHit.primaryGenreName] : [],
    cast: castStr ? castStr.split(',').map((s) => ({ name: s.trim(), character: '', profileUrl: '' })) : [],
    director: (!isImdbId && itHit?.artistName) ? itHit.artistName : '',
    writers: (!isImdbId && itHit?.artistName) ? [itHit.artistName] : [],
    producers: [],
    country: '',
    language: '',
    synopsis: itHit?.longDescription || itHit?.shortDescription || '',
    posterNormal: sizedPoster,
    posterLow: sizedPoster,
    backdropUrl: sizedPoster,
    trailerUrl: '',
    keywords: itHit?.primaryGenreName ? [itHit.primaryGenreName] : [],
    similarTitles: [],
    contentType: isSeries ? 'series' : 'movie',
  };
}


