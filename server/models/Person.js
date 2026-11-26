// server/models/Person.js
import mongoose from 'mongoose';

const PersonSchema = new mongoose.Schema(
  {
    name:       { type: String, required: true, trim: true, index: true },
    slug:       { type: String, unique: true, lowercase: true, trim: true, index: true },
    roles:      [{ type: String, default: 'actor' }],
    profileUrl: { type: String, default: '' },
    country:    { type: String, default: '' },
    language:   { type: String, default: '' },
    industry:   { type: String, default: 'Hollywood' },
    bio:        { type: String, default: '' },
    movies: [{
      movieId:      { type: String, required: true },
      title:        { type: String, required: true },
      slug:         { type: String, default: '' },
      role:         { type: String, default: 'actor' },
      character:    { type: String, default: '' },
      year:         { type: Number, default: null },
      posterNormal: { type: String, default: '' },
    }],
  },
  { timestamps: true }
);

PersonSchema.pre('save', function (next) {
  if (!this.slug) {
    this.slug = this.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }
  next();
});

export default mongoose.model('Person', PersonSchema);
