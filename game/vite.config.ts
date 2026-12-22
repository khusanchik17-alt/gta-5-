import { defineConfig } from 'vite';

// Preview serverlari sandbox hostlari orqali ochiladi: 0.0.0.0 da tinglaymiz va
// e2b.app hostlariga ruxsat beramiz.
export default defineConfig({
  // Nisbiy yo'llar: GitHub Pages da (/repo-nomi/) ham, lokal serverda ham ishlaydi
  base: './',
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: ['.e2b.app'],
  },
});
