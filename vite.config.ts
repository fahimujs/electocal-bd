import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {SEO_PAGES} from './src/data/seoContent';
import {
  generateSitemapXml,
  getPrerenderablePageIds,
  renderPrerenderedHtmlPage,
} from './src/utils/seoPrerender';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  const rawBase = process.env.VITE_BASE_PATH || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

  return {
    base,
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
          'og-image.jpg',
        ],
        manifest: {
          id: base,
          name: 'ElectroCalc BD',
          short_name: 'ElectroCalc',
          description:
            'BNBC 2020 electrical engineering calculators for load, cable, breaker, substation, PFI, motor, generator, solar, earthing, IPS backup, house wiring BOQ, and electricity bill.',
          theme_color: '#0B1F3A',
          background_color: '#0B1F3A',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: base,
          scope: base,
          categories: ['utilities', 'productivity', 'education'],
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          globIgnores: ['**/vendor-pdf*.js', '**/vendor-xlsx*.js', '**/vendor-firebase*.js'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          navigateFallback: `${base}index.html`,
          navigateFallbackDenylist: [/^\/api\//, /\/sitemap\.xml$/, /\/robots\.txt$/],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 12,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {statuses: [0, 200]},
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Build-time static SEO prerendering: creates real HTML landing pages for
      // every calculator slug (dist/<slug>/index.html) + dist/index.html + dist/sitemap.xml
      {
        name: 'prerender-seo-pages',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const rootIndexPath = path.join(distDir, 'index.html');
          if (!fs.existsSync(rootIndexPath)) {
            return;
          }

          const baseHtml = fs.readFileSync(rootIndexPath, 'utf-8');
          const gscVerification = process.env.VITE_GSC_VERIFICATION || '';
          const gaMeasurementId = process.env.VITE_GA_MEASUREMENT_ID || '';

          for (const pageId of getPrerenderablePageIds()) {
            const pageMeta = SEO_PAGES[pageId];
            if (!pageMeta) continue;
            const renderedHtml = renderPrerenderedHtmlPage(baseHtml, pageId, {
              gscVerification,
              gaMeasurementId,
            });
            if (pageMeta.path === '/') {
              fs.writeFileSync(rootIndexPath, renderedHtml, 'utf-8');
            } else {
              const slugDir = path.join(distDir, pageMeta.path.replace(/^\/+/, ''));
              fs.mkdirSync(slugDir, {recursive: true});
              fs.writeFileSync(path.join(slugDir, 'index.html'), renderedHtml, 'utf-8');
            }
          }

          fs.writeFileSync(path.join(distDir, 'sitemap.xml'), generateSitemapXml(), 'utf-8');
        },
      },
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
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('firebase')) return 'vendor-firebase';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('react-dom') || id.includes('/react/')) return 'vendor-react';
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

