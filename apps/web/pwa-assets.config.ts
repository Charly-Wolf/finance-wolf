import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// The icons with rounded corners; `pwa-assets-full.config.ts` makes the ones the phone cuts.
export default defineConfig({
  preset: { ...minimal2023Preset, maskable: { sizes: [] }, apple: { sizes: [] } },
  images: ['public/icon.svg'],
})
