import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import process from 'node:process'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const backendTarget = env.MOKAPRO_BACKEND_URL || 'http://127.0.0.1:8000'
  const rawBase = (env.VITE_BASE_PATH || '/').trim()
  const basePath = rawBase === '' ? '/' : (rawBase.endsWith('/') ? rawBase : `${rawBase}/`)

  const proxyConfig = {
    '/api': {
      target: backendTarget,
      changeOrigin: true,
    },
    '/sanctum': {
      target: backendTarget,
      changeOrigin: true,
    },
    '/storage': {
      target: backendTarget,
      changeOrigin: true,
    },
  }

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg'],
        manifest: {
          name: 'MokaPro POS & Roastery OS',
          short_name: 'MokaPro',
          description: 'Sistem Kasir, KDS & Inventaris Kedai Kopi',
          theme_color: '#140f0c',
          background_color: '#140f0c',
          display: 'standalone',
          orientation: 'any',
          start_url: basePath,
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
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          navigateFallbackDenylist: [/^\/api/, /^\/sanctum/, /^\/storage/],
        },
      }),
    ],
    base: basePath,
    server: {
      proxy: proxyConfig,
    },
    preview: {
      proxy: proxyConfig,
    },
  }
})