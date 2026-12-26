import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Amplify Gen 3 injects AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY
// into deployments that have a backend. Both are safe in browser code (anon role,
// protected by row level security). Pass them through Vite's define so the
// browser bundle can read them. When they are empty (plain `npm run dev`), the
// app runs in demo mode only.
export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(process.env.AMPLIFY_BACKEND_URL ?? ''),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '',
    ),
  },
  build: {
    target: 'es2022',
  },
})
