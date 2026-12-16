import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  // Publicada en https://bola8solutiones.github.io/Reparto/ (GitHub Pages).
  // En desarrollo sigue en http://localhost:5173/
  base: command === 'build' ? '/Reparto/' : '/',
}))
