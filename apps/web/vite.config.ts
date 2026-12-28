import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // Same origin as in production, so the session cookie works alike.
    proxy: { '/api': { target: process.env.API_URL ?? 'http://127.0.0.1:3101', xfwd: true } },
  },
  build: { target: 'es2023', chunkSizeWarningLimit: 900 },
});
