import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Builds ONE file, web/mascot.js, that the page loads with a normal <script> tag.
export default defineConfig({
  plugins: [react()],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: '../web',
    emptyOutDir: false,
    lib: { entry: 'src/main.jsx', name: 'EazeeMascotLib', formats: ['iife'], fileName: () => 'mascot.js' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
