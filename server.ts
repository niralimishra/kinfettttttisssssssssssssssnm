import express from 'express';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './src/server/app.ts';
import { startScheduler, stopScheduler } from './src/server/scheduler.ts';

// Local development / self-hosted runner. On Vercel the app is served by api/index.ts instead.
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`NavPal server listening on http://0.0.0.0:${port}`);
    // Start persistent pg-boss scheduler in background when PostgreSQL is configured
    startScheduler().then((status) => {
      if (!status.enabled) {
        console.log(`[NavPal scheduler] Inactive: ${status.reason}`);
      }
    });
  });

  const shutdown = async (signal: string) => {
    console.log(`[NavPal server] Received ${signal}, shutting down gracefully...`);
    await stopScheduler();
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
