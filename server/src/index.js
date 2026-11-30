import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import authRoutes from './routes/auth.js';
import websiteRoutes from './routes/website.js';
import brochureAiRoutes from './routes/brochureAi.js';
import brochuresRoutes from './routes/brochures.js';
import proxyRoutes from './routes/proxy.js';
import pdfRoutes from './routes/pdf.js';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: true,
      credentials: true,
      exposedHeaders: ['X-Brochure-Page-Count'],
    })
  );
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'WebBrochure Studio API',
      aiConfigured: Boolean(env.GEMINI_API_KEY || env.OPENAI_API_KEY),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api', websiteRoutes);
  app.use('/api/brochure', brochureAiRoutes);
  app.use('/api/brochure', pdfRoutes);
  app.use('/api/brochures', brochuresRoutes);
  app.use('/api', proxyRoutes);

  // Serve built client in production if present
  const clientDist = path.join(env.PROJECT_ROOT, 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: err.message || 'Internal server error' });
  });

  return app;
}

const __filename = fileURLToPath(import.meta.url);
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`WebBrochure Studio Server running at http://localhost:${env.PORT}`);
  });
}
