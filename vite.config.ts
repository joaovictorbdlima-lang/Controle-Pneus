import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const demoPublicada = process.env.VITE_ROTAS === 'memoria'
// A página de demonstração publicada não aceita a extensão .data nem o atributo crossorigin.
const semCrossorigin: Plugin = {
  name: 'sem-crossorigin',
  transformIndexHtml: { order: 'post', handler: (html) => html.replaceAll(' crossorigin', '') },
}

export default defineConfig({
  base: './', // funciona em qualquer hospedagem, inclusive em subpasta
  plugins: [react(), demoPublicada && semCrossorigin],
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: demoPublicada ? {
      output: { assetFileNames: (a) => (a.names[0]?.endsWith('.data') ? 'assets/[name]-dados-[hash].wasm' : 'assets/[name]-[hash][extname]') },
    } : {},
  },
})
