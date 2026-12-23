/**
 * A quiz on the article the reader has open. The model writes the questions
 * from the article's own passages; a question that names no passage, or has no
 * single right answer among its choices, never reaches the reader. Marking is
 * done on the device.
 */
import type { ZimArticle } from '../types/enzime';
import type { ModelMessage } from './prompt';
import type { ChatSource } from './types';

export interface QuizQuestion {
  q: string;
  options: string[];
  /** Index of the right option. */
  answer: number;
  /** The numbered passage the answer is in. */
  source: number;
  why?: string;
  /** What the reader chose. */
  picked?: number;
}

export interface Quiz {
  articleId: string;
  articleTitle: string;
  questions: QuizQuestion[];
}

/** The article's passages, numbered, as the quiz's only material. */
export function quizSources(article: ZimArticle, max: number): ChatSource[] {
  return article.blocks
    .filter((block) => (block.type === 'paragraph' || block.type === 'caution') && block.content.trim().length > 40)
    .slice(0, max)
    .map((block, i) => ({
      n: i + 1,
      kind: 'passage' as const,
      id: block.semanticAnchor,
      zimId: article.zimId,
      articleId: article.id,
      articleTitle: article.title,
      semanticAnchor: block.semanticAnchor,
      label: block.semanticLabel,
      text: block.content,
    }));
}

export function quizMessages(title: string, sources: ChatSource[], count: number, chars: number): ModelMessage[] {
  const rules = [
    'You write a short quiz that checks whether a reader understood an article.',
    'Use only the numbered passages. Every right answer must be stated in the passage you name.',
    `Write ${count} multiple-choice questions, each with 3 or 4 options and exactly one right option.`,
    'Wrong options must be clearly wrong according to the passages, not trick wording.',
    'Reply with JSON only, no other text, in this shape:',
    '{"questions":[{"q":"question","options":["a","b","c"],"answer":0,"source":1,"why":"one sentence from the passage"}]}',
    '"answer" is the position of the right option, counting from 0. "source" is the passage number.',
  ].join('\n');
  const passages = sources.map((s) => `[${s.n}] ${s.text.replace(/\s+/g, ' ').trim().slice(0, chars)}`).join('\n\n');
  return [
    { role: 'system', content: rules },
    { role: 'user', content: `Article: ${title}\n\nPassages:\n\n${passages}` },
  ];
}

const text = (value: unknown): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

/** The questions that can be marked fairly; the rest are dropped. */
export function readQuiz(raw: string, sources: ChatSource[]): QuizQuestion[] {
  const reply = raw.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '');
  const from = reply.indexOf('{');
  const to = reply.lastIndexOf('}');
  if (from < 0 || to <= from) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(reply.slice(from, to + 1));
  } catch {
    return [];
  }
  const list = (parsed as { questions?: unknown }).questions;
  if (!Array.isArray(list)) return [];
  return list.flatMap((item): QuizQuestion[] => {
    const one = (item ?? {}) as Record<string, unknown>;
    const q = text(one.q);
    const options = Array.isArray(one.options) ? one.options.map(text).filter(Boolean) : [];
    const answer = Number(one.answer);
    const source = Number(one.source);
    const distinct = new Set(options.map((o) => o.toLowerCase())).size === options.length;
    if (!q || options.length < 2 || options.length > 5 || !distinct) return [];
    if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) return [];
    if (!sources.some((s) => s.n === source)) return [];
    return [{ q, options, answer, source, why: text(one.why) || undefined }];
  });
}

export const quizScore = (quiz: Quiz): { right: number; answered: number; of: number } => ({
  right: quiz.questions.filter((q) => q.picked === q.answer).length,
  answered: quiz.questions.filter((q) => q.picked !== undefined).length,
  of: quiz.questions.length,
});
