/**
 * An answer the reader saved, inside its note card. The accepted words never
 * change by themselves: when a note they rest on changes, this says so and the
 * reader chooses.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useEnzime } from '../../context/EnzimeContext';
import { ask, loadConversation, useConversation } from '../conversation';
import { changedEvidence, readChecklist, reviewed, writeChecklist } from '../evidence';
import { CitedText, PRIMARY, QUIET, SourceList } from './parts';

const SavedAnswer: React.FC<{ noteId: string }> = ({ noteId }) => {
  const { notes, updateNoteContent, archives, articles, preferences, updatePreferences, entitlement, navigate } = useEnzime();
  const { busy } = useConversation();
  const [editing, setEditing] = useState<string | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const note = notes.find((n) => n.id === noteId);
  const saved = note?.synthesis;
  const changed = useMemo(() => (saved ? changedEvidence(saved, notes) : []), [saved, notes]);

  useEffect(() => {
    void loadConversation();
  }, []);

  if (!note || !saved) return null;

  const writeAgain = () => {
    void ask({
      question: saved.question,
      scope: { zimIds: archives.map((a) => a.id) },
      engine: preferences.assistantEngine,
      appUserId: entitlement.appUserId,
      archives,
      articles,
      notes,
      again: { noteId, evidence: saved.evidence },
      onModelBytes: (localModelBytes) => updatePreferences({ localModelBytes }),
    });
    navigate('O01');
  };

  return (
    <div className="flex flex-col gap-gutter-sm">
      {changed.length > 0 && (
        <section className="bg-surface-container-lowest border-l-4 border-tertiary px-gutter-md py-gutter-sm flex flex-col gap-gutter-sm">
          <p className="font-label text-label-md text-tertiary">
            {changed.length === 1 ? 'A note this answer rests on has changed' : `${changed.length} notes this answer rests on have changed`}
          </p>
          {changed.map(({ source, now }) => (
            <dl key={source.id} className="text-body-sm text-on-surface grid grid-cols-[auto_1fr] gap-x-gutter-sm gap-y-0.5">
              <dt className="text-outline">Then</dt>
              <dd className="whitespace-pre-line">{source.text}</dd>
              <dt className="text-outline">Now</dt>
              <dd className="whitespace-pre-line">{now ?? 'The note was deleted.'}</dd>
            </dl>
          ))}
          <div className="flex flex-wrap gap-gutter-xs">
            <button type="button" disabled={busy} onClick={writeAgain} className={PRIMARY}>Write it again</button>
            <button type="button" onClick={() => updateNoteContent(noteId, { synthesis: reviewed(saved, notes) })} className={QUIET}>
              Keep my answer
            </button>
          </div>
        </section>
      )}

      {editing !== null ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editing.trim()) updateNoteContent(noteId, { htmlContent: editing.trim() });
            setEditing(null);
          }}
          className="flex flex-col gap-gutter-xs"
        >
          <textarea
            value={editing}
            onChange={(e) => setEditing(e.target.value)}
            rows={Math.min(14, editing.split('\n').length + 3)}
            aria-label={`Your answer to: ${saved.question}`}
            autoFocus
            className="w-full p-gutter-sm rounded bg-surface-container border border-primary text-body-sm text-on-surface focus:outline-none"
          />
          <div className="flex gap-gutter-xs">
            <button type="submit" className={PRIMARY}>Save</button>
            <button type="button" onClick={() => setEditing(null)} className={QUIET}>Cancel</button>
          </div>
        </form>
      ) : saved.form === 'checklist' ? (
        <ul className="flex flex-col gap-1">
          {readChecklist(note.htmlContent).map((item, i, all) => (
            <li key={i} className="flex items-start gap-gutter-xs text-body-sm text-on-surface">
              <input
                id={`${noteId}-${i}`}
                type="checkbox"
                checked={item.done}
                onChange={() =>
                  updateNoteContent(noteId, {
                    htmlContent: writeChecklist(all.map((other, at) => (at === i ? { ...other, done: !other.done } : other))),
                  })
                }
                className="mt-0.5 w-5 h-5 shrink-0 accent-primary"
              />
              <span className={item.done ? 'line-through text-outline' : ''}>
                <CitedText text={item.text} sources={saved.evidence} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body-sm text-on-surface leading-relaxed whitespace-pre-line">
          <CitedText text={note.htmlContent} sources={saved.evidence} />
        </p>
      )}

      {saved.disagreement && (
        <p className="text-body-sm text-tertiary">
          Your sources disagree: <CitedText text={saved.disagreement} sources={saved.evidence} />
        </p>
      )}

      {editing === null && (
        <div className="flex flex-wrap gap-gutter-md font-label text-label-sm text-primary">
          <button type="button" onClick={() => setEditing(note.htmlContent)} className="hover:underline min-h-[28px]">Edit</button>
          <button type="button" aria-expanded={sourcesOpen} onClick={() => setSourcesOpen((v) => !v)} className="hover:underline min-h-[28px]">
            {sourcesOpen ? 'Hide sources' : `${saved.evidence.length} ${saved.evidence.length === 1 ? 'source' : 'sources'}`}
          </button>
        </div>
      )}
      {sourcesOpen && <SourceList sources={saved.evidence} />}
    </div>
  );
};

export default SavedAnswer;
