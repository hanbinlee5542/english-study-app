import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import {packInlineText} from './scripts/inline-text.ts'
export default defineConfig({
  base: './',
  plugins: [react(),packInlineText()],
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
            {name:'reading-guides',test:/[\\/]content[\\/](?:reading-cues|in-context)\.txt/},
            {name:'reviews-intro',test:/[\\/]content[\\/]validation[\\/][01]-/},
            {name:'reviews-a2',test:/[\\/]content[\\/]validation[\\/]2-/},
            {name:'reviews-b1',test:/[\\/]content[\\/]validation[\\/]3-/},
            {name:'reviews-upper',test:/[\\/]content[\\/]validation[\\/][456]-/},
          ],
        },
      },
    },
  },
  server: { port: 5173, strictPort:true },
  preview: { port: 4173, strictPort:true }
})
