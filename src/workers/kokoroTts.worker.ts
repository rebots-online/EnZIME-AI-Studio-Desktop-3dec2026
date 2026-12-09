/// <reference lib="webworker" />

import { KokoroTTS } from 'kokoro-js';

const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';

type WorkerRequest =
  | { type: 'load' }
  | { type: 'generate'; id: number; text: string; voice: string; speed: number };

let ttsInstance: KokoroTTS | null = null;
let loadingPromise: Promise<KokoroTTS> | null = null;
let activeDevice: 'webgpu' | 'wasm' = 'wasm';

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
    const hasWebGpu = await detectWebGpu();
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
