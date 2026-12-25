import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build:preview` makes one self-contained HTML file for sharing a demo.
export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'preview' && viteSingleFile()],
}))
