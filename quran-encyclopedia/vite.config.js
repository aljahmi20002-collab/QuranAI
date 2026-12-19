import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// وضع الإنتاج: يُبنى إلى client/dist ويقدّمه خادم Express مباشرة
// وضع التطوير: خادم مستقل مع وكيل (proxy) إلى واجهة API
export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200,
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    hmr: { clientPort: 443 },
    proxy: {
      '/api': 'http://127.0.0.1:3001',
      '/img': 'http://127.0.0.1:3001',
    },
  },
});
