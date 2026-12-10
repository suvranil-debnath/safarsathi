import type { IncomingMessage, ServerResponse } from 'node:http';
import type { FastifyInstance } from 'fastify';

import { envConfigError } from './lib/env.ts';
import { buildSafarSathiServer } from './server.ts';

type GlobalWithServerless = typeof globalThis & {
  __safarsathiAppPromise?: Promise<FastifyInstance>;
};

const g = globalThis as GlobalWithServerless;

async function getApp(): Promise<FastifyInstance> {
  if (!g.__safarsathiAppPromise) {
    g.__safarsathiAppPromise = (async () => {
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
  if (envConfigError) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        ok: false,
        error: 'Invalid or missing backend environment variables on Vercel.',
        details: envConfigError,
      })
    );
    return;
  }

  try {
    const app = await getApp();
    await new Promise<void>((resolve) => {
      const done = () => {
        res.off('finish', done);
        res.off('close', done);
        resolve();
      };
      res.once('finish', done);
      res.once('close', done);
      app.server.emit('request', req, res);
    });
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
