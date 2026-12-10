import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

// The app's service worker (/sw.js) gets a new version on every build, so installed phones see "Nova versão".
function serviceWorker() {
  return {
    name: 'aef-service-worker',
    apply: 'build',
    generateBundle() {
      const modelo = readFileSync(fileURLToPath(new URL('./src/pwa/sw.template.js', import.meta.url)), 'utf8')
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: modelo.replace('__VERSAO__', new Date().toISOString()) })
    },
  }
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
