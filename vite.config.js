import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { env } from 'node:process';

export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VERCEL': JSON.stringify(env.VERCEL === '1'),
  },
  base: './',
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
});
