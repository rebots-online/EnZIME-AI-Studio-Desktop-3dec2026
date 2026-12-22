/**
 * The on-device assistant's model file in the browser's private file store
 * (OPFS). A browser cannot reach the folder installed apps share, so the web
 * app keeps its own copy, and only the version in use.
 */
const FOLDER = 'assistant-models';

export async function openLocalModel(
  repo: string,
  file: string,
  onProgress: (loaded: number, total: number) => void
): Promise<Blob> {
  const name = `${repo}__${file}`.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const root = await navigator.storage?.getDirectory?.().catch(() => null);
  if (!root) throw new Error('This browser cannot keep the assistant model. A private window may be the reason.');
  const folder = await root.getDirectoryHandle(FOLDER, { create: true });

  // The file appears under its name only once it is complete.
  const kept = await folder.getFileHandle(name).then((h) => h.getFile()).catch(() => null);
  if (kept && kept.size > 0) return kept;

  const url = `${import.meta.env.APP_MODEL_BASE_URL}/${repo}/resolve/main/${file}`;
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error('The assistant model downloads once, the first time. Connect and ask again.');
  }
  if (!response.ok || !response.body) throw new Error('The assistant model could not be downloaded. Try again in a minute.');
  const total = Number(response.headers.get('content-length')) || 0;
  void navigator.storage.persist?.();

  const handle = await folder.getFileHandle(name, { create: true });
  const out = await handle.createWritable();
  let loaded = 0;
  try {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      await out.write(value);
      loaded += value.byteLength;
      onProgress(loaded, total);
    }
    if (total && loaded !== total) throw new Error('short');
    await out.close();
  } catch (err) {
    await out.abort().catch(() => undefined);
    await folder.removeEntry(name).catch(() => undefined);
    const full = err instanceof DOMException && err.name === 'QuotaExceededError';
    throw new Error(
      full
        ? 'There is not enough free space for the assistant model.'
        : 'The connection dropped while the assistant model was downloading. Ask again to start over.'
    );
  }
  for await (const other of folder.keys()) if (other !== name) await folder.removeEntry(other).catch(() => undefined);
  return handle.getFile();
}
