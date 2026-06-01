import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    // opencascade.js glue code 很大，调高阈值
    chunkSizeWarningLimit: 50000,
  },
  server: {
    port: 5173,
    host: '0.0.0.0',
  },
  // 关键：告诉 Vite 如何处理 opencascade.js 的 .wasm.wasm 文件
  // 默认 Vite 会尝试把 .wasm 当成新 WebAssembly API 处理，但 ocjs 用的是老式 emscripten 加载
  assetsInclude: ['**/*.wasm.wasm'],
});
