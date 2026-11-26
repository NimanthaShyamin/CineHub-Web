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

