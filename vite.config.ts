import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  test: { dir: 'src' },
  base: './',
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  plugins: [react()],
})
