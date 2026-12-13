import { defineConfig } from 'vitest/config'
import { loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'
import { mockApiPlugin } from './vite.mock-api'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function parseValidHttpUrl(raw?: string): string | undefined {
  if (!raw || !raw.trim()) return undefined
  const trimmed = raw.trim()
  if (!/^https?:\/\//i.test(trimmed)) return undefined
  try {
    const parsed = new URL(trimmed)
    return parsed.origin + parsed.pathname.replace(/\/+$/, '')
  } catch {
    return undefined
  }
}

async function isBackendReachable(baseUrl: string): Promise<boolean> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 350)
  try {
    const res = await fetch(`${baseUrl}/api/v1/health`, { signal: controller.signal })
    return res.ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

export default defineConfig(({ command, mode }) => {
  const loadedEnv = loadEnv(mode, __dirname, '')
  const backendProxyUrl = parseValidHttpUrl(process.env.BACKEND_PROXY_URL || loadedEnv.BACKEND_PROXY_URL)
  const configuredApiUrl = parseValidHttpUrl(process.env.VITE_API_URL || loadedEnv.VITE_API_URL)

  const sameOriginFallbackPlugin: Plugin = {
    name: 'fallback-same-origin-api',
    async configResolved(resolvedConfig) {
      if (command !== 'serve' || backendProxyUrl || !configuredApiUrl || !resolvedConfig.env) {
        return
      }
      try {
        const { hostname } = new URL(configuredApiUrl)
        if (hostname === 'localhost' || hostname === '127.0.0.1') {
          const reachable = await isBackendReachable(configuredApiUrl)
          if (!reachable) {
            resolvedConfig.env.VITE_API_URL = ''
          }
        }
      } catch {
        resolvedConfig.env.VITE_API_URL = ''
      }
    },
  }

  return {
    plugins: [
      react(),
      ...(backendProxyUrl ? [] : [mockApiPlugin()]),
      sameOriginFallbackPlugin,
    ],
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
  }
})