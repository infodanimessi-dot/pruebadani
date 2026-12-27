import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // En desarrollo, las llamadas a /api van al backend: mismo origen, sin CORS.
  server: { proxy: { '/api': 'http://localhost:3000' } },
  build: { assetsInlineLimit: 0 },
});
