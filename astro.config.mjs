import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

// DECK=samples builds the test deck into its own folder. The published deck is always src/data.
const samples = process.env.DECK === 'samples';
const here = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  site: 'https://wia.prashansa.com.np',
  output: 'static',
  trailingSlash: 'always',
  outDir: samples ? './dist-samples' : './dist',
  build: { format: 'directory', inlineStylesheets: 'never' },
  devToolbar: { enabled: false },
  vite: {
    resolve: { alias: { '@deck': here(samples ? './tests/fixtures/deck' : './src/data') } },
    build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 800 },
  },
});
