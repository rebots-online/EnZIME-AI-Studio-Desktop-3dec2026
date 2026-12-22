/** Small pieces the assistant's screens share. */
import React from 'react';
import { useEnzime } from '../../context/EnzimeContext';
import type { ChatSource } from '../types';

export const BUTTON =
  'inline-flex items-center justify-center gap-1 min-h-[40px] px-gutter-md rounded border font-label text-label-md disabled:opacity-50';
export const PRIMARY = `${BUTTON} bg-primary-container text-on-primary-container border-transparent hover:bg-primary font-semibold`;
export const QUIET = `${BUTTON} bg-surface-container text-on-surface border-outline-variant hover:border-primary`;

const kindOf = (source: ChatSource): string => (source.kind === 'note' ? 'Your note' : 'From a ZIM');

/** Text whose [1] marks open the source they name. */
export const CitedText: React.FC<{ text: string; sources: ChatSource[] }> = ({ text, sources }) => {
  const { openSource } = useEnzime();
  return (
    <>
      {text.split(/(\[\d+\])/).map((part, i) => {
        const source = /^\[\d+\]$/.test(part) ? sources.find((s) => s.n === Number(part.slice(1, -1))) : undefined;
        if (!source) return <React.Fragment key={i}>{part}</React.Fragment>;
        return (
          <button
            key={i}
            type="button"
            onClick={() => openSource(source)}
            aria-label={`Source ${source.n}: ${kindOf(source)}, ${source.articleTitle}`}
            className="mx-0.5 min-w-[24px] min-h-[24px] px-1 rounded-sm font-mono text-mono-sm text-primary bg-secondary-container hover:underline"
          >
            {source.n}
          </button>
        );
      })}
    </>
  );
};

/** The sources, each one tap from the place it came from. */
export const SourceList: React.FC<{ sources: ChatSource[] }> = ({ sources }) => {
  const { openSource, archives } = useEnzime();
  return (
    <ol className="flex flex-col gap-1.5">
      {sources.map((source) => (
        <li key={`${source.n}-${source.id}`}>
          <button
            type="button"
            onClick={() => openSource(source)}
            className="w-full text-left bg-surface-container-lowest border border-outline-variant hover:border-primary rounded px-gutter-sm py-1.5 flex flex-col gap-0.5"
          >
            <span className="flex flex-wrap items-baseline gap-x-2 text-body-sm text-on-surface">
              <span className="font-mono text-mono-sm text-primary">{source.n}</span>
              <span className="font-medium">{source.articleTitle}</span>
              <span className={`font-mono text-mono-sm ${source.kind === 'note' ? 'text-tertiary' : 'text-outline'}`}>
                {source.kind === 'note'
                  ? kindOf(source)
                  : (archives.find((a) => a.id === source.zimId)?.shortLabel ?? kindOf(source))}
              </span>
            </span>
            <span className="text-[12px] text-on-surface-variant line-clamp-2">{source.text}</span>
          </button>
        </li>
      ))}
    </ol>
  );
};
