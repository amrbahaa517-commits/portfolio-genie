
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { ensureUserWorkspace, repo } from '../db/repository.ts';
import { warmTranslationsForUser } from './aiRoutes.ts';
import { requireAuth, sanitizeUrl, type AuthenticatedRequest } from '../utils/auth.ts';
import type { CertificationItem, EducationItem, ExperienceItem, UserRecord } from '../types.ts';

export const profileRouter = Router();

const MAX_AVATAR_BYTES = 4 * 1024 * 1024; // 4 MB
const MAX_CERT_BYTES = 8 * 1024 * 1024; // 8 MB
const UPLOADS_DIR = path.resolve('.data', 'uploads');

function detectImageExtension(mimeType: string, buf: Buffer): 'png' | 'jpg' | 'webp' | null {
  const normalized = mimeType.toLowerCase().trim();
  if (
    normalized === 'image/png' &&
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'png';
  }
  if (
    (normalized === 'image/jpeg' || normalized === 'image/jpg') &&
    buf.length >= 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  ) {
    return 'jpg';
  }
  if (
    normalized === 'image/webp' &&
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

export async function saveAvatarFromBase64(
  user: UserRecord,
  mimeType: string,
  dataBase64: string,
): Promise<string> {
  const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/i, '').trim();
  if (!cleanBase64) {
    throw new Error('Image payload is empty.');
  }
  const buf = Buffer.from(cleanBase64, 'base64');
  if (buf.length === 0 || buf.length > MAX_AVATAR_BYTES) {
    throw new Error('Profile photo must be between 1 byte and 4 MB.');
  }
  const ext = detectImageExtension(mimeType, buf);
  if (!ext) {
    throw new Error('Unsupported or invalid image file. Please upload a valid PNG, JPG, or WebP photo.');
  }

  // Store the photo inline in the database. The container filesystem is wiped on
  // every deploy, so anything written to disk disappears and the photo breaks.
  const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  const avatarUrl = `data:${mime};base64,${buf.toString('base64')}`;
  await ensureUserWorkspace(user);
  await Promise.all([
    repo.users.update(user.id, { avatarUrl }),
    repo.profiles.upsert(user.id, { avatarUrl }),
  ]);
  return avatarUrl;
}

profileRouter.get('/api/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  await ensureUserWorkspace(user);
  const profile = await repo.profiles.findByUserId(user.id);
  res.json({ profile });
});

profileRouter.post('/api/profile/avatar', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const { mimeType, dataBase64 } = req.body ?? {};
    if (typeof mimeType !== 'string' || typeof dataBase64 !== 'string') {
      res.status(400).json({ error: 'Both mimeType and dataBase64 are required.' });
      return;
    }
    const avatarUrl = await saveAvatarFromBase64(user, mimeType, dataBase64);
    const profile = await repo.profiles.findByUserId(user.id);
    res.json({ avatarUrl, profile });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to upload profile photo.';
    res.status(400).json({ error: message });
  }
});

function detectCertificateExtension(mimeType: string, buf: Buffer): 'pdf' | 'png' | 'jpg' | 'webp' | null {
  const normalized = mimeType.toLowerCase().trim();
  if (
    normalized === 'application/pdf' &&
    buf.length >= 5 &&
    buf.subarray(0, 5).toString('ascii') === '%PDF-'
  ) {
    return 'pdf';
  }
  return detectImageExtension(normalized, buf);
}

profileRouter.post('/api/profile/certificate', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const { certificationId, mimeType, dataBase64 } = req.body ?? {};
    if (typeof mimeType !== 'string' || typeof dataBase64 !== 'string') {
      res.status(400).json({ error: 'Both mimeType and dataBase64 are required.' });
      return;
    }

    const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/i, '').trim();
    const buf = Buffer.from(cleanBase64, 'base64');
    if (buf.length === 0 || buf.length > MAX_CERT_BYTES) {
      res.status(400).json({ error: 'Certificate file must be between 1 byte and 8 MB.' });
      return;
    }

    const ext = detectCertificateExtension(mimeType, buf);
    if (!ext) {
      res.status(400).json({ error: 'Unsupported or invalid certificate file. Upload a valid PDF, PNG, JPG, or WebP.' });
      return;
    }

    const normalizedMime = ext === 'pdf'
      ? 'application/pdf'
      : ext === 'jpg'
        ? 'image/jpeg'
        : `image/${ext}`;
    const certificateFileUrl = `data:${normalizedMime};base64,${cleanBase64}`;

    await ensureUserWorkspace(user);
    let profile = await repo.profiles.findByUserId(user.id);
    if (profile && typeof certificationId === 'string' && certificationId.trim()) {
      const targetId = certificationId.trim();
      const hasMatch = (profile.certifications || []).some((c) => c.id === targetId);
      if (hasMatch) {
        const nextCerts = profile.certifications.map((c) =>
          c.id === targetId ? { ...c, certificateFileUrl } : c,
        );
        profile = await repo.profiles.upsert(user.id, { certifications: nextCerts });
      }
    }

    res.json({ certificateFileUrl, profile });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to upload certificate file.';
    res.status(400).json({ error: message });
  }
});

profileRouter.put('/api/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const body = req.body ?? {};

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 100) : user.fullName;
    if (!fullName) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }

    const social = body.socialLinks ?? {};
    const education: EducationItem[] = Array.isArray(body.education)
      ? body.education
          .filter((e: unknown): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
          .slice(0, 20)
          .map((e: Record<string, unknown>, idx: number) => ({
            id: typeof e['id'] === 'string' && e['id'] ? e['id'] : `edu_${Date.now()}_${idx}`,
            institution: String(e['institution'] ?? '').trim().slice(0, 140),
            degree: String(e['degree'] ?? '').trim().slice(0, 140),
            field: String(e['field'] ?? '').trim().slice(0, 140),
            fieldAr: String(e['fieldAr'] ?? '').trim().slice(0, 140),
            degreeAr: String(e['degreeAr'] ?? '').trim().slice(0, 140),
            startYear: String(e['startYear'] ?? '').trim().slice(0, 20),
            endYear: String(e['endYear'] ?? '').trim().slice(0, 20),
            description: String(e['description'] ?? '').trim().slice(0, 800),
            descriptionAr: String(e['descriptionAr'] ?? '').trim().slice(0, 800),
          }))
      : [];

      const experience: ExperienceItem[] = Array.isArray(body.experience)
      ? body.experience
          .filter((e: unknown): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
          .slice(0, 20)
          .map((e: Record<string, unknown>, idx: number) => ({
            id: typeof e['id'] === 'string' && e['id'] ? e['id'] : `exp_${Date.now()}_${idx}`,
            company: String(e['company'] ?? '').trim().slice(0, 140),
            role: String(e['role'] ?? '').trim().slice(0, 140),
            roleAr: String(e['roleAr'] ?? '').trim().slice(0, 140),
            companyAr: String(e['companyAr'] ?? '').trim().slice(0, 140),
            location: String(e['location'] ?? '').trim().slice(0, 100),
            startDate: String(e['startDate'] ?? '').trim().slice(0, 30),
            endDate: String(e['endDate'] ?? '').trim().slice(0, 30),
            current: Boolean(e['current']),
            description: String(e['description'] ?? '').trim().slice(0, 1500),
            descriptionAr: String(e['descriptionAr'] ?? '').trim().slice(0, 1500),
          }))
      : [];

    const certifications: CertificationItem[] = Array.isArray(body.certifications)
      ? body.certifications
          .filter((c: unknown): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .slice(0, 30)
          .map((c: Record<string, unknown>, idx: number) => ({
            id: typeof c['id'] === 'string' && c['id'] ? c['id'] : `cert_${Date.now()}_${idx}`,
            name: String(c['name'] ?? '').trim().slice(0, 160),
            nameAr: String(c['nameAr'] ?? '').trim().slice(0, 160),
            issuerAr: String(c['issuerAr'] ?? '').trim().slice(0, 140),
            issuer: String(c['issuer'] ?? '').trim().slice(0, 140),
            issueDate: String(c['issueDate'] ?? '').trim().slice(0, 40),
            credentialId: String(c['credentialId'] ?? '').trim().slice(0, 100),
            credentialUrl: sanitizeUrl(c['credentialUrl']),
            certificateFileUrl: sanitizeUrl(c['certificateFileUrl']),
          }))
          .filter((c: CertificationItem) => c.name)
      : [];

    const avatarUrl = sanitizeUrl(body.avatarUrl);
    const profile = await repo.profiles.upsert(user.id, {
      fullName,
      professionalTitle: typeof body.professionalTitle === 'string' ? body.professionalTitle.trim().slice(0, 140) : '',
      avatarUrl,
      aboutMe: typeof body.aboutMe === 'string' ? body.aboutMe.trim().slice(0, 4000) : '',
      aboutMeAr: typeof body.aboutMeAr === 'string' ? body.aboutMeAr.trim().slice(0, 4000) : '',
      professionalTitleAr: typeof body.professionalTitleAr === 'string' ? body.professionalTitleAr.trim().slice(0, 140) : '',
      locationAr: typeof body.locationAr === 'string' ? body.locationAr.trim().slice(0, 120) : '',
      email: typeof body.email === 'string' ? body.email.trim().slice(0, 140) : user.email,
      phone: typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : '',
      location: typeof body.location === 'string' ? body.location.trim().slice(0, 120) : '',
      socialLinks: {
        github: sanitizeUrl(social.github),
        linkedin: sanitizeUrl(social.linkedin),
        x: sanitizeUrl(social.x),
        website: sanitizeUrl(social.website),
      },
      education,
      experience,
      certifications,
    });

    await repo.users.update(user.id, {
      fullName,
      avatarUrl: avatarUrl || user.avatarUrl,
    });

    // Translate the other languages in the background so no visitor waits.
    void warmTranslationsForUser(user.id).catch(() => undefined);

    res.json({ profile });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

