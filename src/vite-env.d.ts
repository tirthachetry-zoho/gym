/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the Amplify Gen 3 backend, inlined at build time. */
  readonly AMPLIFY_BACKEND_URL: string
  /** Publishable (anon) key, inlined at build time. Safe in browser code. */
  readonly AMPLIFY_BACKEND_PUBLISHABLE_KEY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
