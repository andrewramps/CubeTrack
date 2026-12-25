
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths work both on localhost and under /CubeTrack/ on GitHub Pages.
  base: './',

  // Prevent Vite from pre-bundling cubing.js.
  optimizeDeps: {
    exclude: ['cubing']
  }
});
