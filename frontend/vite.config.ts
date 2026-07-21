import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    proxy: {
      '/api': {
        // Use IPv4 explicitly: on some Windows setups localhost resolves to
        // an unrelated IPv6 listener instead of this Express server.
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
});
