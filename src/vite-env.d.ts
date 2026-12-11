/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />
interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID?: string
  readonly VITE_GOOGLE_API_KEY?: string
  readonly VITE_GOOGLE_APP_ID?: string
}
interface ImportMetaEnv {
  readonly VITE_PUSH_URL?: string
  readonly VITE_VAPID_PUBLIC_KEY?: string
}
