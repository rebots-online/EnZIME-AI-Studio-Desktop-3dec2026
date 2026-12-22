import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

/**
 * App configuration (identity, links, switches) is read from the repository's
 * `.env` files the same way as every other build step: process environment,
 * then `.env`, then the edition file `.env.<APP_EDITION>`, then the committed
 * defaults in `.env.example`. The defaults are
 * placed into process.env before Vite loads its env, so `import.meta.env.VITE_*`
 * and `%VITE_*%` in index.html see them. No generate step.
 */
function readEnvFile(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!fs.existsSync(file)) return out;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const key = line.slice(0, line.indexOf('=')).trim();
    let value = line.slice(line.indexOf('=') + 1).trim();
    if (value.length >= 2 && value[0] === value[value.length - 1] && (value[0] === '"' || value[0] === "'")) {
      value = value.slice(1, -1);
    }
    if (value !== '') out[key] = value;
  }
  return out;
}
const defaults = readEnvFile(path.resolve(__dirname, '.env.example'));
const local = readEnvFile(path.resolve(__dirname, '.env'));
const edition = process.env.APP_EDITION || local.APP_EDITION || defaults.APP_EDITION || '';
const editionFile = path.resolve(__dirname, `.env.${edition}`);
if (edition && (!/^[a-z0-9-]+$/.test(edition) || !fs.existsSync(editionFile))) {
  throw new Error(`APP_EDITION=${edition}: there is no .env.${edition}`);
}
const appEnv = {...defaults, ...(edition ? readEnvFile(editionFile) : {}), ...local};
for (const [key, value] of Object.entries(appEnv)) {
  if (!process.env[key]) process.env[key] = value;
}
const env = (key: string) => process.env[key] ?? '';

export default defineConfig(() => {
  return {
    // Non-secret shell keys the interface uses: the shared storage folder, where model files come from, store offerings.
    define: {
      ...Object.fromEntries(
        ['APP_MODEL_BASE_URL', 'REVENUECAT_OFFERING_CREDITS', 'REVENUECAT_OFFERING_LOCAL_AI'].map((key) => [
          `import.meta.env.${key}`,
          JSON.stringify(env(key)),
        ])
      ),
      'import.meta.env.APP_STORAGE_NAMESPACE': JSON.stringify(env('APP_STORAGE_NAMESPACE')),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: env('VITE_APP_NAME'),
          short_name: env('VITE_APP_SHORT_NAME'),
          description: env('VITE_APP_DESCRIPTION'),
          theme_color: process.env.VITE_APP_THEME_COLOR,
          background_color: process.env.VITE_APP_THEME_COLOR,
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallbackDenylist: [/^\/api\//],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist-web');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    worker: {
      format: 'es' as const,
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    // dist/ at the repo root holds release artifacts (build_all.sh); the web build goes beside it.
    build: {outDir: 'dist-web'},
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
