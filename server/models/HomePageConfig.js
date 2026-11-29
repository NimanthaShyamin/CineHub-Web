// server/models/HomePageConfig.js
import mongoose from 'mongoose';

const HomePageConfigSchema = new mongoose.Schema(
  {
    key:            { type: String, default: 'default', unique: true, trim: true },
    showHero:       { type: Boolean, default: true },
    showGenreBar:   { type: Boolean, default: true },
    showFooter:     { type: Boolean, default: true },
    adBlockWallEnabled: { type: Boolean, default: false },
    welcomePopup:   { type: mongoose.Schema.Types.Mixed, default: {} },
    navbarElements: [{ type: mongoose.Schema.Types.Mixed }],
    navLanguages:   [{ type: String, trim: true }],
    dismissedNavLanguages: [{ type: String, trim: true }],
    heroElements:   [{ type: mongoose.Schema.Types.Mixed }],
    heroSpotlight:  { type: mongoose.Schema.Types.Mixed, default: {} },
    genrePills:     [{ type: mongoose.Schema.Types.Mixed }],
    dismissedQuickFilters: [{ type: String, trim: true }],
    genrePillOffsets: { type: mongoose.Schema.Types.Mixed, default: {} },
    peoplePills:    [
      {
        label:  { type: String, trim: true },
        filter: { type: String, trim: true },
      },
    ],
    dismissedPeopleFilters: [{ type: String, trim: true }],
    rows:           [{ type: mongoose.Schema.Types.Mixed }],
    socialLinks:    [{ type: mongoose.Schema.Types.Mixed }],
    footerLinks:    [{ type: mongoose.Schema.Types.Mixed }],
    mobileLayout:   { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
);

export default mongoose.model('HomePageConfig', HomePageConfigSchema);
