import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import {devMedia} from './scripts/dev-media.ts'
import {packInlineText} from './scripts/inline-text.ts'
export default defineConfig({
  base: './',
  plugins: [react(),packInlineText(),devMedia()],
  build: {
    target: 'es2022',
    // Keep the curated topic list cacheable across changes to the application.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {name:'study-topics',test:/[\\/]content[\\/]topicRows\.ts$/},
            {name:'word-forms',test:/[\\/]content[\\/]forms\.txt/},
            {name:'react',test:/[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/},
            {name:'reading-guides',test:/[\\/]content[\\/](?:reading-cues|in-context|phrase-notes)\.txt/},
            {name:'reviews-intro',test:/[\\/]content[\\/]validation[\\/][01]-/},
            {name:'reviews-a2',test:/[\\/]content[\\/]validation[\\/]2-/},
            {name:'reviews-b1',test:/[\\/]content[\\/]validation[\\/]3-/},
            {name:'reviews-upper',test:/[\\/]content[\\/]validation[\\/][456]-/},
          ],
        },
      },
    },
  },
  // Receipts, local test data, model files and cached audio never belong
  // in the module graph or the dev server's static directory.
  optimizeDeps: { entries: ['index.html'] },
  server: {
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/.local/**', '**/.wrangler/**', '**/.pnpm-store/**'] },
    fs: {
      // Vite replaces the default deny list if a custom list is supplied.
      deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml',
        '**/.git/**', '**/.local/**', '**/.wrangler/**', '**/.pnpm-store/**'],
    },
  },
  preview: { port: 4173, strictPort:true }
})
