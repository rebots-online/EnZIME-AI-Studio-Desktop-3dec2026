/**
 * The app's notes as one file per note in its private storage: turning the
 * note list into records and back, and working out what changed. Pure
 * functions, so they are tested without a device (tests/noteFiles.test.ts).
 */
import type { NoteRecord } from '../platform/ports';
import type { AnchoredNote } from '../types/enzime';

export const NOTE_RECORD_FORMAT = 'mba.robin.annotations.note.v1' as const;

export function noteRecord(note: AnchoredNote, originApp: string, savedAt: string): NoteRecord {
  return { format: NOTE_RECORD_FORMAT, originApp, savedAt, note };
}

export function deletedRecord(id: string, originApp: string, savedAt: string): NoteRecord {
  return { format: NOTE_RECORD_FORMAT, originApp, savedAt, deleted: true, note: { id } };
}

const isNote = (n: NoteRecord['note']): n is AnchoredNote =>
  typeof (n as AnchoredNote).zimId === 'string' && typeof (n as AnchoredNote).htmlContent === 'string';

/** The notes still alive in the store. */
export function liveNotes(records: NoteRecord[]): AnchoredNote[] {
  return records.filter((r) => !r.deleted && isNote(r.note)).map((r) => r.note as AnchoredNote);
}

/** What the store holds now, as id to the note's JSON, for comparing later edits. */
export function snapshot(notes: AnchoredNote[]): Map<string, string> {
  return new Map(notes.map((n) => [n.id, JSON.stringify(n)]));
}

/** The notes added or edited since `before`, and the ids removed. */
export function changesSince(
  before: Map<string, string>,
  notes: AnchoredNote[]
): { changed: AnchoredNote[]; removed: string[] } {
  const now = snapshot(notes);
  const changed = notes.filter((n) => before.get(n.id) !== now.get(n.id));
  const removed = [...before.keys()].filter((id) => !now.has(id));
  return { changed, removed };
}

/**
 * Notes an earlier version kept only in the web view's own storage that the
 * note files do not hold yet. Those are copied over; the originals are kept.
 */
export function notYetInStore(privateNotes: AnchoredNote[], records: NoteRecord[]): AnchoredNote[] {
  const known = new Set(records.map((r) => r.note.id));
  return privateNotes.filter((n) => !known.has(n.id));
}

/** True when every note in `expected` is in `records`, unchanged. */
export function copiedIntact(expected: AnchoredNote[], records: NoteRecord[]): boolean {
  const byId = new Map(records.map((r) => [r.note.id, r]));
  return expected.every((n) => {
    const r = byId.get(n.id);
    return Boolean(r && !r.deleted && JSON.stringify(r.note) === JSON.stringify(n));
  });
}
