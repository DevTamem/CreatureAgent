import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: [
      'three',
      '@react-three/fiber',
      '@react-three/drei',
      '@react-three/rapier',
      '@dimforge/rapier3d-compat'
    ]
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true
      },
      '/socket.io': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
        ws: true
      }
    }
  },
  build: {
    outDir: 'build',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        // Split heavy 3D dependencies into separately cached vendor chunks.
        manualChunks(id: string): string | undefined {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@dimforge') || id.includes('@react-three/rapier')) return 'vendor-rapier';
          if (id.includes('/three/') || id.includes('@react-three') || id.includes('three-stdlib')) {
            return 'vendor-three';
          }
          if (id.includes('@xterm')) return 'vendor-xterm';
          return undefined;
        }
      }
    }
  }
});
