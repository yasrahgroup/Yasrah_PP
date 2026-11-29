import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      reporter: ['text', 'html', 'lcov'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/**/*.d.ts',
        'src/main.tsx',
        'src/vite-env.d.ts',
      ],
      thresholds: {
        statements: 60,
        branches: 50,
        functions: 50,
        lines: 60,
      },
    },
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@yasrah/api-client': path.resolve(__dirname, '../packages/api-client/src'),
      '@yasrah/design-system': path.resolve(__dirname, '../packages/design-system/src'),
      '@yasrah/ui': path.resolve(__dirname, 'src/shared/components/ui'),
      '@yasrah/utils': path.resolve(__dirname, '../packages/utilities'),
      '@yasrah/validation': path.resolve(__dirname, '../packages/validation'),
      '@yasrah/configuration': path.resolve(__dirname, '../packages/configuration'),
    },
  },
})