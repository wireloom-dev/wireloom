import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative, because the runner serves both applications from one origin.
  base: './',
  plugins: [react()],
  build: { outDir: '../../../dist/reference/react-flow', emptyOutDir: true },
});
