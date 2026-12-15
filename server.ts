import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { connectDatabase } from './server/db/database.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { profileRouter } from './server/routes/profileRoutes.ts';
import { skillsRouter } from './server/routes/skillsRoutes.ts';
import { projectsRouter } from './server/routes/projectsRoutes.ts';
import { portfolioRouter } from './server/routes/portfolioRoutes.ts';
import { savedPortfolioRouter } from './server/routes/savedPortfolioRoutes.ts';
import { githubRouter } from './server/routes/githubRoutes.ts';
import { aiRouter } from './server/routes/aiRoutes.ts';

export async function createApp() {
  await connectDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));
  app.use(cookieParser());

  // Healthcheck for Docker & monitoring
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'PortfolioGenie' });
  });

  // Serve validated user-uploaded profile images and certificates safely
  const uploadsDir = path.resolve('.data', 'uploads');
  app.get('/uploads/:filename', (req, res) => {
    const filename = req.params['filename'] ?? '';
    if (!/^[a-f0-9]{24}\.(png|jpg|jpeg|webp|pdf)$/.test(filename)) {
      res.status(404).end();
      return;
    }
    const resolved = path.resolve(uploadsDir, filename);
    if (!resolved.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    if (filename.endsWith('.pdf')) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    }
    res.sendFile(resolved);
  });

  // API & OAuth callback routes
  app.use(authRouter);
  app.use(profileRouter);
  app.use(skillsRouter);
  app.use(projectsRouter);
  app.use(portfolioRouter);
  app.use(savedPortfolioRouter);
  app.use(githubRouter);
  app.use(aiRouter);

  return app;
}

async function startServer() {
  const app = await createApp();

  const port = Number(process.env['PORT'] || 3000);
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    // Vite fingerprints every asset name, so they can be cached hard.
    app.use(express.static(distPath, { maxAge: '1y', immutable: true, index: false }));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`PortfolioGenie server running on http://0.0.0.0:${port}`);
  });
}

// A serverless platform (Vercel) imports createApp and serves it as a function;
// only a real Node process listens on a port.
if (!process.env['VERCEL']) {
  startServer().catch((err) => {
    console.error('Fatal server startup error:', err);
    process.exit(1);
  });
}
