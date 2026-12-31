import { readFileSync } from 'node:fs'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { withHeadersRevision } from './precacheHeaders.ts'

const headers = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8')

export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.ico',
        'icon.svg',
        'apple-touch-icon-180x180.png',
        'logos/*.{png,svg}',
      ],
      manifest: {
        name: 'Finance Wolf',
        short_name: 'Finance Wolf',
        lang: 'es',
        display: 'standalone',
        start_url: '/',
        theme_color: '#1f2937',
        background_color: '#4f46e5',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//, /^\/cdn-cgi\//],
        manifestTransforms: [
          (entries) => ({ manifest: withHeadersRevision(entries, headers), warnings: [] }),
        ],
      },
    }),
  ],
  server: {
    // The API reads the host name for the local user picker, so the proxy must not rewrite it.
    proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false } },
  },
  test: { environment: 'happy-dom' },
})
