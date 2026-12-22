/** The on-device assistant's model file, read from the shared storage all our apps use. */
import { convertFileSrc } from '@tauri-apps/api/core';
import { ensureSharedModel, type OnProgress } from './sharedModels';

/** The shell answers a ranged read with at most this much, and a whole-file read from memory. */
const PIECE_BYTES = 1024 * 1000;
const READERS = 4;
/** Pieces are folded together this often, so the browser can move them out of memory. */
const FOLD_PIECES = 64;

/** One model file as a Blob, read in pieces so it never sits in the shell's memory whole. */
export async function openSharedModel(repo: string, file: string, onProgress: OnProgress): Promise<Blob> {
  const [found] = await ensureSharedModel(repo, [file], onProgress, { name: 'assistant model', retry: 'ask' });
  const url = convertFileSrc(found.path);
  const pieces: Blob[] = new Array(Math.ceil(found.bytes / PIECE_BYTES));
  let next = 0;
  let loaded = 0;
  const read = async () => {
    while (next < pieces.length) {
      const at = next++;
      const from = at * PIECE_BYTES;
      const to = Math.min(from + PIECE_BYTES, found.bytes) - 1;
      const response = await fetch(url, { headers: { Range: `bytes=${from}-${to}` } });
      const piece = await response.blob();
      if (response.status !== 206 || piece.size !== to - from + 1) {
        throw new Error('The assistant model on this device could not be read.');
      }
      pieces[at] = piece;
      loaded += piece.size;
      if (at % 8 === 0 || loaded === found.bytes) onProgress(loaded, found.bytes);
    }
  };
  await Promise.all(Array.from({ length: READERS }, read));
  const folded: Blob[] = [];
  for (let i = 0; i < pieces.length; i += FOLD_PIECES) folded.push(new Blob(pieces.slice(i, i + FOLD_PIECES)));
  return new Blob(folded);
}
