/**
 * Model files in the shared storage all our apps use (`mba.robin`). The shell
 * reuses a copy another app already stored and downloads only what is missing.
 */
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

interface SharedModelFile {
  file: string;
  path: string;
  sha256: string;
  bytes: number;
  reused: boolean;
}

interface SharedModelProgress {
  repo: string;
  file: string;
  loaded: number;
  total: number;
}

export type OnProgress = (loaded: number, total: number) => void;

/** How to speak of the model when something stands in the way: "The {name} … then {retry} again." */
interface Wording {
  name: string;
  retry: string;
}

export async function ensureSharedModel(
  repo: string,
  files: string[],
  onProgress: OnProgress,
  wording: Wording
): Promise<SharedModelFile[]> {
  const perFile = new Map<string, { loaded: number; total: number }>();
  const stop = await listen<SharedModelProgress>('shared-model-progress', ({ payload }) => {
    if (payload.repo !== repo) return;
    perFile.set(payload.file, { loaded: payload.loaded, total: payload.total });
    let loaded = 0;
    let total = 0;
    for (const f of perFile.values()) {
      loaded += f.loaded;
      total += f.total;
    }
    onProgress(loaded, total);
  });
  try {
    return await invoke<SharedModelFile[]>('shared_model_ensure', { repo, files });
  } catch (raw) {
    const text = String(raw);
    if (text.startsWith('shared_storage_access_required')) {
      await invoke('shared_storage_request_access').catch(() => undefined);
      throw new Error(`The ${wording.name} is kept in shared storage. Allow file access, then ${wording.retry} again.`);
    }
    if (text.startsWith('shared_model_offline')) {
      throw new Error(`The ${wording.name} downloads once, the first time. Connect and ${wording.retry} again.`);
    }
    if (text.startsWith('shared_model_busy')) {
      throw new Error(`Another of our apps is downloading the ${wording.name} right now. Then ${wording.retry} again in a minute.`);
    }
    // Commands prefix a machine code ("shared_model_corrupt: …"); the person reads the rest.
    throw new Error(text.replace(/^[a-z0-9_]+:\s*/i, '').trim() || `The ${wording.name} could not be prepared.`);
  } finally {
    stop();
  }
}

/** Addresses the web view can read, by file name. */
export async function sharedModelUrls(
  repo: string,
  files: string[],
  onProgress: OnProgress,
  wording: Wording
): Promise<Record<string, string>> {
  const resolved = await ensureSharedModel(repo, files, onProgress, wording);
  return Object.fromEntries(resolved.map((f) => [f.file, convertFileSrc(f.path)]));
}
