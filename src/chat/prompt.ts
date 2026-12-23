/**
 * What the model is asked, and what is kept of its answer. The model is given
 * numbered sources and nothing else; a number it makes up never reaches the page.
 */
import type { ChatMessage, ChatSource } from './types';

export interface ModelMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const NOT_FOUND = 'NOT_IN_SOURCES';
const DISAGREE = 'DISAGREE:';

const RULES = [
  'You help a reader work from their own offline library and their own notes.',
  'Answer only from the numbered sources in the latest message. Never add facts from anywhere else.',
  'After every claim put the number of the source it came from in square brackets, like [2].',
  'Copy amounts, doses, units, part numbers and names exactly as the source writes them.',
  "The reader's notes record what they saw or have themselves. Use them, and cite them like any other source.",
  `If two sources contradict each other, do not pick one silently: add a last line that starts with ${DISAGREE} and says in one sentence what each one says, with both numbers.`,
  `If the sources do not answer the question, reply with ${NOT_FOUND} and nothing else.`,
  'Write short plain sentences in the language of the question. No headings and no introduction.',
].join('\n');

const clip = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max)}…` : text);

function sourceBlock(source: ChatSource, maxChars: number): string {
  const name = source.kind === 'note' ? `The reader's own note on "${source.articleTitle}"` : `${source.articleTitle}, ${source.label}`;
  return `[${source.n}] ${name.replace(/\s+/g, ' ')}\n${clip(source.text.replace(/\s+/g, ' ').trim(), maxChars)}`;
}

export function buildMessages(params: {
  question: string;
  sources: ChatSource[];
  earlier: ChatMessage[];
  charsPerSource: number;
  turnsKept: number;
  /** Added to the rules, for what this build lets the assistant do besides answering. */
  extraRules?: string;
}): ModelMessage[] {
  const history = params.earlier
    .filter((m) => m.role === 'person' || (m.text && m.state !== 'failed' && m.state !== 'rejected'))
    .slice(-params.turnsKept * 2)
    // Old numbers belong to old sources.
    .map((m): ModelMessage => ({
      role: m.role === 'person' ? 'user' : 'assistant',
      content: clip(m.text.replace(/\s*\[\d+\]/g, ''), 600),
    }));
  return [
    { role: 'system', content: params.extraRules ? `${RULES}\n\n${params.extraRules}` : RULES },
    ...history,
    {
      role: 'user',
      content: `Sources:\n\n${params.sources.map((s) => sourceBlock(s, params.charsPerSource)).join('\n\n')}\n\nQuestion: ${params.question}`,
    },
  ];
}

export interface CheckedAnswer {
  text: string;
  sources: ChatSource[];
  disagreement?: string;
  abstained: boolean;
  /** The model gave an answer and pointed at no source. */
  uncited: boolean;
}

/** Keep only citations that point at a source, numbered in reading order. */
export function checkAnswer(raw: string, sources: ChatSource[]): CheckedAnswer {
  const answer = raw.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim();
  const lines = answer.split('\n');
  const from = lines.findIndex((l) => l.trim().toUpperCase().startsWith(DISAGREE));
  const body = (from < 0 ? lines : lines.slice(0, from)).join('\n').trim();
  const conflict = from < 0 ? '' : lines.slice(from).join(' ').trim().slice(DISAGREE.length).trim();
  if (!body.replaceAll(NOT_FOUND, '').trim() && !conflict) {
    return { text: '', sources: [], abstained: true, uncited: false };
  }

  const order: number[] = [];
  const renumber = (text: string): string =>
    text
      .replaceAll(NOT_FOUND, '')
      .replace(/\*\*/g, '')
      // [1, 3] and [1][3] both become separate numbers.
      .replace(/\[(\d+(?:\s*[,;]\s*\d+)*)\]/g, (_, list: string) =>
        list
          .split(/[,;]/)
          .map(Number)
          .filter((n) => sources.some((s) => s.n === n))
          .map((n) => {
            if (!order.includes(n)) order.push(n);
            return `[${order.indexOf(n) + 1}]`;
          })
          .join('')
      )
      .replace(/[ \t]+([.,;:])/g, '$1')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  const text = renumber(body);
  const disagreement = conflict ? renumber(conflict) : undefined;
  const cited = order.map((n, i) => ({ ...sources.find((s) => s.n === n)!, n: i + 1 }));
  return { text, sources: cited.length > 0 ? cited : sources, disagreement, abstained: false, uncited: cited.length === 0 };
}

/** The answer with no model at all: the best passages, word for word. */
export function passagesAnswer(sources: ChatSource[]): { text: string; sources: ChatSource[] } {
  const firstNote = sources.find((s) => s.kind === 'note');
  const top = sources.filter((s) => s.kind === 'passage').slice(0, firstNote ? 2 : 3);
  const kept = [...top, ...(firstNote ? [firstNote] : [])].map((s, i) => ({ ...s, n: i + 1 }));
  return {
    text: kept.map((s) => `${clip(s.text.replace(/\s+/g, ' ').trim(), 420)} [${s.n}]`).join('\n\n'),
    sources: kept,
  };
}
