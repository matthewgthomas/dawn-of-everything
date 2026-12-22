import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { websiteDataset } from './scripts/website_dataset.mjs'

const source = fileURLToPath(new URL('./data/derived/dataset.json', import.meta.url))
const atlasModule = 'virtual:atlas-data'

export default defineConfig(({ mode }) => ({
  plugins: [react(), {
    name: 'atlas-data',
    resolveId(id) {
      if (id === atlasModule) return '\0' + id
    },
    load(id) {
      if (id !== '\0' + atlasModule) return
      this.addWatchFile(source)
      const data = websiteDataset(JSON.parse(readFileSync(source, 'utf8')))
      return `export default ${JSON.stringify(data)}`
    },
  }],
  server: {
    fs: {
      // Include Vite's defaults alongside the local research inputs and exports.
      deny: [
        '.env', '.env.*', '*.{crt,pem}', '**/.git/**',
        '**/book/**', '**/.tmp/**', '**/outputs/**',
        '**/data/derived/dataset.json', '**/data/derived/settlement_mentions.csv',
      ],
    },
  },
  base: mode === 'production' ? '/dawn-of-everything/' : '/',
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: true,
  },
}))
