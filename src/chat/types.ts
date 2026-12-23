/** Shared shapes of the assistant. Pure types, so any screen may import them. */
import type { Quiz } from './quiz';

/** Who writes the answer: the provider with the customer's own key, the model on this device, or nobody (the passages themselves). */
export type EngineId = 'hosted' | 'on_device' | 'passages';

/** One numbered source given to the assistant and offered to the reader to open. */
export interface ChatSource {
  n: number;
  kind: 'passage' | 'note';
  /** The note's id, or the passage's anchor. */
  id: string;
  zimId: string;
  articleId: string;
  articleTitle: string;
  semanticAnchor: string;
  label: string;
  /** The words as they stood when the question was asked. */
  text: string;
}

export type MessageState = 'writing' | 'draft' | 'saved' | 'rejected' | 'failed';

export interface ChatMessage {
  id: string;
  role: 'person' | 'assistant';
  text: string;
  /** Assistant only from here on. */
  state?: MessageState;
  question?: string;
  engine?: EngineId;
  modelName?: string;
  sources?: ChatSource[];
  /** Where the sources contradict each other, in the assistant's words. */
  disagreement?: string;
  /** One sentence about how this answer came to be: a fallback, no citation, an error. */
  notice?: string;
  /** Nothing in the ZIMs or notes answers the question. */
  abstained?: boolean;
  /** The saved answer this draft would replace if the reader accepts it. */
  replacesNoteId?: string;
  savedNoteId?: string;
  /** A quiz in place of an answer. */
  quiz?: Quiz;
  /** What the assistant read or changed on the page for this answer, one sentence each. */
  pageLog?: string[];
}

/** What the reader accepted, with the evidence as it stood then. Lives inside the note that holds the accepted words. */
export interface SavedSynthesis {
  question: string;
  form: 'note' | 'checklist';
  acceptedAtIso: string;
  engine: EngineId;
  modelName?: string;
  disagreement?: string;
  evidence: ChatSource[];
}
