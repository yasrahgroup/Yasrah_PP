import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@yasrah/api-client': path.resolve(__dirname, 'packages/api-client/src'),
      '@yasrah/design-system': path.resolve(__dirname, 'packages/design-system/src'),
      '@yasrah/ui': path.resolve(__dirname, 'apps/web/src/shared/components/ui'),
      '@yasrah/utils': path.resolve(__dirname, 'packages/utilities'),
      '@yasrah/validation': path.resolve(__dirname, 'packages/validation'),
      '@yasrah/configuration': path.resolve(__dirname, 'packages/configuration'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    coverage: {
      reporter: ['text', 'html'],
    },
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
    cache: ['vitest'],
  },
});