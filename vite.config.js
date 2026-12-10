import { defineConfig } from 'vite';

// a fresh number on every build so browsers pick up the new app files
process.env.VITE_BUILD ||= Date.now().toString(36);

export default defineConfig({
  build: { target: 'es2022', sourcemap: false },
});
