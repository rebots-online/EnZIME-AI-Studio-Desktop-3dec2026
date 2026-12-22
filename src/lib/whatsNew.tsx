/**
 * What's New (Admin-Manual SC9), in its first, local form: release notes
 * bundled with the build, shown as a card on Home and kept as a history behind
 * a header button with an unread mark. Read and dismissed state stays on the
 * device, so it all works with no signal. Publishing from outside the build,
 * targeting and measurement come later (see CHECKLIST.md HOME-02 and HOME-04).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { APP } from '../config/app';
import { platform } from '../platform';

export interface Announcement {
  /** Stable id; a corrected text keeps the id and raises the revision. */
  id: string;
  revision: number;
  /** ISO date it was published. */
  publishedAt: string;
  title: string;
  body: string;
}

/** Newest first. Each entry states only what this build actually does. */
export const ANNOUNCEMENTS: Announcement[] = [
  ...(import.meta.env.VITE_ENABLE_SYNTHESIS_CHATBOT === 'true'
    ? [
        {
          id: 'assistant',
          revision: 1,
          publishedAt: '2026-12-22',
          title: 'Ask your ZIMs and notes',
          body:
            'Ask in your own words and get an answer from the ZIMs you installed and the notes you wrote, ' +
            'with every source one tap away. Correct it, then save it as a note or a checklist. ' +
            'If a note it rests on changes, the saved answer tells you.',
        },
      ]
    : []),
  {
    id: 'lite-first-release',
    revision: 3,
    publishedAt: '2026-12-22',
    title: `${APP.shortName}: the first release`,
    body:
      'Edit any article and save it as a new ZIM, or write a ZIM of your own. ' +
      'Search your ZIMs and your notes, and add highlights, sketches, photos and voice notes, ' +
      'all with no signal. On desktop and Android, ZIM files and the read-aloud voice sit in the shared ' +
      'folder our apps use, so nothing is downloaded twice. Your notes stay private to this app. ' +
      'Read-aloud runs on the device.',
  },
];

const STATE_KEY = 'whats_new_state_v1';
interface SeenState {
  /** id@revision the person has read. */
  read: string[];
  /** id@revision the person dismissed from Home. */
  dismissed: string[];
}
const tag = (a: Announcement) => `${a.id}@${a.revision}`;
const CHANGED = 'whats-new-changed';

export function useWhatsNew() {
  const [seen, setSeen] = useState<SeenState>({ read: [], dismissed: [] });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const load = () =>
      platform.kv
        .get<SeenState>(STATE_KEY)
        .then((s) => s && setSeen({ read: s.read ?? [], dismissed: s.dismissed ?? [] }))
        .catch(() => undefined)
        .finally(() => setLoaded(true));
    load();
    // The Home card and the header button share one state on the device.
    window.addEventListener(CHANGED, load);
    return () => window.removeEventListener(CHANGED, load);
  }, []);
  const save = useCallback((next: SeenState) => {
    setSeen(next);
    platform.kv
      .set(STATE_KEY, next)
      .then(() => window.dispatchEvent(new Event(CHANGED)))
      .catch(() => undefined);
  }, []);
  const unread = loaded ? ANNOUNCEMENTS.filter((a) => !seen.read.includes(tag(a))) : [];
  const forHome = loaded
    ? ANNOUNCEMENTS.find((a) => !seen.read.includes(tag(a)) && !seen.dismissed.includes(tag(a))) ?? null
    : null;
  const markAllRead = useCallback(
    () => save({ ...seen, read: Array.from(new Set([...seen.read, ...ANNOUNCEMENTS.map(tag)])) }),
    [save, seen]
  );
  const dismiss = useCallback(
    (a: Announcement) => save({ read: [...new Set([...seen.read, tag(a)])], dismissed: [...new Set([...seen.dismissed, tag(a)])] }),
    [save, seen]
  );
  return { unread, forHome, markAllRead, dismiss };
}

/** The Home card for the newest unread item. */
export const WhatsNewCard: React.FC = () => {
  const { forHome, dismiss } = useWhatsNew();
  if (!forHome) return null;
  return (
    <section
      aria-label="What's new"
      className="bg-surface-container-low border border-primary/50 rounded-lg px-gutter-lg py-gutter-md flex flex-wrap items-start justify-between gap-gutter-md"
    >
      <div className="flex flex-col gap-1 min-w-0 max-w-prose">
        <span className="font-label text-label-sm text-primary uppercase">What's new</span>
        <h2 className="font-title text-title-sm text-on-surface">{forHome.title}</h2>
        <p className="text-body-sm text-on-surface-variant">{forHome.body}</p>
      </div>
      <button
        type="button"
        onClick={() => dismiss(forHome)}
        className="min-h-[38px] px-gutter-md rounded bg-secondary-container text-primary border border-primary/40 font-label text-label-md font-semibold"
      >
        Got it
      </button>
    </section>
  );
};

/** The header entry: an unread mark, and the full history when opened. */
export const WhatsNewButton: React.FC = () => {
  const { unread, markAllRead } = useWhatsNew();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          markAllRead();
        }}
        aria-label={unread.length ? `What's new, ${unread.length} unread` : "What's new"}
        title="What's new"
        className="relative inline-flex items-center justify-center w-[38px] h-[38px] rounded border bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface hover:border-primary shrink-0"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          campaign
        </span>
        {unread.length > 0 && (
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="What's new"
          className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center p-gutter-lg"
          onClick={() => setOpen(false)}
        >
          <div
            className="mt-16 w-full max-w-lg bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-title text-title-md text-on-surface">What's new</h2>
            {ANNOUNCEMENTS.map((a) => (
              <article key={a.id} className="flex flex-col gap-1">
                <span className="font-mono text-mono-sm text-outline">
                  {new Date(`${a.publishedAt}T12:00:00`).toLocaleDateString(undefined, {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
                <h3 className="font-title text-title-sm text-on-surface">{a.title}</h3>
                <p className="text-body-sm text-on-surface-variant">{a.body}</p>
              </article>
            ))}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="self-end min-h-[40px] px-gutter-lg rounded bg-primary-container text-on-primary-container font-label text-label-md font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
