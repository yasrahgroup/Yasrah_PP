import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'
import { mockApiPlugin } from './vite.mock-api'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendProxyUrl = process.env.BACKEND_PROXY_URL

export default defineConfig({
  plugins: [react(), ...(backendProxyUrl ? [] : [mockApiPlugin()])],
  resolve: {
    alias: [
      { find: '@', replacement: path.resolve(__dirname, 'src').replace(/\\/g, '/') },
      { find: '@yasrah/validation', replacement: path.resolve(__dirname, '../../packages/validation/src/index.ts').replace(/\\/g, '/') },
    ],
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    ...(backendProxyUrl
      ? {
          proxy: {
            '/api': {
              target: backendProxyUrl,
              changeOrigin: true,
            },
          },
        }
      : {}),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-three': ['three', '@react-three/fiber', '@react-three/drei'],
          'vendor-charts': ['recharts'],
          'vendor-query': ['@tanstack/react-query', 'axios'],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.{test,spec}.{ts,tsx}',
        'src/test/**',
        'src/main.tsx',
        'src/vite-env.d.ts',
        'src/**/*.d.ts',
      ],
      thresholds: {
        statements: 60,
        branches: 50,
        functions: 50,
        lines: 60,
      },
    },
  },
})