// server/models/TaxonomyConfig.js
import mongoose from 'mongoose';

const TaxonomyConfigSchema = new mongoose.Schema(
  {
    key:              { type: String, default: 'default', unique: true, trim: true },
    customGenres:     [{ type: String, trim: true }],
    customIndustries: [{ type: String, trim: true }],
    customSubGenres:  [{ type: String, trim: true }],
  },
  { timestamps: true }
);

export default mongoose.model('TaxonomyConfig', TaxonomyConfigSchema);
