import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { handleParse } from './server/parse.ts';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'ai-parse-endpoint',
        configureServer(server) {
          server.middlewares.use('/api/parse', (req, res) => {
            let body = '';
            req.on('data', (c) => { body += c; if (body.length > 4000) req.destroy(); });
            req.on('end', async () => {
              const out = await handleParse(req.method, body, env);
              res.writeHead(out.status, { 'content-type': 'application/json' });
              res.end(JSON.stringify(out.body));
            });
          });
        },
      },
    ],
    // "--mode e2e" swaps in a simulated wallet for automated UI tests only.
    resolve: mode === 'e2e'
      ? { alias: { '@stellar/freighter-api': fileURLToPath(new URL('./tests/freighter.mock.ts', import.meta.url)) } }
      : {},
    build: { outDir: mode === 'e2e' ? 'dist-e2e' : 'dist' },
  };
});
