export default async function handler(req, res) {
  try {
    const mod = await import('../dist/src/vercel.js');
    return await mod.default(req, res);
  } catch (err) {
    console.error('[safarsathi:vercel] Entrypoint load error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          ok: false,
          error: 'Backend runtime bundle failed to load.',
          message: err instanceof Error ? err.message : String(err),
        })
      );
    }
  }
}
