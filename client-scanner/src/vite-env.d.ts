/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL của backend, ví dụ http://localhost:5000 (không có dấu / cuối) */
  readonly VITE_API_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
