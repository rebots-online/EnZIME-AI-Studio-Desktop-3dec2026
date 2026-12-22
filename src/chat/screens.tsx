/**
 * The assistant's screens, for the edition that has it. In the lite build the
 * switch is false at build time, so none of them is part of the app.
 */
import React, { lazy, Suspense } from 'react';

const Panel = import.meta.env.VITE_ENABLE_SYNTHESIS_CHATBOT === 'true' ? lazy(() => import('./ui/AssistantPanel')) : null;
const Settings = import.meta.env.VITE_ENABLE_SYNTHESIS_CHATBOT === 'true' ? lazy(() => import('./ui/AssistantSettings')) : null;
const Saved = import.meta.env.VITE_ENABLE_SYNTHESIS_CHATBOT === 'true' ? lazy(() => import('./ui/SavedAnswer')) : null;

/** @param currentArticleId in the Reader: its ZIM alone is searched, this article first. Absent: every ZIM, with a choice. */
export const AssistantPanel: React.FC<{ currentArticleId?: string }> = (props) =>
  Panel ? <Suspense fallback={null}><Panel {...props} /></Suspense> : null;

export const AssistantSettings: React.FC = () =>
  Settings ? <Suspense fallback={null}><Settings /></Suspense> : null;

/** The words and evidence of an answer the reader saved. Any other edition shows the words alone. */
export const SavedAnswer: React.FC<{ noteId: string; text: string }> = ({ noteId, text }) =>
  Saved ? (
    <Suspense fallback={null}><Saved noteId={noteId} /></Suspense>
  ) : (
    <p className="text-body-sm text-on-surface whitespace-pre-line">{text}</p>
  );
