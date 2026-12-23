import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { keyProblem } from './src/lib/key.ts'

export default defineConfig(({ mode }) => {
  // Uma variável da hospedagem preenchida errado (ex.: texto de exemplo) não pode vencer o endereço de .env.production.
  const url = process.env.VITE_SUPABASE_URL
  if (url !== undefined && !/^(https:\/\/[a-z0-9]+\.supabase\.co|http:\/\/127\.0\.0\.1)([:/]|$)/.test(url.trim())) delete process.env.VITE_SUPABASE_URL
  // Impede que uma chave administrativa seja publicada no frontend.
  const problem = keyProblem(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_KEY ?? '')
  if (problem) throw new Error(problem)
  return {
    plugins: [
      react(), tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        manifest: {
          id: '/', name: 'NOVA', short_name: 'NOVA', description: 'Controle financeiro pessoal', lang: 'pt-BR', dir: 'ltr',
          start_url: '/', scope: '/', display: 'standalone', background_color: '#fbfbf9', theme_color: '#fbfbf9', categories: ['finance'],
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
          shortcuts: [{ name: 'Falar com a NOVA', url: '/assistente' }, { name: 'Transações', url: '/transacoes' }],
        },
        // Só arquivos do app entram no cache; respostas do banco nunca passam por ele.
        workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], navigateFallback: '/index.html', cleanupOutdatedCaches: true },
      }),
    ],
    build: { target: 'es2022', chunkSizeWarningLimit: 700 },
    test: { include: ['tests/**/*.test.ts'] },
  }
})
