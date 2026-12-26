import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// 静的Webアプリとしてどこにでも置けるよう相対パスでビルドする
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  // Blockly 本体だけで約1MBあるため警告のしきい値を上げる
  build: { chunkSizeWarningLimit: 1600 },
});
