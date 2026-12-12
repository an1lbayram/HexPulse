import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { env } from 'node:process';

// Production builds (Electron and the Vercel site) get a strict CSP. The dev
// server is left without one because Vite injects inline scripts and uses a
// WebSocket for hot reload.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function contentSecurityPolicy() {
  return {
    name: 'hexpulse-csp',
    apply: 'build',
    transformIndexHtml() {
      return [{
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
        injectTo: 'head-prepend',
      }];
    },
  };
}

export default defineConfig({
  plugins: [react(), contentSecurityPolicy()],
  define: {
    'import.meta.env.VERCEL': JSON.stringify(env.VERCEL === '1'),
  },
  base: './',
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
});
