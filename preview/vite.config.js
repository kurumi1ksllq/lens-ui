import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import {resolve} from 'node:path';

export default defineConfig({
  root: resolve(import.meta.dirname, '.'),
  plugins: [react(), tailwind()],
  server: {host: '127.0.0.1', port: 5197, strictPort: true, open: false},
  resolve: {
    alias: {
      '@lens/core': resolve(import.meta.dirname, '../packages/core'),
      '@lens/react': resolve(import.meta.dirname, '../packages/react/src'),
      '@lens/css': resolve(import.meta.dirname, '../packages/css/src'),
    },
  },
  // core 是纯 ESM 且无依赖，不需要预构建
  optimizeDeps: {include: ['react', 'react-dom']},
});
