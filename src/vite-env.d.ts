/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the backend API, without a trailing slash. Defaults to http://localhost:8000. */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
