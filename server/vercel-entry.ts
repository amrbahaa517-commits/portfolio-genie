import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server.ts';

// The Express app is built once per warm function instance and reused, so the
// MongoDB connection is opened on the first request and kept for later ones.
let appPromise: Promise<any> | null = null;

function getApp(): Promise<any> {
  if (!appPromise) {
    appPromise = createApp().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await getApp();
  return (app as any)(req, res);
}
