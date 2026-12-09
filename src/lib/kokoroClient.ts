export interface KokoroVoiceOption {
  id: string;
  label: string;
  accent: 'US' | 'UK';
  gender: 'Female' | 'Male';
  note: string;
}

export const KOKORO_VOICES: KokoroVoiceOption[] = [
  { id: 'af_heart', label: 'Heart', accent: 'US', gender: 'Female', note: 'Warm & clear (Grade A)' },
  { id: 'af_bella', label: 'Bella', accent: 'US', gender: 'Female', note: 'Expressive studio narrator' },
  { id: 'af_nova', label: 'Nova', accent: 'US', gender: 'Female', note: 'Crisp & modern' },
  { id: 'af_nicole', label: 'Nicole', accent: 'US', gender: 'Female', note: 'Soft & calm' },
  { id: 'af_sky', label: 'Sky', accent: 'US', gender: 'Female', note: 'Bright & conversational' },
  { id: 'af_sarah', label: 'Sarah', accent: 'US', gender: 'Female', note: 'Balanced documentary tone' },
  { id: 'am_adam', label: 'Adam', accent: 'US', gender: 'Male', note: 'Deep & steady' },
  { id: 'am_michael', label: 'Michael', accent: 'US', gender: 'Male', note: 'Clear studio narrator' },
  { id: 'am_fenrir', label: 'Fenrir', accent: 'US', gender: 'Male', note: 'Rich resonant voice' },
  { id: 'am_echo', label: 'Echo', accent: 'US', gender: 'Male', note: 'Warm conversational' },
  { id: 'bf_emma', label: 'Emma', accent: 'UK', gender: 'Female', note: 'British narrator' },
  { id: 'bf_alice', label: 'Alice', accent: 'UK', gender: 'Female', note: 'British clear' },
  { id: 'bm_george', label: 'George', accent: 'UK', gender: 'Male', note: 'British authoritative' },
  { id: 'bm_daniel', label: 'Daniel', accent: 'UK', gender: 'Male', note: 'British warm' },
];

export interface KokoroEngineStatus {
  state: 'idle' | 'loading' | 'ready' | 'error';
  progress: number;
  device: 'webgpu' | 'wasm' | null;
  detail: string;
  error?: string;
}

export interface KokoroAudioChunk {
  pcm: Float32Array;
  samplingRate: number;
}

type StatusListener = (status: KokoroEngineStatus) => void;

class KokoroTtsManager {
  private worker: Worker | null = null;
  private reqId = 1;
  private pending = new Map<
    number,
    { resolve: (chunk: KokoroAudioChunk) => void; reject: (err: Error) => void }
  >();
  private listeners = new Set<StatusListener>();
  private status: KokoroEngineStatus = {
    state: 'idle',
    progress: 0,
    device: null,
    detail: 'Kokoro-82M neural voice (loads on first play & caches offline)',
  };
  private audioCtx: AudioContext | null = null;
  private activeTestSource: AudioBufferSourceNode | null = null;

  public getStatus(): KokoroEngineStatus {
    return this.status;
  }

  public subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitStatus(next: KokoroEngineStatus) {
    this.status = next;
    for (const fn of this.listeners) {
      fn(next);
    }
  }

  public getAudioContext(): AudioContext {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {
        // will resume on next user gesture
      });
    }
    return this.audioCtx;
  }

  /**
   * Must be called synchronously inside a user click/tap handler to satisfy
   * browser autoplay policies (Chrome/Safari/iframe) before async synthesis completes.
   */
  public unlockAudio(): AudioContext {
    const ctx = this.getAudioContext();
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const silent = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore unlock edge cases
    }
    return ctx;
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('../workers/kokoroTts.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data) return;

      if (data.type === 'status') {
        this.emitStatus({
          state: data.state,
          progress: typeof data.progress === 'number' ? data.progress : this.status.progress,
          device: data.device ?? this.status.device,
          detail: data.detail || this.status.detail,
          error: data.error,
        });
        return;
      }

      if (data.type === 'audio') {
        const entry = this.pending.get(data.id);
        if (entry) {
          this.pending.delete(data.id);
          entry.resolve({
            pcm: data.pcm as Float32Array,
            samplingRate: data.samplingRate || 24000,
          });
        }
        return;
      }

      if (data.type === 'audio_error') {
        const entry = this.pending.get(data.id);
        if (entry) {
          this.pending.delete(data.id);
          entry.reject(new Error(data.error || 'Kokoro synthesis failed.'));
        }
      }
    };

    worker.onerror = (err) => {
      const message = err.message || 'Kokoro neural voice worker failed to start.';
      this.emitStatus({
        state: 'error',
        progress: 0,
        device: null,
        detail: message,
        error: message,
      });
      for (const [, entry] of this.pending) {
        entry.reject(new Error(message));
      }
      this.pending.clear();
      this.worker = null;
    };

    this.worker = worker;
    return worker;
  }

  public preload(): void {
    const worker = this.ensureWorker();
    worker.postMessage({ type: 'load' });
  }

  public generate(text: string, voice: string, speed: number): Promise<KokoroAudioChunk> {
    const worker = this.ensureWorker();
    const id = this.reqId++;
    return new Promise<KokoroAudioChunk>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({
        type: 'generate',
        id,
        text,
        voice: voice || 'af_heart',
        speed: Math.max(0.5, Math.min(2.0, speed || 1.0)),
      });
    });
  }

  public stopTestSample(): void {
    if (this.activeTestSource) {
      try {
        this.activeTestSource.onended = null;
        this.activeTestSource.stop();
        this.activeTestSource.disconnect();
      } catch {
        // already stopped
      }
      this.activeTestSource = null;
    }
  }

  public async playTestSample(voice: string, speed: number, volume: number): Promise<void> {
    this.stopTestSample();
    const ctx = this.unlockAudio();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const chunk = await this.generate(
      'EnZIME neural voice is active. Your offline library is ready for continuous read aloud.',
      voice,
      speed
    );
    const buffer = ctx.createBuffer(1, chunk.pcm.length, chunk.samplingRate);
    buffer.getChannelData(0).set(chunk.pcm);

    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, volume));
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(ctx.destination);
    this.activeTestSource = source;

    await new Promise<void>((resolve) => {
      source.onended = () => {
        if (this.activeTestSource === source) {
          this.activeTestSource = null;
        }
        resolve();
      };
      source.start(0);
    });
  }
}

export const kokoroTts = new KokoroTtsManager();
