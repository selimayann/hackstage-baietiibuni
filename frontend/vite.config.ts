import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

// Poza din bannerul de pe Acasă (LCP) e cerută abia după ce rulează JS-ul. O anunțăm din HTML, cu numele
// cu hash din build, ca descărcarea să înceapă odată cu pagina. Lățimile și `imagesizes` trebuie să rămână
// la fel ca `PHOTOS.crowdLights.srcSet` (components/discovery/photos.ts) și `sizes="100vw"` din Home.tsx,
// altfel browserul descarcă poza de două ori.
const HERO_WIDTHS: [string, number][] = [
  ['crowd-lights-sm.webp', 640],
  ['crowd-lights-800.webp', 800],
  ['crowd-lights-1280.webp', 1280],
  ['crowd-lights.webp', 1920],
]

function heroPreload(): Plugin {
  return {
    name: 'wavez-hero-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return []
        const assets = Object.values(ctx.bundle).filter((f) => f.type === 'asset')
        const parts: string[] = []
        for (const [name, width] of HERO_WIDTHS) {
          // nume în build: assets/crowd-lights-sm-<hash>.webp
          const pattern = new RegExp(`(^|/)${name.replace('.webp', '')}-[A-Za-z0-9_-]{8}\\.webp$`)
          const found = assets.find((f) => f.names?.includes(name) || pattern.test(f.fileName))
          if (!found) return [] // mai bine fără preload decât cu un link greșit
          parts.push(`/${found.fileName} ${width}w`)
        }
        return [
          {
            tag: 'link',
            attrs: { rel: 'preload', as: 'image', fetchpriority: 'high', imagesrcset: parts.join(', '), imagesizes: '100vw' },
            injectTo: 'head',
          },
        ]
      },
    },
  }
}

// /api merge prin proxy la FastAPI (backend/, port 8000)
export default defineConfig({
  plugins: [react(), tailwindcss(), heroPreload()],
  server: {
    // /rest e ruta pe care o apelează poarta (ESP32); vezi hardware/README.md
    proxy: { '/api': 'http://localhost:8000', '/rest': 'http://localhost:8000' },
  },
})
