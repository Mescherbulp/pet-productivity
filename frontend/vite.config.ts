import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate', // Автоматически обновлять клиент при выходе новой версии
      includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
      manifest: {
        name: 'Productivity App',
        short_name: 'Productivity',
        description: 'Умный комбайн для привычек, финансов и фокуса',
        theme_color: '#111827', // Тот самый bg-gray-900 (цвет шторки на Android)
        background_color: '#111827',
        display: 'standalone', // Скрывает UI браузера (адресную строку)
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable' // Важно для правильного скругления иконок на Android
          }
        ]
      }
    })
  ],
  server: {
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        secure: false,
        // Caddy в проде срезает /api; повторяем это поведение в dev,
        // чтобы пути совпадали с backend-роутами.
        rewrite: (path) => path.replace(/^\/api/, ''),
      }
    }
  }
})