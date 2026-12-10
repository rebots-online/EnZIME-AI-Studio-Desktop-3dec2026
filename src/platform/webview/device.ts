/**
 * Connections that the web view itself provides, on every target: picking and
 * saving files, the clipboard, the share sheet, the microphone and camera,
 * signal state and reading aloud. Both adapters use these as they are
 * (DOCS/ARCHITECTURE.md 7.5: "none: WebView … in both adapters").
 */
import { KOKORO_VOICES, kokoroTts } from '../../lib/kokoroClient';
import type {
  CapturePort,
  ConnectivityPort,
  FileExportPort,
  FileImportPort,
  PickedBookFile,
  PortResult,
  SpeechPort,
} from '../ports';

/** Opens the system file picker and resolves the chosen file, or null when the person backs out. */
function pickFile(accept: string, capture?: 'environment'): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    if (capture) input.setAttribute('capture', capture);
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };
    input.addEventListener('change', () => finish(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

/** Wraps a file the person already chose (for example through a drop zone) as a `PickedBookFile`. */
export function asPickedBookFile(file: File): PickedBookFile {
  return {
    name: file.name,
    sizeBytes: file.size,
    bytes: async () => new Uint8Array(await file.arrayBuffer()),
    slice: async (offset, length) =>
      new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()),
  };
}

export const webviewImportFile: FileImportPort = {
  async pickBookFile() {
    const file = await pickFile('.zim,application/octet-stream');
    return file ? asPickedBookFile(file) : null;
  },
  pickImage() {
    return pickFile('image/*');
  },
  async pickThemeFile() {
    const file = await pickFile('.json,application/json');
    return file ? file.text() : null;
  },
};

export const webviewExportFile: FileExportPort = {
  async saveText(filename, mimeType, content): Promise<PortResult<{ savedTo?: string }>> {
    try {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      return { ok: true, value: {} };
    } catch {
      return { ok: false, error: 'The file was not saved. Free some space and save it again.' };
    }
  },
  share:
    typeof navigator !== 'undefined' && typeof navigator.share === 'function'
      ? async (payload): Promise<PortResult> => {
          try {
            await navigator.share(payload);
            return { ok: true, value: undefined };
          } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') {
              return { ok: false, error: 'Nothing was shared.' };
            }
            return { ok: false, error: 'Sharing did not open. Copy it and paste it where you want it.' };
          }
        }
      : undefined,
  async copyText(text): Promise<PortResult> {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      return { ok: true, value: undefined };
    } catch {
      return { ok: false, error: 'Copying is switched off here. Select the text and copy it by hand.' };
    }
  },
};

export const webviewCapture: CapturePort = {
  async startVoiceRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      return { ok: false, error: 'This device has no microphone the app can use.' };
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return {
        ok: false,
        error: 'The microphone is switched off for this app. Turn it on in the device settings, then record again.',
      };
    }
    const recorder = new MediaRecorder(stream);
    const chunks: BlobPart[] = [];
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    });
    recorder.start();
    return {
      ok: true,
      value: {
        stop: () =>
          new Promise<Blob>((resolve) => {
            recorder.addEventListener('stop', () => {
              stream.getTracks().forEach((track) => track.stop());
              resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
            });
            recorder.stop();
          }),
      },
    };
  },
  takePhoto() {
    return pickFile('image/*', 'environment');
  },
};

export function makeConnectivity(extra: Pick<ConnectivityPort, 'offlineReady' | 'promptInstall'>): ConnectivityPort {
  return {
    isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine),
    onChange(listener) {
      const on = () => listener(true);
      const off = () => listener(false);
      window.addEventListener('online', on);
      window.addEventListener('offline', off);
      return () => {
        window.removeEventListener('online', on);
        window.removeEventListener('offline', off);
      };
    },
    ...extra,
  };
}

/** Free bytes the web view's own storage reports, or null when it does not say. */
export async function webviewFreeBytes(): Promise<number | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
  try {
    const estimate = await navigator.storage.estimate();
    const free = Math.max(0, (estimate.quota ?? 0) - (estimate.usage ?? 0));
    return free > 0 ? free : null;
  } catch {
    return null;
  }
}

/* Reading aloud: the Kokoro voice runs in a worker inside the web view. */

let activeSource: AudioBufferSourceNode | null = null;
let activeTimer: number | null = null;
let speakToken = 0;

function clearActive() {
  if (activeTimer !== null) {
    window.clearInterval(activeTimer);
    activeTimer = null;
  }
  if (activeSource) {
    try {
      activeSource.onended = null;
      activeSource.stop();
      activeSource.disconnect();
    } catch {
      // already stopped
    }
    activeSource = null;
  }
}

export const webviewSpeech: SpeechPort = {
  async voices() {
    return KOKORO_VOICES.map((voice) => ({
      id: voice.id,
      label: voice.label,
      language: voice.accent === 'UK' ? 'en-GB' : 'en-US',
      gender: voice.gender,
      note: voice.note,
    }));
  },
  onStatus(listener) {
    const forward = (status: ReturnType<typeof kokoroTts.getStatus>) =>
      listener({
        state: status.state,
        progress: status.progress,
        detail: status.detail,
        error: status.error,
      });
    forward(kokoroTts.getStatus());
    return kokoroTts.subscribe(forward);
  },
  async speak(text, opts) {
    clearActive();
    const token = ++speakToken;
    const ctx = kokoroTts.unlockAudio();
    if (ctx.state === 'suspended') await ctx.resume();
    const chunk = await kokoroTts.generate(text, opts.voiceId ?? 'af_heart', opts.rate ?? 1);
    if (token !== speakToken) return;

    const buffer = ctx.createBuffer(1, chunk.pcm.length, chunk.samplingRate);
    buffer.getChannelData(0).set(chunk.pcm);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, opts.volume ?? 1));
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(ctx.destination);
    activeSource = source;

    // Word positions are paced by each word's share of the letters in the passage.
    const words = text.split(/\s+/).filter(Boolean);
    const totalLetters = Math.max(1, words.reduce((sum, word) => sum + word.length + 1, 0));
    const startedAt = ctx.currentTime;
    let lastIndex = -1;
    if (opts.onWord && words.length > 0) {
      activeTimer = window.setInterval(() => {
        const elapsedShare = (ctx.currentTime - startedAt) / Math.max(0.001, buffer.duration);
        let seen = 0;
        let index = words.length - 1;
        for (let i = 0; i < words.length; i++) {
          seen += words[i].length + 1;
          if (seen / totalLetters >= elapsedShare) {
            index = i;
            break;
          }
        }
        if (index !== lastIndex) {
          lastIndex = index;
          opts.onWord?.(index);
        }
      }, 60);
    }

    await new Promise<void>((resolve) => {
      source.onended = () => {
        if (activeSource === source) clearActive();
        opts.onEnd?.();
        resolve();
      };
      source.start(0);
    });
  },
  pause() {
    void kokoroTts.getAudioContext()?.suspend();
  },
  resume() {
    void kokoroTts.getAudioContext()?.resume();
  },
  stop() {
    speakToken++;
    const source = activeSource;
    const onEnded = source?.onended as (() => void) | null | undefined;
    clearActive();
    onEnded?.();
  },
};
