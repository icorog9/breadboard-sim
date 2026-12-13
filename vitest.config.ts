import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    server: {
      deps: {
        external: [/eecircuit-engine/],
      },
    },
  },
});
