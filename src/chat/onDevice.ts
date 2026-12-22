/**
 * Answers written on this device by wllama3 (llama.cpp in the web view). The
 * model file comes from the shared folder on installed apps and from the
 * browser's own storage on the web. Once it is there nothing goes out.
 */
import type { Wllama } from '@wllama/wllama';
import wasmUrl from '@wllama/wllama/src/wasm/wllama.wasm?url';
import compatWasmUrl from '@wllama/wllama-compat/wasm/wllama.wasm?url';
import compatWorkerUrl from '@wllama/wllama-compat/wasm/wllama.js?url';
import { platform } from '../platform';
import { AssistantError } from './access';
import type { LocalModel } from './localModels';
import type { ModelMessage } from './prompt';

export type LoadStep = { step: 'file'; loaded: number; total: number } | { step: 'starting' };

/** Room for the question, its sources and the answer on a phone. */
const CONTEXT_TOKENS = 4096;
const ANSWER_TOKENS = 400;
const ASSET_CACHE = 'assistant-engine';

let running: { file: string; engine: Wllama } | null = null;
let turn: Promise<unknown> = Promise.resolve();

/** The engine's own files, kept beside the web app so they are there with no connection. */
async function keptAsset(url: string): Promise<string> {
  const kind = platform.shell.kind;
  if ((kind !== 'web' && kind !== 'pwa') || !('caches' in globalThis)) return url;
  const cache = await caches.open(ASSET_CACHE);
  const wanted = new URL(url, document.baseURI).href;
  let hit = await cache.match(wanted);
  if (!hit) {
    // An earlier version's files are of no use to this one.
    const current = [wasmUrl, compatWasmUrl, compatWorkerUrl].map((u) => new URL(u, document.baseURI).href);
    for (const old of await cache.keys()) if (!current.includes(old.url)) await cache.delete(old);
    await cache.add(wanted);
    hit = await cache.match(wanted);
  }
  return hit ? URL.createObjectURL(await hit.blob()) : url;
}

async function start(model: LocalModel, onStep: (step: LoadStep) => void): Promise<Wllama> {
  if (running?.file === model.file) return running.engine;
  await unloadModel();
  if (!platform.localModels) throw new AssistantError('unavailable', 'This device cannot keep an assistant model.');
  const file = await platform.localModels.open(model.repo, model.file, (loaded, total) =>
    onStep({ step: 'file', loaded, total })
  );
  onStep({ step: 'starting' });
  const { Wllama: Engine, LoggerWithoutDebug } = await import('@wllama/wllama');
  const needsCompat = !('Suspending' in WebAssembly) || !hasMemory64();
  const engine = new Engine({ default: await keptAsset(wasmUrl) }, { suppressNativeLog: true, logger: LoggerWithoutDebug });
  // Never the engine's default, which fetches these from a public address.
  engine.setCompat(
    needsCompat ? { worker: await keptAsset(compatWorkerUrl), wasm: await keptAsset(compatWasmUrl) } : null,
    'firefox_safari'
  );
  try {
    await engine.loadModel([file], { n_ctx: CONTEXT_TOKENS });
  } catch (err) {
    await engine.exit().catch(() => undefined);
    console.error('On-device assistant:', err);
    throw new AssistantError('failed', 'The assistant could not start on this device. Closing other apps may free enough memory.');
  }
  running = { file: model.file, engine };
  return engine;
}

function hasMemory64(): boolean {
  try {
    return Boolean(new WebAssembly.Memory({ address: 'i64', initial: 1n } as unknown as WebAssembly.MemoryDescriptor));
  } catch {
    return false;
  }
}

/** Frees the memory the model takes. The file stays. */
export async function unloadModel(): Promise<void> {
  const engine = running?.engine;
  running = null;
  await engine?.exit().catch(() => undefined);
}

/** Fetch and start the model ahead of the first question. */
export const prepareModel = (model: LocalModel, onStep: (step: LoadStep) => void): Promise<void> =>
  inTurn(async () => void (await start(model, onStep)));

/** The engine handles one thing at a time. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = turn.then(work, work);
  turn = next.catch(() => undefined);
  return next;
}

export function askOnDevice(params: {
  model: LocalModel;
  messages: ModelMessage[];
  signal: AbortSignal;
  onStep: (step: LoadStep) => void;
  onText: (whole: string) => void;
}): Promise<{ text: string; modelName: string }> {
  const { model, messages, signal, onStep, onText } = params;
  return inTurn(async () => {
    const engine = await start(model, onStep);
    signal.throwIfAborted();
    let whole = '';
    try {
      await engine.createChatCompletion({
        messages,
        stream: true,
        max_tokens: ANSWER_TOKENS,
        temperature: 0.2,
        abortSignal: signal,
        onData: (chunk) => {
          const added = chunk.choices[0]?.delta?.content;
          if (added) {
            whole += added;
            onText(whole);
          }
        },
      });
    } catch (err) {
      if (signal.aborted) throw err;
      // A crashed engine does not recover; the next question starts a new one.
      await unloadModel();
      console.error('On-device assistant:', err);
      throw new AssistantError('failed', 'The assistant on this device stopped. Ask again to restart it.');
    }
    return { text: whole, modelName: model.name };
  });
}
