import { defineConfig } from 'vite';

// Use the repository subpath only in GitHub Actions; local development stays at /.
const isGitHubPages = process.env.GITHUB_ACTIONS === 'true';

export default defineConfig({
  base: isGitHubPages ? '/CubeTrack/' : '/',
});
