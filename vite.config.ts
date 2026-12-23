import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest';

export default defineConfig({
  plugins: [
    react(),
    crx({ manifest }),
  ],
  build: {
    // Small files would be inlined as data: URLs, which the extension's CSP blocks for fonts
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        homeros: 'index.html',
      },
    },
  },
});
