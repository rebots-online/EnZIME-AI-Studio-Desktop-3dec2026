/** One answer in the conversation: read it, correct it, keep it or discard it. */
import React, { useState } from 'react';
import { useEnzime } from '../../context/EnzimeContext';
import { editDraft, markSaved, rejectDraft } from '../conversation';
import { toChecklist } from '../evidence';
import type { ChatMessage, SavedSynthesis } from '../types';
import { CitedText, PRIMARY, QUIET, SourceList } from './parts';

function writtenBy(message: ChatMessage): string {
  if (message.engine === 'hosted') return `Written online by ${message.modelName}`;
  if (message.engine === 'on_device') return `Written on this device by ${message.modelName}`;
  return 'Quoted from your ZIMs and notes';
}

export const Draft: React.FC<{ message: ChatMessage }> = ({ message }) => {
  const { acceptSynthesis, openNote, showToast, notes } = useEnzime();
  const [editing, setEditing] = useState<string | null>(null);
  const sources = message.sources ?? [];

  if (message.state === 'rejected') return <p className="text-body-sm text-outline">Draft discarded.</p>;
  if (message.state === 'failed') return <p role="status" className="text-body-sm text-on-surface-variant">{message.notice}</p>;
  if (message.abstained) {
    return (
      <div role="status" className="flex flex-col gap-1">
        <p className="text-body-md text-on-surface">Your ZIMs and notes don't answer that.</p>
        {message.notice && <p className="text-body-sm text-on-surface-variant">{message.notice}</p>}
      </div>
    );
  }

  const accept = (form: SavedSynthesis['form']) => {
    const replaces = notes.some((n) => n.id === message.replacesNoteId) ? message.replacesNoteId : undefined;
    const noteId = acceptSynthesis(
      form === 'checklist' ? toChecklist(message.text) : message.text,
      {
        question: message.question ?? '',
        form,
        acceptedAtIso: new Date().toISOString(),
        engine: message.engine ?? 'passages',
        modelName: message.modelName,
        disagreement: message.disagreement,
        evidence: sources,
      },
      replaces
    );
    markSaved(message.id, noteId);
    showToast(replaces ? 'Your saved answer is replaced.' : form === 'checklist' ? 'Checklist saved to your notes.' : 'Saved to your notes.');
  };

  return (
    <div className="flex flex-col gap-gutter-sm">
      {message.notice && <p role="status" className="text-body-sm text-on-surface-variant">{message.notice}</p>}

      {editing === null ? (
        <p className="text-body-md text-on-surface leading-relaxed whitespace-pre-line">
          <CitedText text={message.text} sources={sources} />
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editing.trim()) editDraft(message.id, editing.trim());
            setEditing(null);
          }}
          className="flex flex-col gap-gutter-xs"
        >
          <textarea
            value={editing}
            onChange={(e) => setEditing(e.target.value)}
            rows={Math.min(14, editing.split('\n').length + 4)}
            aria-label="Correct the draft"
            autoFocus
            className="w-full p-gutter-sm rounded bg-surface-container-lowest border border-primary text-body-md text-on-surface focus:outline-none"
          />
          <div className="flex gap-gutter-xs">
            <button type="submit" className={PRIMARY}>Keep correction</button>
            <button type="button" onClick={() => setEditing(null)} className={QUIET}>Cancel</button>
          </div>
        </form>
      )}

      {message.disagreement && (
        <div className="bg-surface-container-lowest border-l-4 border-tertiary px-gutter-md py-gutter-sm">
          <p className="font-label text-label-sm text-tertiary">Your sources disagree</p>
          <p className="text-body-sm text-on-surface">
            <CitedText text={message.disagreement} sources={sources} />
          </p>
        </div>
      )}

      <SourceList sources={sources} />
      <p className="text-[12px] text-outline">{writtenBy(message)}</p>

      {message.state === 'saved' && message.savedNoteId && (
        <button type="button" onClick={() => openNote(message.savedNoteId!)} className="self-start font-label text-label-md text-primary hover:underline">
          Saved. Open the note
        </button>
      )}
      {message.state === 'draft' && editing === null && (
        <div className="flex flex-wrap gap-gutter-xs">
          <button type="button" onClick={() => accept('note')} className={PRIMARY}>
            {message.replacesNoteId ? 'Replace my saved answer' : 'Save as note'}
          </button>
          <button type="button" onClick={() => accept('checklist')} className={QUIET}>
            {message.replacesNoteId ? 'Replace with a checklist' : 'Save as checklist'}
          </button>
          <button type="button" onClick={() => setEditing(message.text)} className={QUIET}>Correct it</button>
          <button type="button" onClick={() => rejectDraft(message.id)} className={QUIET}>Discard</button>
        </div>
      )}
    </div>
  );
};
