import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Saat development, request /api diteruskan ke server PHP lokal
// (php -S localhost:8000 api/dev-server.php dari folder root proyek).
// `npm run dev:demo` = pratinjau tampilan tanpa PHP/MySQL (data contoh).
// `npm run build:demo` membuat satu file HTML pratinjau (data contoh, tanpa server) di dist-demo/.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'demo' ? [viteSingleFile()] : [])],
  base: mode === 'demo' ? './' : '/',
  build: mode === 'demo' ? { outDir: 'dist-demo' } : {},
  define: mode === 'demo' ? { 'import.meta.env.VITE_DEMO': JSON.stringify('true') } : {},
  server: {
    proxy: {
      '/api': 'http://localhost:8000',
      '/uploads': 'http://localhost:8000',
    },
  },
}))
