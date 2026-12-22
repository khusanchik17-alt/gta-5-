import { defineConfig } from 'vite';

// Preview serverlari sandbox hostlari orqali ochiladi: 0.0.0.0 da tinglaymiz va
// e2b.app hostlariga ruxsat beramiz.
export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: ['.e2b.app'],
  },
});
