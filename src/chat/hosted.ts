/**
 * Hosted answers with the customer's own key, sent straight from the app to the
 * provider. Our service only issues the key; no question passes through it.
 */
import { platform } from '../platform';
import { AssistantError, callService } from './access';
import type { ModelMessage } from './prompt';

const KEY_KEY = 'assistant_key_v1';
/** A key this close to its end is replaced before it is used. */
const NEARLY_OVER_MS = 5 * 60 * 1000;

interface IssuedKey {
  key: string;
  baseUrl: string;
  model: string;
  provider: string;
  limitUsd: number;
  expiresAtIso: string;
}

type KeptKey = IssuedKey & { appUserId: string };

async function currentKey(appUserId: string, replace: boolean): Promise<KeptKey> {
  if (!replace) {
    const kept = await platform.kv.get<KeptKey | null>(KEY_KEY);
    if (kept?.appUserId === appUserId && Date.parse(kept.expiresAtIso) - Date.now() > NEARLY_OVER_MS) return kept;
  }
  const issued = { ...(await callService<IssuedKey>('/api/ai/key', appUserId)), appUserId };
  await platform.kv.set(KEY_KEY, issued);
  return issued;
}

/** After a purchase or a change of account: the next question gets a new key. */
export const forgetKey = (): Promise<void> => platform.kv.set(KEY_KEY, null);

const KEY_REFUSED = new Set([401, 402, 403]);

function request(key: KeptKey, messages: ModelMessage[], signal: AbortSignal): Promise<Response> {
  return fetch(`${key.baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key.key}` },
    body: JSON.stringify({
      model: key.model,
      messages,
      stream: true,
      temperature: 0.2,
      max_tokens: 900,
      // Venice adds instructions of its own unless told not to.
      ...(key.provider === 'venice' ? { venice_parameters: { include_venice_system_prompt: false } } : {}),
    }),
    signal,
  });
}

interface StreamChunk {
  error?: { message?: string };
  choices?: Array<{ delta?: { content?: string | null }; finish_reason?: string | null }>;
}

async function readStream(response: Response, onText: (whole: string) => void): Promise<string> {
  const reader = response.body!.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  let whole = '';
  let waiting = '';
  for (;;) {
    const { done, value } = await reader.read();
    waiting += done ? '\n' : value;
    const lines = waiting.split(/\r?\n/);
    waiting = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      const chunk = JSON.parse(data) as StreamChunk;
      if (chunk.error || chunk.choices?.[0]?.finish_reason === 'error') {
        throw new AssistantError('failed', 'The online assistant stopped partway through. Ask again.');
      }
      const added = chunk.choices?.[0]?.delta?.content;
      if (added) {
        whole += added;
        onText(whole);
      }
    }
    if (done) return whole;
  }
}

export async function askHosted(params: {
  appUserId: string;
  messages: ModelMessage[];
  signal: AbortSignal;
  onText: (whole: string) => void;
}): Promise<{ text: string; modelName: string }> {
  const { appUserId, messages, signal, onText } = params;
  try {
    let key = await currentKey(appUserId, false);
    let response = await request(key, messages, signal);
    if (KEY_REFUSED.has(response.status)) {
      // Expired, stopped or used up: one new key, limited to what is left.
      key = await currentKey(appUserId, true);
      response = await request(key, messages, signal);
    }
    if (response.status === 402) throw new AssistantError('no_credit', 'There is no online credit left.');
    if (response.status === 429) throw new AssistantError('failed', 'The online assistant is busy. Try again in a minute.');
    if (!response.ok || !response.body) throw new AssistantError('failed', 'The online assistant did not answer. Try again in a minute.');
    return { text: await readStream(response, onText), modelName: key.model };
  } catch (err) {
    if (signal.aborted || err instanceof AssistantError) throw err;
    throw new AssistantError('offline', 'The online assistant could not be reached.');
  }
}
