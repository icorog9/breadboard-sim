import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Breadboard Lab — Modern Analog Circuit Simulator',
        short_name: 'Breadboard Lab',
        description:
          'Cross-platform analog breadboard & SPICE circuit simulator with Dual PSU, Multi-DMM, Function Generator, and 2-Channel Oscilloscope.',
        theme_color: '#FFFFFF',
        background_color: '#FFFFFF',
        display: 'standalone',
        orientation: 'any',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        // Precache local ngspice-45.2 WASM worker bundle (~20MB) for 100% offline PWA execution
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,wasm,woff2}'],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    exclude: ['eecircuit-engine'],
  },
  build: {
    // eecircuit-engine bundles ngspice-45.2 WASM inline (~20MB) in the isolated worker chunk for 100% offline use
    chunkSizeWarningLimit: 25000,
  },
  server: {
    port: 5173,
    strictPort: true,
    host: true,
  },
});
