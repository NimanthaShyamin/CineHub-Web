// server/models/Movie.js
import mongoose from 'mongoose';

const MovieSchema = new mongoose.Schema(
  {
    // Core identity
    title:        { type: String, required: true, trim: true },
    slug:         { type: String, unique: true, lowercase: true, trim: true },
    imdbId:       { type: String, default: '' },

    // Metadata
    year:         { type: Number },
    rating:       { type: String, default: 'NR' },   // e.g. "PG-13", "R", "8.4/10"
    duration:     { type: String, default: '' },      // e.g. "2h 28m"
    quality:      { type: String, default: '', trim: true },
    resolution:   { type: String, default: '', trim: true },
    videoSource:  { type: String, default: '', trim: true },
    effectiveSource: { type: String, default: '', trim: true },
    isReencoded:  { type: Boolean, default: false },
    techTags:     [{ type: String, trim: true }],
    genres:       [{ type: String, trim: true }],
    // Cast: supports both plain strings and structured objects { name, character, profileUrl }
    cast:         [{ type: mongoose.Schema.Types.Mixed }],
    synopsis:     { type: String, default: '' },

    // Assets
    posterNormal: { type: String, default: '' },      // High-res WebP URL
    posterLow:    { type: String, default: '' },      // Low-data SVG / tiny WebP
    backdropUrl:  { type: String, default: '' },      // Hero backdrop image URL
    backdropPosition: { type: String, default: 'center 20%' }, // Spotlight / Hero vertical focal point
    backdropFlip: { type: Boolean, default: false },  // Horizontal mirror toggle for Hero backdrop

    // Streaming (mandatory for movies via API validation; optional top-level for TV series)
    hlsUrl:       { type: String, default: '', trim: true },   // HLS .m3u8 manifest URL
    servers: [{
      name: { type: String, default: '' },
      url:  { type: String, default: '' },
      type: { type: String, enum: ['hls', 'embed', 'mp4', 'peertube', ''], default: 'hls' },
    }],
    subtitles: [{
      lang:  { type: String, default: 'en' },
      label: { type: String, default: 'English' },
      url:   { type: String, default: '' },
    }],

    // CMS / Catalogue
    section: {
      type: String,
      enum: ['trending', 'action', 'both', 'hero'],
      default: 'trending',
    },
    isFeatured:   { type: Boolean, default: false },
    views:        { type: Number, default: 0 },
    lastViewedAt: { type: Date, default: null },
    tmdbId:       { type: String, default: '', trim: true },

    // TV Series Support (D2 + Phase 12 Per-Episode Streams/Downloads)
    contentType: { type: String, enum: ['movie', 'series'], default: 'movie' },
    episodes: [{
      season:          { type: Number, default: 1 },
      episode:         { type: Number, default: 1 },
      title:           { type: String, default: '', trim: true },
      streamUrl:       { type: String, default: '', trim: true },
      hlsUrl:          { type: String, default: '', trim: true },
      resolution:      { type: String, default: '', trim: true },
      videoSource:     { type: String, default: '', trim: true },
      effectiveSource: { type: String, default: '', trim: true },
      isReencoded:     { type: Boolean, default: false },
      servers: [{
        name: { type: String, default: '', trim: true },
        type: { type: String, enum: ['hls', 'embed', 'mp4', 'peertube', ''], default: 'hls' },
        url:  { type: String, default: '', trim: true },
      }],
      subtitles: [{
        label: { type: String, default: 'English', trim: true },
        lang:  { type: String, default: 'en', trim: true },
        url:   { type: String, default: '', trim: true },
      }],
      downloads: [{
        platform: { type: String, default: 'direct', trim: true },
        label:    { type: String, default: '', trim: true },
        quality:  { type: String, default: '1080p', trim: true },
        size:     { type: String, default: '', trim: true },
        url:      { type: String, default: '', trim: true },
      }],
    }],

    // Extended Metadata (Phase 6 / Milestone F1)
    director:       { type: String, default: '', trim: true },
    country:        { type: String, default: '', trim: true },
    language:       { type: String, default: '', trim: true },
    subtitleAuthor: { type: String, default: '', trim: true },
    trailerUrl:     { type: String, default: '', trim: true },

    // Extended Metadata (Phase 9 / Milestone G1 — TMDB + OMDb Rich Data)
    originalTitle: { type: String, default: '', trim: true },
    releaseDate:   { type: String, default: '', trim: true },
    certification: { type: String, default: '', trim: true },
    imdbVotes:     { type: String, default: '', trim: true },
    writers:       [{ type: String, trim: true }],
    producers:     [{ type: String, trim: true }],
    keywords:      [{ type: String, trim: true }],
    similarTitles: [{ type: String, trim: true }],

    // 6-Category Taxonomy
    formatMedium:    [{ type: String, trim: true }],
    filmIndustry:    { type: String, default: '', trim: true },
    audienceRating:  { type: String, default: '', trim: true },
    productionScale: [{ type: String, trim: true }],
    subGenres:       [{ type: String, trim: true }],

    // Downloads (Phase 6 / Milestone F1 + Phase 12 Multi-Platform)
    downloads: [{
      platform: { type: String, default: 'direct', trim: true },
      label:    { type: String, default: '', trim: true },
      quality:  { type: String, default: '1080p', trim: true },
      size:     { type: String, default: '', trim: true },
      url:      { type: String, default: '', trim: true },
    }],

    // Public Comments (Phase 6 / Milestone F1)
    comments: [{
      name:      { type: String, required: true, trim: true },
      email:     { type: String, default: '', trim: true },
      comment:   { type: String, required: true, trim: true },
      createdAt: { type: Date, default: Date.now },
    }],
  },
  { timestamps: true }
);

// Auto-generate slug from title if not provided
MovieSchema.pre('save', function (next) {
  if (!this.slug) {
    this.slug = this.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }
  next();
});

export default mongoose.model('Movie', MovieSchema);

