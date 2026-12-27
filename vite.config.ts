/// <reference types="vitest/config" />
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const base = process.env.VITE_BASE ?? './';

function discoverThemeStages(): Record<string, string> {
  const stages: Record<string, string> = {};
  const themesDir = path.resolve(process.cwd(), 'public/themes');
  if (!fs.existsSync(themesDir)) return stages;
  for (const entry of fs.readdirSync(themesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const sub = path.join(themesDir, entry.name);
    const stageFile = fs
      .readdirSync(sub)
      .find((f) => /^stage\.(jpeg|jpg|png|webp)$/i.test(f));
    if (stageFile) {
      stages[entry.name] = `themes/${entry.name}/${stageFile}`;
    }
  }
  return stages;
}

function discoverThemeFrames(): Record<string, string> {
  const frames: Record<string, string> = {};
  const themesDir = path.resolve(process.cwd(), 'public/themes');
  if (!fs.existsSync(themesDir)) return frames;
  for (const entry of fs.readdirSync(themesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const sub = path.join(themesDir, entry.name);
    const frameFile = fs
      .readdirSync(sub)
      .find((f) => /^frame\.(png|webp)$/i.test(f));
    if (frameFile) {
      frames[entry.name] = `themes/${entry.name}/${frameFile}`;
    }
  }
  return frames;
}

const themeStages = discoverThemeStages();
const themeFrames = discoverThemeFrames();

export default defineConfig({
  base,
  define: {
    __THEME_STAGES__: JSON.stringify(themeStages),
    __THEME_FRAMES__: JSON.stringify(themeFrames),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('node_modules/scheduler')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/zustand')) {
            return 'vendor-state';
          }
          return undefined;
        },
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['fonts/**/*', 'icons/currency/**/*', 'data/**/*', 'themes/**/*'],
      manifest: {
        name: 'PoE2 Craft Bench',
        short_name: 'PoE2 Bench',
        description: 'Interactive offline Path of Exile 2 crafting workbench for desktop.',
        theme_color: '#0c0b0a',
        background_color: '#0c0b0a',
        display: 'standalone',
        icons: [
          {
            src: 'icons/currency/CurrencyAddModToRare.png',
            sizes: '78x78',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: [
          '**/*.{js,css,html,ico,svg,woff2,json}',
          'icons/currency/*.png',
          'themes/**/stage.{jpeg,jpg,png,webp}',
        ],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [
          /\/icons\//,
          /\/data\//,
          /\/themes\//,
          /\/fonts\//,
        ],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              /\/themes\/[^/]+\/frame\.(png|webp)$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'poe2-theme-frames-v1',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 90,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) =>
              /\/icons\/(bases|omens|essences|quality|augments|leagues)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'poe2-assets-v3',
              expiration: {
                maxEntries: 1400,
                maxAgeSeconds: 60 * 60 * 24 * 90,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    globals: false,
  },
});
