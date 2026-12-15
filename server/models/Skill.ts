import mongoose, { Schema } from 'mongoose';

const skillSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, default: 'Frontend' },
    level: {
      type: String,
      enum: ['Beginner', 'Intermediate', 'Advanced', 'Expert'],
      default: 'Intermediate',
    },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const SkillModel =
  mongoose.models.Skill || mongoose.model('Skill', skillSchema);
