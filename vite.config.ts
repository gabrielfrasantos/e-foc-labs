import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      input: {
        home: resolve(import.meta.dirname, 'index.html'),
        transforms: resolve(import.meta.dirname, 'labs/transforms/index.html'),
        alignment: resolve(import.meta.dirname, 'labs/alignment/index.html'),
        currentStep: resolve(import.meta.dirname, 'labs/current-step/index.html'),
        delay: resolve(import.meta.dirname, 'labs/delay/index.html'),
        ripple: resolve(import.meta.dirname, 'labs/ripple/index.html'),
        trueTorque: resolve(import.meta.dirname, 'labs/true-torque/index.html'),
        saturation: resolve(import.meta.dirname, 'labs/saturation/index.html'),
        identification: resolve(import.meta.dirname, 'labs/identification/index.html'),
        board: resolve(import.meta.dirname, 'labs/board/index.html'),
        position: resolve(import.meta.dirname, 'labs/position/index.html'),
        modes: resolve(import.meta.dirname, 'labs/modes/index.html'),
        loadStep: resolve(import.meta.dirname, 'labs/load-step/index.html'),
      },
    },
  },
});
