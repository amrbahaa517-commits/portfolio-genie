import mongoose, { Schema } from 'mongoose';

// One row per saved portfolio. The working set (Profile / Skill / Project / Portfolio) is the
// portfolio currently open in the editor; a saved portfolio is a full snapshot of it.
const savedPortfolioSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    isPublished: { type: Boolean, default: false },
    templateId: { type: String, default: 'editorial' },
    // The language this portfolio is written and shown in, saved with it.
    language: { type: String, enum: ['en', 'ar'], default: 'en' },
    theme: { type: mongoose.Schema.Types.Mixed, default: {} },
    sections: { type: mongoose.Schema.Types.Mixed, default: {} },
    seo: { type: mongoose.Schema.Types.Mixed, default: {} },
    content: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

export const SavedPortfolioModel =
  mongoose.models.SavedPortfolio || mongoose.model('SavedPortfolio', savedPortfolioSchema);
