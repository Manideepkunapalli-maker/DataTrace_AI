import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { AgentOrchestrator } from './server/agent/orchestrator';
import { createApiRouter } from './server/api/router';
import { DependencyGraph } from './server/graph/dependencyGraph';
import { createMemoryProvider } from './server/memory/hindsightMemory';

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const graph = new DependencyGraph();
  const { provider: memory, localMirror, configuredBackend } = createMemoryProvider();
  await memory.init();

  const orchestrator = new AgentOrchestrator(graph, memory, localMirror);

  app.use(
    '/api',
    createApiRouter({
      graph,
      memory,
      localMirror,
      orchestrator,
      configuredBackend,
    })
  );

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'));

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`DataTrace AI server listening on http://0.0.0.0:${port} (memory=${configuredBackend})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start DataTrace AI server:', err);
  process.exit(1);
});
