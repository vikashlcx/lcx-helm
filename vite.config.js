import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

// a fresh number on every build so browsers pick up the new app files
process.env.VITE_BUILD ||= Date.now().toString(36);
// stamp each build with its release and commit, shown in the app and checked after deploys
process.env.VITE_APP_VERSION ||= JSON.parse(readFileSync(new URL('./package.json', import.meta.url))).version;
process.env.VITE_COMMIT ||= (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || 'local').slice(0, 7);

export default defineConfig({
  build: { target: 'es2022', sourcemap: false },
});
