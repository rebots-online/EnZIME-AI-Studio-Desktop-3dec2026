/**
 * Saved answers rest on the sources as they stood when the reader accepted
 * them. A later change to a cited note never edits the accepted words; it is
 * pointed out, and the reader decides.
 */
import type { AnchoredNote } from '../types/enzime';
import type { ChatSource, SavedSynthesis } from './types';

const same = (a: string, b: string): boolean => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();

export interface ChangedEvidence {
  source: ChatSource;
  /** The note's words now, or null when the note was deleted. */
  now: string | null;
}

export function changedEvidence(saved: SavedSynthesis, notes: AnchoredNote[]): ChangedEvidence[] {
  return saved.evidence
    .filter((source) => source.kind === 'note')
    .map((source) => ({ source, now: notes.find((n) => n.id === source.id)?.htmlContent ?? null }))
    .filter(({ source, now }) => now === null || !same(source.text, now));
}

/** The reader looked at the changes and keeps the accepted words: the evidence is taken as it stands now. */
export function reviewed(saved: SavedSynthesis, notes: AnchoredNote[]): SavedSynthesis {
  return {
    ...saved,
    evidence: saved.evidence.flatMap((source) => {
      if (source.kind !== 'note') return [source];
      const note = notes.find((n) => n.id === source.id);
      // A deleted note stays named as evidence; there is nothing newer to compare it with.
      return [note ? { ...source, text: note.htmlContent } : { ...source, kind: 'passage' as const }];
    }),
  };
}

const DONE = /^\[(x| )\]\s*/i;

/** One step per line, each with an empty box. */
export function toChecklist(text: string): string {
  return text
    .split('\n')
    .flatMap((line) => (/^\s*(?:[-*•]|\d+[.)])\s+/.test(line) ? [line] : line.split(/(?<=[.!?](?:\s*\[\d+\])*)\s+(?=\p{Lu})/u)))
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').replace(DONE, '').trim())
    .filter(Boolean)
    .map((line) => `[ ] ${line}`)
    .join('\n');
}

export interface ChecklistItem {
  done: boolean;
  text: string;
}

export function readChecklist(text: string): ChecklistItem[] {
  return text
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => ({ done: /^\[x\]/i.test(line), text: line.replace(DONE, '') }));
}

export const writeChecklist = (items: ChecklistItem[]): string =>
  items.map((item) => `[${item.done ? 'x' : ' '}] ${item.text}`).join('\n');
