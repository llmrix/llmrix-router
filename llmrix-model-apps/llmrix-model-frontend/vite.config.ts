import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@llmrix/shared': path.resolve(__dirname, 'src/shared') },
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (['react', 'react-dom', 'zustand', 'react-helmet-async'].some(p => id.includes(`/node_modules/${p}/`))) return 'vendor-core'
            if (['motion', 'lucide-react'].some(p => id.includes(`/node_modules/${p}/`))) return 'vendor-ui'
          }
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5182,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8080', changeOrigin: true },
      '/v1': { target: 'http://127.0.0.1:8080', changeOrigin: true },
    },
  },
})
