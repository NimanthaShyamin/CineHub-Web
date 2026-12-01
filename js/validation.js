/**
 * Shared Input Validation Utilities (Frontend + Backend ES6+ Module)
 */

const DIGITS_RE = /\d/;
// Allow Latin, Sinhala, Tamil, Hindi & all Unicode letters (\p{L}), combining marks (\p{M}), joiners (\u200C/\u200D), spaces & underscores
const VALID_NAME_RE = /^[\p{L}\p{M}\u200C\u200D\s._'-]+$/u;
const NON_ASCII_RE = /[^\x21-\x7E]/;
const PUNYCODE_RE = /(?:^|[@.])xn--/i;
const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

/**
 * Validates Community Discussion comment form fields.
 * - Name: required, must not contain digits 0-9, valid letters/spaces/underscores/.'- only
 * - Email: optional; if provided, must be a valid pure-ASCII email address
 * - Comment: required
 */
export function validateCommentFields({ name = '', email = '', comment = '' } = {}) {
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim();
  const cleanComment = String(comment || '').trim();

  const errors = {};

  if (!cleanName) {
    errors.name = 'Please enter your name.';
  } else if (DIGITS_RE.test(cleanName)) {
    errors.name = 'Name cannot contain numbers.';
  } else if (!VALID_NAME_RE.test(cleanName)) {
    errors.name = 'Please enter a valid name using letters, spaces, or underscores only.';
  }

  if (cleanEmail.length > 0) {
    if (NON_ASCII_RE.test(cleanEmail) || PUNYCODE_RE.test(cleanEmail) || !EMAIL_RE.test(cleanEmail)) {
      errors.email = 'Please enter a valid ASCII email address (e.g., name@example.com).';
    }
  }

  if (!cleanComment) {
    errors.comment = 'Please enter your comment or review.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    clean: {
      name: cleanName,
      email: cleanEmail,
      comment: cleanComment,
    },
  };
}

/**
 * Validates mandatory Video Stream URL, Resolution, and Source fields.
 * For TV Series (contentType === 'series'), movie-level Primary Stream URL is optional,
 * while Resolution, Source, and (when requireEpisodesForSeries is true) at least 1 valid episode stream are required.
 */
export function validateMovieStreamSelection({
  hlsUrl = '',
  resolution = '',
  videoSource = '',
  contentType = 'movie',
  episodes = null,
  requireEpisodesForSeries = false,
} = {}) {
  const cleanUrl = String(hlsUrl || '').trim();
  const cleanRes = String(resolution || '').trim();
  const cleanSrc = String(videoSource || '').trim();
  const isSeries = String(contentType || '').trim().toLowerCase() === 'series';

  const errors = {};
  const missing = [];

  if (!isSeries && !cleanUrl) {
    errors.hlsUrl = 'Primary Stream URL is required.';
    missing.push('Video Stream URL');
  }
  if (!cleanRes) {
    errors.resolution = 'Video Resolution is required.';
    missing.push('Video Resolution');
  }
  if (!cleanSrc) {
    errors.videoSource = 'Video Source is required.';
    missing.push('Video Source');
  }
  if (isSeries && requireEpisodesForSeries) {
    const hasEpisodeStream = Array.isArray(episodes) && episodes.some((ep) => Boolean(
      String(ep?.streamUrl || ep?.hlsUrl || ep?.videoUrl || ep?.servers?.[0]?.url || '').trim()
    ));
    if (!hasEpisodeStream) {
      errors.episodes = 'At least 1 episode must have a valid Stream URL.';
      missing.push('At least 1 Episode Stream URL');
    }
  }

  return {
    valid: missing.length === 0,
    errors,
    missing,
  };
}
