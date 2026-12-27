import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(() => {
  const singleFile = process.env.SINGLEFILE === '1';
  return {
    base: './',
    plugins: singleFile ? [viteSingleFile()] : [],
    build: {
      outDir: singleFile ? 'dist-single' : 'dist',
      assetsInlineLimit: singleFile ? 100000000 : 4096,
      target: 'es2020',
      sourcemap: false,
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
    },
  };
});
