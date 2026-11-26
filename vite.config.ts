import { defineConfig, loadEnv } from 'vite';
import type { Plugin } from 'vite';
import type { AtlasDataProvider } from './packages/atlas3d/src/contract.ts';
import { atlasMiddleware, loadLocalProjection } from './preview/local-server.ts';

function atlasPreview(env: Record<string, string>): Plugin {
  function middleware() {
    let provider: AtlasDataProvider | undefined;
    if (env.MINERALIA_CATALOG_PATH) {
      try {
        provider = loadLocalProjection(env.MINERALIA_CATALOG_PATH, env.MINERALIA_SITE_URL);
      } catch {
        console.warn('Mineralia Atlas: configured catalogue projection could not be opened or did not match schema v1.');
      }
    }
    return atlasMiddleware(provider);
  }
  return {
    name: 'mineralia-local-preview',
    configureServer(server) { server.middlewares.use(middleware()); },
    configurePreviewServer(server) { server.middlewares.use(middleware()); },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [atlasPreview(loadEnv(mode, process.cwd(), 'MINERALIA_'))],
  publicDir: false,
  server: {
    host: '127.0.0.1',
    port: 4178,
    strictPort: true,
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.cache/**', '**/.codex-remote-attachments/**', '**/catalog.v1.json'],
    },
  },
  preview: { host: '127.0.0.1', port: 4178, strictPort: true },
}));
