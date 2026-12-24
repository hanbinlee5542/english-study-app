import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    // Keep the curated topic list cacheable across changes to the application.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {name:'study-topics',test:/[\\/]content[\\/]topicRows\.ts$/},
            {name:'word-forms',test:/[\\/]content[\\/]forms\.txt/},
            {name:'grade-reviews',test:/[\\/]content[\\/]validation[\\/]/},
          ],
        },
      },
    },
  },
  server: { port: 5173, strictPort:true },
  preview: { port: 4173, strictPort:true }
})
