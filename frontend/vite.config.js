import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    // Keeps API requests working in GitHub Codespaces, where the browser's
    // localhost is not the same as the Codespace's localhost.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
})

