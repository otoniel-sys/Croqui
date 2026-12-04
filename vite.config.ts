import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Mantém visíveis no terminal os erros do Rust.
  clearScreen: false,
  server: {
    // O Tauri espera exatamente esta porta (ver src-tauri/tauri.conf.json).
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  test: { include: ['src/**/*.test.ts'] },
});
