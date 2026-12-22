import {
  EntitlementState,
  EnzimePreferences,
  StorageLocation,
} from '../types/enzime';

// The web build has one place to keep books: the app's own storage on this device. Shared
// folders and SD cards are offered by the native shell through StorageSpacePort (see
// src/platform/ports.ts); they are listed there with real capacities, never seeded here.
export const INITIAL_STORAGE_LOCATIONS: StorageLocation[] = [
  {
    id: 'loc-idb',
    name: 'This device',
    mountPath: 'Inside the app, on this device',
    kind: 'Device Offline Library',
    totalGib: 0,
    usedGib: 0,
    isActive: true,
  },
];

export const SYNTHESIS_CHATBOT_ENABLED =
  import.meta.env.VITE_ENABLE_SYNTHESIS_CHATBOT === 'true';

export const COMMUNITY_PORTAL_URL = (import.meta.env.VITE_COMMUNITY_PORTAL_URL ?? '').trim();

/** Shown only when switched on and a portal address is configured in .env. */
export const COMMUNITY_PORTAL_ENABLED =
  import.meta.env.VITE_ENABLE_COMMUNITY_PORTAL === 'true' && COMMUNITY_PORTAL_URL !== '';

export const INITIAL_PREFERENCES: EnzimePreferences = {
  deviceBudgetGib: 256,
  budgetUnlimited: false,
  totalDriveGib: 512,
  readerFontSizePx: 17,
  readerMeasure: 'standard',
  colorTheme: 'daybreak',
  accentColor: 'teal',
  customThemes: [],
  ttsEngine: 'kokoro',
  ttsKokoroVoice: 'af_heart',
  ttsVoiceUri: '',
  ttsRate: 1.0,
  ttsPitch: 1.0,
  ttsVolume: 1.0,
  ttsContinuous: true,
  ttsKaraokeGlow: true,
  ttsAutoScroll: true,
  localAiModel: 'Llama-3.2-3B-Instruct-Q4_K_M (wllama3 native)',
  hostedAiModel: 'gemini-4-hydrogen',
  synthesisProvider: SYNTHESIS_CHATBOT_ENABLED ? 'hosted_gemini' : 'offline_extractive',
  localAiEnabled: SYNTHESIS_CHATBOT_ENABLED,
  diagramZoomPercent: 115,
  mediaDetailPolicy: 'diagrams-compress-photos',
  autoVerifyChecksums: true,
};

export function generateEnzimeAppUserId(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `$RCAnonymousID:${hex}`;
}

export function createDefaultEntitlement(existingAppUserId?: string): EntitlementState {
  const now = new Date();
  const grace = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  return {
    appUserId: existingAppUserId || generateEnzimeAppUserId(),
    tier: 'free',
    provider: 'free',
    verifiedAtIso: now.toISOString(),
    graceExpiresAtIso: grace.toISOString(),
    richTasteTestLimit: 5,
    productId: null,
    entitlementId: null,
    store: null,
    managementUrl: null,
    willRenew: false,
    isSandbox: false,
    subscriptionExpiresAtIso: null,
    offlineLease: null,
    hostedAiCreditsCents: 0,
    hostedAiTotalSpentCents: 0,
    hostedAiRequestsCount: 0,
    hostedAiCostPlusMultiplier: 1.35,
  };
}
