
import mongoose, { Schema } from 'mongoose';

const projectSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    titleAr: { type: String, default: '' },
    description: { type: String, default: '' },
    descriptionAr: { type: String, default: '' },
    technologies: { type: [String], default: [] },
    imageUrl: { type: String, default: '' },
    githubUrl: { type: String, default: '' },
    liveUrl: { type: String, default: '' },
    featured: { type: Boolean, default: false },
    source: { type: String, enum: ['manual', 'github'], default: 'manual' },
    githubRepoId: { type: Number, required: false },
    stars: { type: Number, default: 0 },
    language: { type: String, default: '' },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

projectSchema.index({ userId: 1, githubRepoId: 1 }, { sparse: true });

export const ProjectModel =
  mongoose.models.Project || mongoose.model('Project', projectSchema);

