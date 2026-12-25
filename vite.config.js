
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',

  optimizeDeps: {
    exclude: ['cubing']
  },

  worker: {
    format: 'es'
  },

  build: {
    target: 'esnext'
  }
});
