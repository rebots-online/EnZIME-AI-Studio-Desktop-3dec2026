/**
 * The app's identity and links, from the repository's `.env` files (see
 * `.env.example`). Every name, link and legal line the interface shows comes
 * from here, so a rebrand changes `.env` and nothing in code. An empty link is
 * `null`, and the interface leaves out whatever would use it.
 */
const read = (value: string | undefined): string => (value ?? '').trim();
const link = (value: string | undefined): string | null => read(value) || null;

export const APP = {
  name: read(import.meta.env.VITE_APP_NAME),
  shortName: read(import.meta.env.VITE_APP_SHORT_NAME) || read(import.meta.env.VITE_APP_NAME),
  description: read(import.meta.env.VITE_APP_DESCRIPTION),
  namespace: read(import.meta.env.VITE_APP_NAMESPACE),
  copyright: read(import.meta.env.VITE_APP_COPYRIGHT),
  publisher: read(import.meta.env.VITE_APP_PUBLISHER),
  url: link(import.meta.env.VITE_APP_URL),
  /** Our own service, for installed apps. The web build uses its own origin when this is empty. */
  apiUrl: link(import.meta.env.VITE_APP_API_URL),
  supportUrl: link(import.meta.env.VITE_APP_SUPPORT_URL),
  supportEmail: link(import.meta.env.VITE_APP_SUPPORT_EMAIL),
  privacyUrl: link(import.meta.env.VITE_APP_PRIVACY_URL),
  termsUrl: link(import.meta.env.VITE_APP_TERMS_URL),
  /** RevenueCat purchase pages for the assistant, used where no store on the device sells it. */
  creditsLink: link(import.meta.env.VITE_REVENUECAT_CREDITS_LINK),
  localAiLink: link(import.meta.env.VITE_REVENUECAT_LOCAL_AI_LINK),
  /** The shared storage folder our apps use on the device (APP_STORAGE_NAMESPACE). */
  storageFolder: read(import.meta.env.APP_STORAGE_NAMESPACE),
} as const;
