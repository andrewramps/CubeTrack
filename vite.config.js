import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // Use the repository subpath for production GitHub Pages,
  // but keep the normal root path for local development.
  base: command === 'build' ? '/CubeTrack/' : '/',
}));
