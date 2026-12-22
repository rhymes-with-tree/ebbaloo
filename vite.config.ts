import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Served from https://rhymes-with-tree.github.io/ebbaloo/ (was /symptom-tracker/).
  // Relative paths, so the same build works at either address while the repo is renamed.
  base: './',
  plugins: [preact()],
})
