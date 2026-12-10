import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

const BACKEND = 'http://127.0.0.1:7700';

export default defineConfig({
  plugins: [react()],
  root: __dirname,
  base: './',
  resolve: {
    alias: {
      '@nexus/shared': path.resolve(__dirname, '../../shared/src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    strictPort: true,
    // Allow Tailscale hostnames (*.ts.net — private network only, not public internet)
    allowedHosts: 'all',
    proxy: {
      // HTTP API — mobile browser calls are proxied to the local Windows backend
      '/api': {
        target: BACKEND,
        changeOrigin: true,
      },
      // WebSocket — live events work in both Electron IPC mode and browser mode
      '/api/v1/events': {
        target: BACKEND.replace('http', 'ws'),
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
