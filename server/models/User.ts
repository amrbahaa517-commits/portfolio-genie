import mongoose, { Schema } from 'mongoose';
import type { AuthProviderName } from '../types.ts';

export interface IUserDoc {
  email: string;
  passwordHash?: string;
  fullName: string;
  avatarUrl: string;
  emailVerified: boolean;
  googleId?: string;
  githubId?: string;
  githubUsername?: string;
  githubIntegrationToken?: string;
  githubIntegrationUsername?: string;
  authProviders: AuthProviderName[];
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUserDoc>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: false },
    fullName: { type: String, required: true, trim: true },
    avatarUrl: { type: String, default: '' },
    emailVerified: { type: Boolean, default: false },
    googleId: { type: String, unique: true, sparse: true },
    githubId: { type: String, unique: true, sparse: true },
    githubUsername: { type: String, default: '' },
    githubIntegrationToken: { type: String, default: '' },
    githubIntegrationUsername: { type: String, default: '' },
    authProviders: {
      type: [String],
      enum: ['email', 'google', 'github'],
      default: ['email'],
    },
  },
  { timestamps: true },
);

export const UserModel =
  mongoose.models.User || mongoose.model<IUserDoc>('User', userSchema);
