/// <reference lib="webworker" />

import { KokoroTTS } from 'kokoro-js';

const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const HF_PREFIX = `https://huggingface.co/${MODEL_ID}/resolve/main/`;

type WorkerRequest =
  | { type: 'source'; urls: Record<string, string> }
  | { type: 'load' }
  | { type: 'generate'; id: number; text: string; voice: string; speed: number };

let ttsInstance: KokoroTTS | null = null;
let loadingPromise: Promise<KokoroTTS> | null = null;
let activeDevice: 'webgpu' | 'wasm' = 'wasm';
/** Set in the native apps: model files are read from shared storage, never fetched. */
let localUrls: Record<string, string> | null = null;

/**
 * Native apps keep the model in the shared storage that all our apps use, so
 * every request for a model or voice file is answered from those local files
 * and nothing is fetched from the network or copied into the web view's cache.
 */
function useLocalSource(urls: Record<string, string>) {
  localUrls = urls;
  const networkFetch = self.fetch.bind(self);
  self.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (localUrls && url.startsWith(HF_PREFIX)) {
      const file = decodeURIComponent(url.slice(HF_PREFIX.length).split('?')[0]);
      const local = localUrls[file];
      if (!local) {
        return Promise.reject(new Error(`The voice file ${file} is not in shared storage.`));
      }
      return networkFetch(local, init);
    }
    return networkFetch(input, init);
  };
  // The model library and kokoro-js both keep a second copy in Cache Storage;
  // both carry on without it when opening fails, so the shared copy stays the only one.
  const cacheStorage = self.caches;
  if (cacheStorage) {
    const open = cacheStorage.open.bind(cacheStorage);
    cacheStorage.open = (name: string) =>
      name === 'kokoro-voices' || name === 'transformers-cache'
        ? Promise.reject(new Error('Kept in shared storage instead'))
        : open(name);
  }
}

async function detectWebGpu(): Promise<boolean> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav?.gpu) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function ensureModelLoaded(): Promise<KokoroTTS> {
  if (ttsInstance) return ttsInstance;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    // The native apps share one q8 model file with our other apps.
    const hasWebGpu = localUrls ? false : await detectWebGpu();
    const device: 'webgpu' | 'wasm' = hasWebGpu ? 'webgpu' : 'wasm';
    const dtype: 'fp32' | 'q8' = hasWebGpu ? 'fp32' : 'q8';
    activeDevice = device;

    self.postMessage({
      type: 'status',
      state: 'loading',
      device,
      progress: 2,
      detail: `Initializing Kokoro-82M (${device.toUpperCase()}, ${dtype})…`,
    });

    const loaded = await KokoroTTS.from_pretrained(MODEL_ID, {
      dtype,
      device,
      progress_callback: (info: {
        status?: string;
        file?: string;
        progress?: number;
        loaded?: number;
        total?: number;
      }) => {
        if (typeof info?.progress === 'number') {
          self.postMessage({
            type: 'status',
            state: 'loading',
            device,
            progress: Math.max(2, Math.min(99, Math.round(info.progress))),
            detail: info.file
              ? `Downloading Kokoro-82M (${info.file.split('/').pop()})…`
              : 'Downloading Kokoro-82M voice model…',
          });
        }
      },
    });

    ttsInstance = loaded;
    self.postMessage({
      type: 'status',
      state: 'ready',
      device,
      progress: 100,
      detail: `Kokoro-82M ready (${device.toUpperCase()})`,
    });
    return loaded;
  })().catch((err) => {
    loadingPromise = null;
    const msg = err instanceof Error ? err.message : 'Failed to load Kokoro-82M model.';
    self.postMessage({ type: 'status', state: 'error', error: msg });
    throw err;
  });

  return loadingPromise;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'source') {
    useLocalSource(msg.urls);
    return;
  }

  if (msg.type === 'load') {
    try {
      await ensureModelLoaded();
    } catch {
      // status error already posted
    }
    return;
  }

  if (msg.type === 'generate') {
    try {
      const tts = await ensureModelLoaded();
      const rawAudio = await tts.generate(msg.text, {
        voice: msg.voice as keyof typeof tts.voices,
        speed: Math.max(0.5, Math.min(2.0, msg.speed || 1.0)),
      });

      const pcm = new Float32Array(rawAudio.audio);
      const samplingRate = rawAudio.sampling_rate || 24000;

      self.postMessage(
        {
          type: 'audio',
          id: msg.id,
          pcm,
          samplingRate,
          device: activeDevice,
        },
        [pcm.buffer]
      );
    } catch (err) {
      self.postMessage({
        type: 'audio_error',
        id: msg.id,
        error: err instanceof Error ? err.message : 'Kokoro synthesis failed.',
      });
    }
  }
};
