import type { IncomingMessage, ServerResponse } from 'node:http';

import type { FastifyInstance } from 'fastify';

type GlobalWithServerless = typeof globalThis & {
  __safarsathiAppPromise?: Promise<FastifyInstance>;
};

const g = globalThis as GlobalWithServerless;

async function getApp(): Promise<FastifyInstance> {
  if (!g.__safarsathiAppPromise) {
    g.__safarsathiAppPromise = (async () => {
      const { buildSafarSathiServer } = await import('./server.js');
      const { app } = await buildSafarSathiServer();
      await app.ready();
      return app;
    })().catch((err) => {
      g.__safarsathiAppPromise = undefined;
      throw err;
    });
  }
  return g.__safarsathiAppPromise;
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    const app = await getApp();
    app.server.emit('request', req, res);
  } catch (err) {
    console.error('[safarsathi:vercel] Function invocation error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          ok: false,
          error: 'SafarSathi backend failed to initialize.',
          message: err instanceof Error ? err.message : 'Unknown initialization error',
        })
      );
    }
  }
}
