
import mongoose, { Schema } from 'mongoose';

const educationSchema = new Schema(
  {
    id: { type: String, required: true },
    institution: { type: String, required: true, trim: true },
    degree: { type: String, required: true, trim: true },
    field: { type: String, default: '', trim: true },
    startYear: { type: String, default: '' },
    endYear: { type: String, default: '' },
    description: { type: String, default: '' },
  },
  { _id: false },
);

const experienceSchema = new Schema(
  {
    id: { type: String, required: true },
    company: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    location: { type: String, default: '' },
    startDate: { type: String, default: '' },
    endDate: { type: String, default: '' },
    current: { type: Boolean, default: false },
    description: { type: String, default: '' },
  },
  { _id: false },
);

const certificationSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    issuer: { type: String, default: '', trim: true },
    issueDate: { type: String, default: '' },
    credentialId: { type: String, default: '' },
    credentialUrl: { type: String, default: '' },
    certificateFileUrl: { type: String, default: '' },
  },
  { _id: false },
);

const profileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    fullName: { type: String, default: '' },
    professionalTitle: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    aboutMe: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    location: { type: String, default: '' },
    locationAr: { type: String, default: '' },
    socialLinks: {
      github: { type: String, default: '' },
      linkedin: { type: String, default: '' },
      x: { type: String, default: '' },
      website: { type: String, default: '' },
    },
    education: { type: [educationSchema], default: [] },
    experience: { type: [experienceSchema], default: [] },
    certifications: { type: [certificationSchema], default: [] },
  },
  { timestamps: true },
);

export const ProfileModel =
  mongoose.models.Profile || mongoose.model('Profile', profileSchema);

