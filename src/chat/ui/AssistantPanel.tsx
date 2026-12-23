/** Ask your ZIMs and notes: the conversation, on its own screen and inside the Reader. */
import React, { useEffect, useRef, useState } from 'react';
import { useEnzime } from '../../context/EnzimeContext';
import { useOnlineStatus } from '../../hooks/usePWAInstall';
import { ask, loadConversation, newConversation, quiz, refreshAccess, stopAnswer, useConversation } from '../conversation';
import { modelFor } from '../localModels';
import type { LoadStep } from '../onDevice';
import { Draft } from './Draft';
import { PRIMARY, QUIET } from './parts';
import { QuizCard } from './Quiz';

const mib = (bytes: number): string => `${Math.round(bytes / (1024 * 1024)).toLocaleString()} MB`;

function stepText(step: LoadStep | null): string {
  if (step?.step === 'starting') return 'Starting the assistant on this device…';
  if (step?.step === 'file') {
    return `Getting the assistant ready: ${mib(step.loaded)}${step.total ? ` of ${mib(step.total)}` : ''}`;
  }
  return 'Reading your ZIMs and notes…';
}

const AssistantPanel: React.FC<{ currentArticleId?: string }> = ({ currentArticleId }) => {
  const { archives, articles, notes, preferences, updatePreferences, entitlement, navigate } = useEnzime();
  const { loaded, messages, busy, step, access } = useConversation();
  const online = useOnlineStatus();
  const [question, setQuestion] = useState('');
  const [left, setLeft] = useState<string[]>([]);
  const lastRef = useRef<HTMLLIElement>(null);
  const engine = preferences.assistantEngine;

  useEffect(() => {
    void loadConversation();
  }, []);
  useEffect(() => {
    void refreshAccess(entitlement.appUserId);
  }, [entitlement.appUserId, online]);
  useEffect(() => {
    if (busy) lastRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [busy, messages.length]);

  const here = articles.find((a) => a.id === currentArticleId);
  const zimIds = here ? [here.zimId] : archives.map((a) => a.id).filter((id) => !left.includes(id));

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !question.trim()) return;
    void ask({
      question,
      scope: { zimIds, currentArticleId: here?.id },
      engine,
      appUserId: entitlement.appUserId,
      archives,
      articles,
      notes,
      onModelBytes: (localModelBytes) => updatePreferences({ localModelBytes }),
    });
    setQuestion('');
  };

  let standing: string;
  if (engine === 'on_device') {
    const model = access && modelFor(access.onDevice);
    standing = model ? `Answers on this device · ${model.name}` : 'The on-device assistant has not been bought on this account.';
  } else if (!online) standing = 'Offline: you get the closest passages, word for word.';
  else if (!access) standing = 'Your online credit could not be checked yet.';
  else if (!access.hosted) standing = 'Online answers are not switched on in this version. You get the closest passages.';
  else if (access.hosted.leftUsd <= 0) standing = 'No online credit left. You get the closest passages.';
  else standing = `Answers online · US$${access.hosted.leftUsd.toFixed(2)} of credit left`;

  return (
    <div className="flex flex-col gap-gutter-md">
      {!here && archives.length > 1 && (
        <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="ZIMs to search">
          {archives.map((zim) => {
            const on = !left.includes(zim.id);
            return (
              <button
                key={zim.id}
                type="button"
                aria-pressed={on}
                onClick={() => setLeft((prev) => (on ? [...prev, zim.id] : prev.filter((id) => id !== zim.id)))}
                className={`min-h-[36px] px-gutter-md rounded border font-label text-label-md ${
                  on
                    ? 'bg-secondary-container text-on-secondary-container border-primary'
                    : 'bg-surface-container text-on-surface-variant border-outline-variant'
                }`}
              >
                {zim.shortLabel}
              </button>
            );
          })}
        </div>
      )}

      {loaded && messages.length === 0 && (
        <p className="text-body-md text-on-surface-variant">
          {here
            ? `Ask about anything in ${archives.find((a) => a.id === here.zimId)?.shortLabel ?? 'this ZIM'}, opened or not, and your notes.`
            : 'Ask in your own words. Each answer shows the passages and notes it came from.'}
        </p>
      )}

      <ol className="flex flex-col gap-gutter-lg" aria-live="polite">
        {messages.map((message, i) => (
          <li key={message.id} ref={i === messages.length - 1 ? lastRef : undefined}>
            {message.role === 'person' ? (
              <p className="ml-auto w-fit max-w-[85%] bg-secondary-container text-on-secondary-container rounded-lg px-gutter-md py-gutter-sm text-body-md whitespace-pre-line">
                {message.text}
              </p>
            ) : (
              <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-md">
                {message.state === 'writing' ? (
                  <p className="text-body-md text-on-surface leading-relaxed whitespace-pre-line">
                    {message.text || <span className="text-on-surface-variant tabular-nums">{stepText(step)}</span>}
                  </p>
                ) : message.quiz ? (
                  <QuizCard message={message} />
                ) : (
                  <Draft message={message} />
                )}
                {message.pageLog && (
                  <ul className="mt-gutter-sm pt-gutter-sm border-t border-outline-variant text-[12px] text-on-surface-variant list-disc pl-5">
                    {message.pageLog.map((line, n) => (
                      <li key={n}>{line}</li>
                    ))}
                  </ul>
                )}
              </article>
            )}
          </li>
        ))}
      </ol>

      <form onSubmit={send} className="flex gap-gutter-xs items-end">
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e);
          }}
          rows={2}
          maxLength={800}
          placeholder={messages.length > 0 ? 'Ask a follow-up' : 'What do you need to know?'}
          aria-label="Your question"
          className="flex-1 min-h-[44px] p-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md placeholder:text-outline focus:border-primary focus:outline-none resize-none"
        />
        {busy ? (
          <button type="button" onClick={stopAnswer} className={QUIET}>Stop</button>
        ) : (
          <button type="submit" disabled={!question.trim() || zimIds.length === 0} className={PRIMARY}>Ask</button>
        )}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-gutter-xs text-[12px] text-on-surface-variant">
        <span>{standing}</span>
        <span className="flex gap-gutter-md">
          {here && here.blocks.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void quiz({
                  article: here,
                  engine,
                  appUserId: entitlement.appUserId,
                  onModelBytes: (localModelBytes) => updatePreferences({ localModelBytes }),
                })
              }
              className="text-primary hover:underline min-h-[28px] disabled:opacity-50"
            >
              Quiz me on this article
            </button>
          )}
          <button type="button" onClick={() => navigate('S01')} className="text-primary hover:underline min-h-[28px]">
            Assistant settings
          </button>
          {messages.length > 0 && (
            <button type="button" onClick={newConversation} className="text-primary hover:underline min-h-[28px]">
              New conversation
            </button>
          )}
        </span>
      </div>
    </div>
  );
};

export default AssistantPanel;
