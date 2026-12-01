import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      watch: { usePolling: env.VITE_USE_POLLING === 'true' },
      // Local dev: /api/* -> FastAPI on :8000 (same path the nginx container uses)
      proxy: {
        '/api': {
          target: env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
          rewrite: (p) => p.replace(/^\/api/, ''),
        },
      },
    },
  }
})
