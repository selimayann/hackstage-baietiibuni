import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// /api merge prin proxy la FastAPI (backend/, port 8000)
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // /rest e ruta pe care o apelează poarta (ESP32); vezi hardware/README.md
    proxy: { '/api': 'http://localhost:8000', '/rest': 'http://localhost:8000' },
  },
})
