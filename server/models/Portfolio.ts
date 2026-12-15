import mongoose, { Schema } from 'mongoose';

const portfolioSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    isPublished: { type: Boolean, default: false },
    templateId: {
      type: String,
      enum: ['editorial', 'obsidian', 'bento', 'monograph'],
      default: 'editorial',
    },
    theme: {
      primaryColor: { type: String, default: '#2563EB' },
      backgroundMode: { type: String, enum: ['light', 'dark'], default: 'light' },
      fontPairing: {
        type: String,
        enum: ['jakarta-dm', 'fraunces-dm', 'mono-jakarta'],
        default: 'jakarta-dm',
      },
      layoutDensity: { type: String, enum: ['comfortable', 'compact'], default: 'comfortable' },
      animationStyle: { type: String, enum: ['subtle', 'fade', 'slide', 'none'], default: 'subtle' },
    },
    sections: {
      hero: { type: Boolean, default: true },
      about: { type: Boolean, default: true },
      skills: { type: Boolean, default: true },
      projects: { type: Boolean, default: true },
      experience: { type: Boolean, default: true },
      education: { type: Boolean, default: true },
      certifications: { type: Boolean, default: true },
      contact: { type: Boolean, default: true },
    },
    seo: {
      title: { type: String, default: '' },
      description: { type: String, default: '' },
      keywords: { type: [String], default: [] },
    },
    views: { type: Number, default: 0 },
    translationCache: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

export const PortfolioModel =
  mongoose.models.Portfolio || mongoose.model('Portfolio', portfolioSchema);

