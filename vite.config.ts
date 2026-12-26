import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.svg', 'icons/icon-512.svg'],
      manifest: false, // we ship our own public/manifest.webmanifest
      // Phase 3 (feature_9_notification_system) needs a real `push` /
      // `notificationclick` handler in the service worker, which the default
      // `generateSW` strategy has no hook for. `injectManifest` precompiles
      // our own src/sw.ts (precaching + push handling) instead of a
      // generated one — see src/sw.ts and src/lib/pushPayload.ts.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
      },
    }),
  ],
  server: {
    port: 5173,
  },
  build: {
    sourcemap: true,
    chunkSizeWarningLimit: 600,
  },
});
