/**
 * The one place the interface reaches the device from. The adapter is chosen
 * once, when the app starts: Tauri 2 (Android, Windows, Linux) when the web
 * view carries Tauri's bridge, the browser otherwise.
 *
 * Screens and `EnzimeContext.tsx` import `platform` from here and nothing
 * else device-facing.
 */
import { browserPlatform } from './browser';
import type { EnzimePlatform } from './ports';
import { connectSharedVoiceModel, moveBooksToSharedFolder, tauriPlatform } from './tauri';

export function runningInTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export const platform: EnzimePlatform = runningInTauri() ? tauriPlatform : browserPlatform;

if (runningInTauri()) {
  // Native apps keep the read-aloud voice in shared storage with our other apps.
  connectSharedVoiceModel();
  // Books an earlier version kept privately are copied to the shared folder; the
  // originals stay. Without file access yet, each book is copied when it is opened.
  moveBooksToSharedFolder().catch(() => undefined);
}

export type * from './ports';
