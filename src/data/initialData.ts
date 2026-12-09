import {
  EntitlementState,
  EnzimePreferences,
  StorageLocation,
} from '../types/enzime';

export const INITIAL_STORAGE_LOCATIONS: StorageLocation[] = [
  {
    id: 'loc-idb',
    name: 'This Device Offline Library',
    mountPath: 'Browser IndexedDB / Local App Storage (active on this device)',
    kind: 'Device Offline Library',
    totalGib: 256.0,
    usedGib: 0.01,
    isActive: true,
  },
  {
    id: 'loc-mba-shared',
    name: 'mba.robin Shared Folder (Native App)',
    mountPath: 'Documents/mba.robin via OS Folder Picker (SAF on Android) · falls back to app-private storage if denied',
    kind: 'mba.robin Shared Storage',
    totalGib: 512.0,
    usedGib: 0.0,
    isActive: false,
  },
  {
    id: 'loc-sd',
    name: 'Removable SD Card (Best-Effort / Not Guaranteed)',
    mountPath: 'Android Scoped Storage & OEM rules vary — requires user-granted SAF folder where supported; otherwise uses internal storage',
    kind: 'SD Card (Folder Access)',
    totalGib: 1024.0,
    usedGib: 0.0,
    isActive: false,
  },
];

export const SYNTHESIS_CHATBOT_ENABLED =
  import.meta.env.VITE_ENABLE_SYNTHESIS_CHATBOT === 'true';

export const COMMUNITY_PORTAL_ENABLED =
  import.meta.env.VITE_ENABLE_COMMUNITY_PORTAL === 'true';

export const COMMUNITY_PORTAL_URL = (
  import.meta.env.VITE_COMMUNITY_PORTAL_URL || 'https://community.enzime.app'
).trim();

export const INITIAL_PREFERENCES: EnzimePreferences = {
  deviceBudgetGib: 256,
  budgetUnlimited: false,
  totalDriveGib: 512,
  readerFontSizePx: 17,
  readerMeasure: 'standard',
  colorTheme: 'midnight',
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
    simulateDay31Expired: false,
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
