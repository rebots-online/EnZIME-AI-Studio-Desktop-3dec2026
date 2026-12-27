import { ZimSearchBar } from '../components/ZimSearchBar';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AssistantPanel, SavedAnswer } from '../chat/screens';
import { useEnzime } from '../context/EnzimeContext';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { platform } from '../platform';
import ZimEditor from '../components/ZimEditor';
import Pictorial from '../components/Pictorial';
import { tokenizeForKaraoke, useReadAloudKaraoke } from '../hooks/useReadAloudKaraoke';
import { KOKORO_VOICES } from '../lib/kokoroClient';
import {
  AnchoredNote,
  ArticleBlock,
  HighlightColorId,
  NoteCaptureKind,
} from '../types/enzime';

/** Reads a theme colour so the sketch pad matches whatever theme is worn. */
function themeColor(variable: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value || fallback;
}

const HIGHLIGHT_COLORS: Array<{ id: HighlightColorId; label: string; swatch: string }> = [
  { id: 'yellow', label: 'Yellow marker', swatch: '#FACC15' },
  { id: 'teal', label: 'Cyan marker', swatch: '#34E0D4' },
  { id: 'amber', label: 'Amber marker', swatch: '#F59E0B' },
  { id: 'rose', label: 'Rose marker', swatch: '#FB7185' },
];

const MiniSketchPad: React.FC<{
  initialDataUrl?: string;
  onSave: (dataUrl: string) => void;
}> = ({ initialDataUrl, onSave }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = themeColor('--color-surface-container-lowest', '#090B13');
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (initialDataUrl) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0);
      img.src = initialDataUrl;
    } else {
      ctx.strokeStyle = themeColor('--color-outline-variant', '#1E2438');
      ctx.lineWidth = 1;
      for (let x = 24; x < canvas.width; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 24; y < canvas.height; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }
    }
  }, [initialDataUrl]);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  return (
    <div className="flex flex-col gap-gutter-xs mt-1">
      <canvas
        ref={canvasRef}
        width={420}
        height={110}
        onPointerDown={(e) => {
          drawingRef.current = true;
          const ctx = e.currentTarget.getContext('2d');
          if (!ctx) return;
          const { x, y } = getPos(e);
          ctx.strokeStyle = themeColor('--color-primary', '#5EFDF0');
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x, y);
        }}
        onPointerMove={(e) => {
          if (!drawingRef.current) return;
          const ctx = e.currentTarget.getContext('2d');
          if (!ctx) return;
          const { x, y } = getPos(e);
          ctx.lineTo(x, y);
          ctx.stroke();
        }}
        onPointerUp={(e) => {
          drawingRef.current = false;
          onSave(e.currentTarget.toDataURL('image/png'));
        }}
        onPointerLeave={() => {
          drawingRef.current = false;
        }}
        className="w-full h-[110px] rounded border border-outline-variant touch-none cursor-crosshair"
      />
      <div className="flex items-center justify-between text-mono-sm font-mono text-outline">
        <span>Saved on this device as you draw</span>
        <button
          type="button"
          onClick={() => {
            const c = canvasRef.current;
            if (!c) return;
            const ctx = c.getContext('2d');
            if (!ctx) return;
            ctx.fillStyle = themeColor('--color-surface-container-lowest', '#090B13');
            ctx.fillRect(0, 0, c.width, c.height);
            onSave('');
          }}
          className="text-secondary hover:text-primary"
        >
          Clear sketch
        </button>
      </div>
    </div>
  );
};

const VoiceRecorderWidget: React.FC<{
  voiceDataUrl?: string;
  onSave: (dataUrl: string, duration: string) => void;
}> = ({ voiceDataUrl, onSave }) => {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef<(() => Promise<Blob>) | null>(null);
  const startMsRef = useRef<number>(0);

  const toggleRecording = async () => {
    setError(null);
    if (recording && stopRef.current) {
      const stop = stopRef.current;
      stopRef.current = null;
      setRecording(false);
      const blob = await stop();
      const secs = Math.max(1, Math.round((Date.now() - startMsRef.current) / 1000));
      const dur = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') onSave(reader.result, dur);
      };
      reader.readAsDataURL(blob);
      return;
    }
    const started = await platform.capture.startVoiceRecording();
    if (!started.ok) {
      setError(started.error);
      return;
    }
    stopRef.current = started.value.stop;
    startMsRef.current = Date.now();
    setRecording(true);
  };

  return (
    <div className="flex flex-col gap-gutter-xs mt-1 bg-surface-container-lowest border border-outline-variant rounded p-gutter-sm">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={toggleRecording}
          className={`inline-flex items-center gap-1 min-h-[34px] px-gutter-md rounded font-label text-label-sm font-semibold ${
            recording
              ? 'bg-error-container text-on-error-container'
              : 'bg-secondary-container text-primary border border-outline-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            {recording ? 'stop_circle' : 'mic'}
          </span>
          <span>
            {recording ? 'Stop and save' : voiceDataUrl ? 'Record again' : 'Record'}
          </span>
        </button>
        {recording && <span className="font-mono text-mono-sm text-tertiary">Recording...</span>}
      </div>
      {error && <span className="font-mono text-mono-sm text-tertiary">{error}</span>}
      {voiceDataUrl && <audio controls src={voiceDataUrl} className="w-full h-8" />}
    </div>
  );
};

interface PendingSelection {
  text: string;
  block: ArticleBlock;
  x: number;
  y: number;
  mode: 'floating' | 'context';
}

function renderKaraokeContent(
  text: string,
  activeWordIndex: number,
  glowEnabled: boolean,
  onJumpToWord: (wordIdx: number) => void
): React.ReactNode {
  const tokens = tokenizeForKaraoke(text);
  return tokens.map((tok, i) => {
    if (!tok.isWord) return <React.Fragment key={`ws-${i}`}>{tok.text}</React.Fragment>;
    const isCurrent = tok.wordIdx === activeWordIndex;
    const isSpoken = tok.wordIdx < activeWordIndex;
    return (
      <span
        key={`kw-${tok.wordIdx}`}
        data-karaoke-active={isCurrent ? 'true' : undefined}
        onClick={(e) => {
          e.stopPropagation();
          onJumpToWord(tok.wordIdx);
        }}
        title="Read from this word"
        className={`karaoke-word cursor-pointer ${
          isCurrent
            ? glowEnabled
              ? 'karaoke-word-active'
              : 'karaoke-word-active-subtle'
            : isSpoken
            ? 'karaoke-word-spoken'
            : ''
        }`}
      >
        {tok.text}
      </span>
    );
  });
}

/**
 * Splits a block's plain text into segments with hand-drawn marker-pen highlights
 * for any anchored notes attached to exact phrases inside that block.
 */
function renderHighlightedContent(
  text: string,
  blockNotes: AnchoredNote[],
  activeNoteId: string | null,
  onSelectNote: (noteId: string) => void
): React.ReactNode {
  const quoteNotes = blockNotes.filter((n) => n.quoteText && n.quoteText.trim().length > 0);
  if (quoteNotes.length === 0) return text;

  type MatchSpan = { start: number; end: number; note: AnchoredNote };
  const matches: MatchSpan[] = [];
  const lowerText = text.toLowerCase();

  for (const note of quoteNotes) {
    const q = note.quoteText!.trim();
    const idx = lowerText.indexOf(q.toLowerCase());
    if (idx !== -1) {
      matches.push({ start: idx, end: idx + q.length, note });
    }
  }

  if (matches.length === 0) return text;

  matches.sort((a, b) => a.start - b.start);
  const nonOverlapping: MatchSpan[] = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start >= cursor) {
      nonOverlapping.push(m);
      cursor = m.end;
    }
  }

  const parts: React.ReactNode[] = [];
  let pos = 0;
  for (const m of nonOverlapping) {
    if (m.start > pos) {
      parts.push(<React.Fragment key={`t-${pos}`}>{text.slice(pos, m.start)}</React.Fragment>);
    }
    const color = m.note.highlightColor || 'yellow';
    const isActive = activeNoteId === m.note.id;
    parts.push(
      <mark
        key={`m-${m.note.id}-${m.start}`}
        data-highlight-note-id={m.note.id}
        onClick={(e) => {
          const sel = window.getSelection();
          if (sel && !sel.isCollapsed) return;
          e.stopPropagation();
          onSelectNote(m.note.id);
        }}
        title="Go to this note"
        className={`marker-highlight marker-highlight-${color} ${
          isActive ? 'marker-highlight-active' : ''
        }`}
      >
        {text.slice(m.start, m.end)}
      </mark>
    );
    pos = m.end;
  }
  if (pos < text.length) {
    parts.push(<React.Fragment key={`t-end-${pos}`}>{text.slice(pos)}</React.Fragment>);
  }
  return parts;
}

export const ReaderView: React.FC = () => {
  const {
    navigate,
    archives,
    articles,
    notes,
    bookmarkedArticleIds,
    activeArticleId,
    activeZimId,
    readerStartZimId,
    historyArticleIds,
    setActiveArticleId,
    setActiveZimId,
    pendingScrollAnchor,
    clearPendingScrollAnchor,
    pendingFocusNoteId,
    clearPendingFocusNoteId,
    toggleBookmark,
    addOrFocusNote,
    updateNoteContent,
    deleteNote,
    chatbotEnabled,
    preferences,
    updatePreferences,
    entitlement,
    isProActive,
    richTasteTestUsed,
    openUpgradeModal,
    purchasesAvailable,
    showToast,
    saveEditedZim,
    canUseCapability,
  } = useEnzime();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorSaving, setEditorSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  const isOnline = useOnlineStatus();

  const currentArticleIndex = Math.max(
    0,
    articles.findIndex((a) => a.id === activeArticleId)
  );
  const article = articles[currentArticleIndex] ?? articles[0];
  const currentArchive = archives.find((z) => z.id === article?.zimId) ?? archives[0];
  // A ZIM's own main page is where its reader starts: it carries the search bar and its links.
  const isMainPage = Boolean(article && currentArchive?.mainArticleId === article.id);
  const mainLinks = isMainPage ? article?.links ?? [] : [];
  const mainLinkTitles = new Set(mainLinks.map((l) => l.title));
  const mainLinkGroups = new Set(mainLinks.map((l) => l.group).filter(Boolean));
  // The drop-down lists this ZIM's articles only, and only when the list is short enough to scan.
  const zimArticles = articles.filter((a) => a.zimId === article?.zimId);
  const SHORT_LIST = 150;
  // A list is offered only when it is short and every article in it is held here: a part of a
  // longer list would look complete.
  const listsWhole = (zim: typeof currentArchive | undefined, held: number) => {
    const all = zim?.readableArticleCount ?? zim?.articleCount ?? 0;
    if (Math.max(held, all) > SHORT_LIST) return false;
    if (zim?.readableArticleCount !== undefined) return held >= zim.readableArticleCount;
    // No count of readable articles. A ZIM the shell keeps hands over one page at a time, so what
    // is held is a part unless it reaches the count of all entries. A ZIM saved here before that
    // count existed was read in whole, and its entry count includes entries that are not articles,
    // unless it was a large file read as a sample, which stops at 120 articles or more.
    return zim?.keptBy === 'shell' ? held >= all : held < 120;
  };
  const linkButtons = (items: typeof mainLinks) =>
    items.length === 0 ? null : (
      <ul className="flex flex-col gap-1.5 list-none p-0 m-0">
        {items.map((l) => (
          <li key={l.articleId}>
            <button
              type="button"
              onClick={() => navigate('R05', { zimId: article.zimId, articleId: l.articleId })}
              className="w-full flex items-center justify-between gap-gutter-sm min-h-[44px] px-gutter-md rounded-lg bg-surface-container border border-outline-variant hover:border-primary text-left text-body-md text-on-surface"
            >
              <span className="min-w-0">{l.title}</span>
              <span className="material-symbols-outlined text-[18px] text-primary shrink-0" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  const isBookmarked = article ? bookmarkedArticleIds.includes(article.id) : false;

  const [activeMarkerColor, setActiveMarkerColor] = useState<HighlightColorId>('yellow');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(null);
  const [highlightedAnchor, setHighlightedAnchor] = useState<string | null>(null);
  const [readAloudOpen, setReadAloudOpen] = useState(false);
  const [karaokeBeam, setKaraokeBeam] = useState<{
    visible: boolean;
    x: number;
    y: number;
    w: number;
  }>({ visible: false, x: 0, y: 0, w: 0 });

  const mainRef = useRef<HTMLDivElement>(null);
  const readingCanvasRef = useRef<HTMLDivElement>(null);
  const tetherBaseRef = useRef<SVGPathElement>(null);
  const tetherBeamRef = useRef<SVGPathElement>(null);
  const dotStartRef = useRef<SVGCircleElement>(null);
  const dotEndRef = useRef<SVGCircleElement>(null);
  const noteEditorRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Built-in Kokoro-82M Neural Read-Aloud Engine + Karaoke Glowing Moving Marker
  const ttsKokoroVoice = preferences.ttsKokoroVoice || 'af_heart';
  const ttsRate = preferences.ttsRate ?? 1.0;
  const ttsVolume = preferences.ttsVolume ?? 1.0;
  const ttsContinuous = preferences.ttsContinuous ?? true;
  const ttsKaraokeGlow = preferences.ttsKaraokeGlow ?? true;
  const ttsAutoScroll = preferences.ttsAutoScroll ?? true;
  const autoPlayNextArticleRef = useRef(false);

  const handleContinuousArticleFinished = useCallback(() => {
    if (!article || articles.length <= 1) {
      showToast('End of the article.');
      return;
    }
    const nextIdx = currentArticleIndex + 1;
    if (nextIdx >= articles.length) {
      showToast('End of your library.');
      return;
    }
    const nextArt = articles[nextIdx];
    autoPlayNextArticleRef.current = true;
    setReadAloudOpen(true);
    navigate('R05', { zimId: nextArt.zimId, articleId: nextArt.id });
    setPendingSelection(null);
    showToast(`Reading on: ${nextArt.title}`);
  }, [article, articles, currentArticleIndex, navigate, showToast]);

  // The start page shows no article and no playback controls, so nothing is read aloud behind it.
  const onStartPage = Boolean(readerStartZimId && archives.some((z) => z.id === readerStartZimId));
  const tts = useReadAloudKaraoke({
    articleId: onStartPage ? '' : article?.id ?? '',
    blocks: onStartPage ? [] : article?.blocks ?? [],
    kokoroVoice: ttsKokoroVoice,
    rate: ttsRate,
    volume: ttsVolume,
    continuous: ttsContinuous,
    onArticleFinished: handleContinuousArticleFinished,
  });

  // Seamless continuous read-aloud handoff when advancing to the next article
  useEffect(() => {
    if (!autoPlayNextArticleRef.current || !article?.id) return;
    autoPlayNextArticleRef.current = false;
    const timer = window.setTimeout(() => {
      tts.startFromBlock(0, 0);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [article?.id, tts.startFromBlock]);

  // Glide the glowing moving marker beam beneath the actively spoken word + auto-scroll
  useLayoutEffect(() => {
    const canvas = readingCanvasRef.current;
    if (!canvas || (!tts.isPlaying && !tts.isPaused) || tts.activeBlockIndex < 0) {
      setKaraokeBeam((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const activeWordEl = canvas.querySelector('[data-karaoke-active="true"]') as HTMLElement | null;
    if (!activeWordEl) {
      setKaraokeBeam((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const canvasRect = canvas.getBoundingClientRect();
    const wordRect = activeWordEl.getBoundingClientRect();
    setKaraokeBeam({
      visible: true,
      x: wordRect.left - canvasRect.left,
      y: wordRect.bottom - canvasRect.top + 2,
      w: Math.max(18, wordRect.width),
    });

    if (ttsAutoScroll && tts.isPlaying) {
      const vh = window.innerHeight || 800;
      if (wordRect.top < 110 || wordRect.bottom > vh - 110) {
        activeWordEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [tts.isPlaying, tts.isPaused, tts.activeBlockIndex, tts.activeWordIndex, ttsAutoScroll, preferences.readerFontSizePx]);

  // Match notes anchored to this article OR relocated via fingerprint after a DynDon resize
  const articleNotes = useMemo(() => {
    if (!article) return [];
    const blockAnchors = new Set(article.blocks.map((b) => b.semanticAnchor));
    const blockFps = new Set(article.blocks.map((b) => b.anchorFingerprint).filter(Boolean));
    return notes.filter(
      (n) =>
        n.articleId === article.id ||
        blockAnchors.has(n.semanticAnchor) ||
        (n.anchorFingerprint && blockFps.has(n.anchorFingerprint))
    );
  }, [notes, article]);

  const activeNote = useMemo(() => {
    if (selectedNoteId) {
      const found = articleNotes.find((n) => n.id === selectedNoteId);
      if (found) return found;
    }
    return articleNotes[0] ?? null;
  }, [articleNotes, selectedNoteId]);

  // Dismiss floating/context menu on Escape or click outside
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingSelection(null);
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-selection-popover="true"]')) return;
      setPendingSelection(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, []);

  // Deterministic passage scroll-into-view when jumping from NotesView
  useEffect(() => {
    // An article the shell is still handing over has no passages yet; wait for them.
    if (!pendingScrollAnchor || !mainRef.current || !article?.blocks.length) return;
    const escaped = pendingScrollAnchor.replace(/"/g, '\\"');
    const el = mainRef.current.querySelector(
      `[data-semantic-anchor="${escaped}"]`
    ) as HTMLElement | null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedAnchor(pendingScrollAnchor);
      const timer = window.setTimeout(() => setHighlightedAnchor(null), 3200);
      clearPendingScrollAnchor();
      return () => window.clearTimeout(timer);
    }
    clearPendingScrollAnchor();
  }, [pendingScrollAnchor, article?.id, article?.blocks.length, clearPendingScrollAnchor]);

  // Focus specific note card when jumping from NotesView
  useEffect(() => {
    if (!pendingFocusNoteId || !article?.blocks.length) return;
    setSelectedNoteId(pendingFocusNoteId);
    const el = noteEditorRefs.current[pendingFocusNoteId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
    }
    clearPendingFocusNoteId();
  }, [pendingFocusNoteId, notes, article?.id, article?.blocks.length, clearPendingFocusNoteId]);

  // Animated SVG Bezier Tether Arrow connecting the hand-drawn highlight to its anchored Margin Note
  const updateTether = useCallback(() => {
    const mainEl = mainRef.current;
    if (!mainEl || !activeNote || !tetherBaseRef.current || !tetherBeamRef.current) {
      if (tetherBaseRef.current) tetherBaseRef.current.setAttribute('d', '');
      if (tetherBeamRef.current) tetherBeamRef.current.setAttribute('d', '');
      return;
    }

    const escapedNoteId = activeNote.id.replace(/"/g, '\\"');
    const escapedAnchor = activeNote.semanticAnchor.replace(/"/g, '\\"');

    const sourceEl =
      (mainEl.querySelector(`[data-highlight-note-id="${escapedNoteId}"]`) as HTMLElement | null) ||
      (mainEl.querySelector(`[data-semantic-anchor="${escapedAnchor}"]`) as HTMLElement | null);

    const targetEl = mainEl.querySelector(
      `[data-margin-note-id="${escapedNoteId}"]`
    ) as HTMLElement | null;

    if (!sourceEl || !targetEl) {
      tetherBaseRef.current.setAttribute('d', '');
      tetherBeamRef.current.setAttribute('d', '');
      return;
    }

    const mRect = mainEl.getBoundingClientRect();
    const sRect = sourceEl.getBoundingClientRect();
    const tRect = targetEl.getBoundingClientRect();

    // Only draw horizontal tether on desktop two-column layout
    if (tRect.left <= sRect.right - 20) {
      tetherBaseRef.current.setAttribute('d', '');
      tetherBeamRef.current.setAttribute('d', '');
      return;
    }

    const x1 = Math.round(sRect.right - mRect.left + 6);
    const y1 = Math.round(sRect.top + Math.min(sRect.height / 2, 24) - mRect.top);
    const x2 = Math.round(tRect.left - mRect.left - 10);
    const y2 = Math.round(tRect.top + Math.min(tRect.height / 2, 34) - mRect.top);
    const cx = Math.round((x1 + x2) / 2);
    const d = `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`;

    tetherBaseRef.current.setAttribute('d', d);
    tetherBeamRef.current.setAttribute('d', d);
    if (dotStartRef.current) {
      dotStartRef.current.setAttribute('cx', String(x1));
      dotStartRef.current.setAttribute('cy', String(y1));
    }
    if (dotEndRef.current) {
      dotEndRef.current.setAttribute('cx', String(x2));
      dotEndRef.current.setAttribute('cy', String(y2));
    }
  }, [activeNote]);

  useLayoutEffect(() => {
    const raf = requestAnimationFrame(updateTether);
    window.addEventListener('resize', updateTether);
    window.addEventListener('scroll', updateTether, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateTether);
      window.removeEventListener('scroll', updateTether);
    };
  }, [updateTether, articleNotes, preferences.readerFontSizePx, article?.id]);

  const startArchive = readerStartZimId ? archives.find((z) => z.id === readerStartZimId) : undefined;
  if (startArchive) {
    const listed = articles.filter((a) => a.zimId === startArchive.id);
    const lastReadId = historyArticleIds.find((id) => listed.some((a) => a.id === id));
    const lastRead = listed.find((a) => a.id === lastReadId);
    const subjects = [...new Set(listed.map((a) => a.domain))];
    return (
      <div className="px-gutter-md md:px-gutter-lg lg:px-gutter-xl py-gutter-lg lg:py-section max-w-[820px] w-full mx-auto flex flex-col gap-gutter-lg">
        <header className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-primary uppercase">Start here</span>
          <h1 className="font-editorial text-headline-lg-mobile lg:text-editorial-lg text-on-surface text-balance">
            {startArchive.title}
          </h1>
          <p className="text-body-md text-on-surface-variant">{startArchive.description}</p>
        </header>
        <ZimSearchBar key={startArchive.id} zimId={startArchive.id} zimTitle={startArchive.title} />
        {lastRead && (
          <button
            type="button"
            onClick={() => navigate('R05', { zimId: startArchive.id, articleId: lastRead.id })}
            className="flex items-center justify-between gap-gutter-sm min-h-[48px] px-gutter-md rounded-lg bg-surface-container border border-outline-variant hover:border-primary text-left"
          >
            <span className="min-w-0">
              <span className="block font-label text-label-sm text-primary">Carry on reading</span>
              <span className="block text-body-md text-on-surface">{lastRead.title}</span>
            </span>
            <span className="material-symbols-outlined text-primary" aria-hidden="true">arrow_forward</span>
          </button>
        )}
        {listed.length === 0 ? (
          <p className="text-body-md text-on-surface-variant">
            This ZIM names no first page. Search for an article to begin.
          </p>
        ) : !listsWhole(startArchive, listed.length) ? (
          <p className="text-body-md text-on-surface-variant">
            This ZIM names no first page and is too large to list. Search for an article to begin.
          </p>
        ) : (
          subjects.map((subject) => (
            <section key={subject} className="flex flex-col gap-gutter-sm">
              <h2 className="font-title text-title-md text-on-surface">{subject}</h2>
              <ul className="flex flex-col gap-1.5 list-none p-0 m-0">
                {listed
                  .filter((a) => a.domain === subject)
                  .map((a) => (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => navigate('R05', { zimId: startArchive.id, articleId: a.id })}
                        className="w-full flex items-center justify-between gap-gutter-sm min-h-[44px] px-gutter-md rounded-lg bg-surface-container border border-outline-variant hover:border-primary text-left text-body-md text-on-surface"
                      >
                        <span className="min-w-0">{a.title}</span>
                        <span className="material-symbols-outlined text-[18px] text-primary shrink-0" aria-hidden="true">
                          arrow_forward
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          ))
        )}
      </div>
    );
  }

  if (!article) {
    return (
      <div className="px-gutter-lg py-section max-w-[1200px] mx-auto text-center flex flex-col items-center gap-gutter-md">
        <h1 className="font-headline text-headline-md text-on-surface">No ZIM open</h1>
        <p className="text-body-md text-on-surface-variant">
          Get an offline ZIM, or open one you have downloaded, and it opens here.
        </p>
        <button
          type="button"
          onClick={() => navigate('R02')}
          className="min-h-[44px] px-gutter-xl rounded bg-primary-container text-on-primary-container font-label text-label-lg font-semibold"
        >
          Get offline ZIMs
        </button>
      </div>
    );
  }

  // Capture text selection cleanly on mouseup WITHOUT clearing or stealing focus!
  const handleBlockMouseUp = (block: ArticleBlock) => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 2) return;

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const x = Math.max(180, Math.min(window.innerWidth - 180, rect.left + rect.width / 2));
    const y = Math.max(76, rect.top - 12);

    setPendingSelection({
      text,
      block,
      x,
      y,
      mode: 'floating',
    });
  };

  // Native-feeling right-click context menu on selected text or any passage
  const handleBlockContextMenu = (e: React.MouseEvent, block: ArticleBlock) => {
    e.preventDefault();
    const sel = window.getSelection();
    const selectedText = sel && !sel.isCollapsed ? sel.toString().trim() : '';
    const fallbackText =
      selectedText.length >= 2
        ? selectedText
        : block.content.slice(0, 64).trim();

    const x = Math.max(16, Math.min(window.innerWidth - 250, e.clientX));
    const y = Math.max(64, Math.min(window.innerHeight - 280, e.clientY));

    setPendingSelection({
      text: fallbackText,
      block,
      x,
      y,
      mode: 'context',
    });
  };

  const createAnchoredItem = (
    block: ArticleBlock,
    kind: NoteCaptureKind,
    quoteText?: string,
    color: HighlightColorId = activeMarkerColor,
    highlightOnly = false
  ) => {
    const noteId = addOrFocusNote({
      articleId: article.id,
      semanticAnchor: block.semanticAnchor,
      semanticLabel: block.semanticLabel,
      anchorFingerprint: block.anchorFingerprint,
      quoteText: quoteText?.trim() || undefined,
      highlightColor: color,
      kind,
      badges: highlightOnly ? ['Highlight'] : undefined,
      htmlContent: highlightOnly
        ? quoteText
          ? `Highlighted: "${quoteText}"`
          : 'Highlighted passage'
        : undefined,
    });

    setPendingSelection(null);
    window.getSelection()?.removeAllRanges();

    if (noteId) {
      setSelectedNoteId(noteId);
      if (!highlightOnly && kind === 'type') {
        requestAnimationFrame(() => {
          const el = noteEditorRefs.current[noteId];
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.focus();
          }
        });
      } else {
        showToast(
          highlightOnly
            ? 'Highlighted'
            : kind === 'voice'
            ? 'Voice note added. Tap Record beside it.'
            : kind === 'draw'
            ? 'Sketch added to this passage'
            : 'Photo spot added to this passage'
        );
      }
    }
  };

  const handlePhotoUpload = (noteId: string, file: File) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        updateNoteContent(noteId, { photoDataUrl: reader.result });
        showToast('Photo added to your note');
      }
    };
    reader.readAsDataURL(file);
  };

  const goPrevArticle = () => {
    const prevIdx = (currentArticleIndex - 1 + articles.length) % articles.length;
    const prevArt = articles[prevIdx];
    navigate('R05', { zimId: prevArt.zimId, articleId: prevArt.id });
    setPendingSelection(null);
  };

  const goNextArticle = () => {
    const nextIdx = (currentArticleIndex + 1) % articles.length;
    const nextArt = articles[nextIdx];
    navigate('R05', { zimId: nextArt.zimId, articleId: nextArt.id });
    setPendingSelection(null);
  };

  return (
    <div
      ref={mainRef}
      id="reader-main"
      className="relative px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start"
    >
      {/* Animated SVG Bezier Tether Arrow from Highlighted Passage -> Active Note Card */}
      {activeNote && (
        <svg
          id="citation-tether-svg"
          className="hidden lg:block pointer-events-none absolute inset-0 w-full h-full z-10 overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <filter id="tether-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <marker
              id="tether-arrowhead"
              markerWidth="10"
              markerHeight="8"
              refX="8"
              refY="4"
              orient="auto"
            >
              <polygon points="0 0, 10 4, 0 8" fill="var(--color-primary)" />
            </marker>
          </defs>
          <path
            ref={tetherBaseRef}
            d=""
            fill="none"
            stroke="var(--color-primary)"
            strokeOpacity="0.22"
            strokeWidth="2.5"
          />
          <path
            ref={tetherBeamRef}
            d=""
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth="2.2"
            markerEnd="url(#tether-arrowhead)"
            className="tether-beam"
            filter="url(#tether-glow)"
          />
          <circle
            ref={dotStartRef}
            cx="0"
            cy="0"
            r="4.5"
            fill="var(--color-primary)"
            filter="url(#tether-glow)"
          />
          <circle ref={dotEndRef} cx="0" cy="0" r="0" fill="var(--color-primary)" />
        </svg>
      )}

      {/* Floating Selection Highlighter Bar (appears above selected text without clearing selection) */}
      {pendingSelection && pendingSelection.mode === 'floating' && (
        <div
          data-selection-popover="true"
          style={{
            position: 'fixed',
            left: `${pendingSelection.x}px`,
            top: `${pendingSelection.y}px`,
            transform: 'translate(-50%, -100%)',
          }}
          className="z-50 bg-surface-container-high border border-primary rounded-lg shadow-xl px-2 py-1.5 flex flex-wrap items-center gap-1.5"
        >
          <div className="flex items-center gap-1 pr-1.5 border-r border-outline-variant">
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.label}
                aria-label={c.label}
                onMouseDown={(e) => {
                  e.preventDefault();
                  setActiveMarkerColor(c.id);
                }}
                className={`w-5 h-5 rounded-full border-2 transition-transform ${
                  activeMarkerColor === c.id ? 'border-white scale-110' : 'border-transparent opacity-80'
                }`}
                style={{ backgroundColor: c.swatch }}
              />
            ))}
          </div>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              createAnchoredItem(
                pendingSelection.block,
                'type',
                pendingSelection.text,
                activeMarkerColor,
                true
              );
            }}
            className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-sm font-semibold"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              ink_highlighter
            </span>
            <span>Highlight</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              createAnchoredItem(
                pendingSelection.block,
                'type',
                pendingSelection.text,
                activeMarkerColor
              );
            }}
            className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary font-label text-label-sm"
          >
            <span className="material-symbols-outlined text-[15px] text-primary" aria-hidden="true">
              edit_note
            </span>
            <span>Note</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              createAnchoredItem(
                pendingSelection.block,
                'voice',
                pendingSelection.text,
                activeMarkerColor
              );
            }}
            className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary font-label text-label-sm"
          >
            <span className="material-symbols-outlined text-[15px] text-primary" aria-hidden="true">
              mic
            </span>
            <span>Voice</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              createAnchoredItem(
                pendingSelection.block,
                'draw',
                pendingSelection.text,
                activeMarkerColor
              );
            }}
            className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary font-label text-label-sm"
          >
            <span className="material-symbols-outlined text-[15px] text-primary" aria-hidden="true">
              draw
            </span>
            <span>Sketch</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              createAnchoredItem(
                pendingSelection.block,
                'snap',
                pendingSelection.text,
                activeMarkerColor
              );
            }}
            className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary font-label text-label-sm"
          >
            <span className="material-symbols-outlined text-[15px] text-primary" aria-hidden="true">
              photo_camera
            </span>
            <span>Photo</span>
          </button>
        </div>
      )}

      {/* Right-Click Context Menu for Selected Text / Passage */}
      {pendingSelection && pendingSelection.mode === 'context' && (
        <div
          data-selection-popover="true"
          role="menu"
          style={{
            position: 'fixed',
            left: `${pendingSelection.x}px`,
            top: `${pendingSelection.y}px`,
          }}
          className="z-50 w-[236px] bg-surface-container-high border border-primary rounded-lg shadow-2xl p-1.5 flex flex-col gap-0.5"
        >
          <div className="px-2.5 py-1.5 border-b border-outline-variant flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-primary uppercase font-semibold">
              Add to selected text
            </span>
            <div className="flex items-center gap-1">
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.label}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setActiveMarkerColor(c.id);
                  }}
                  className={`w-4 h-4 rounded-full border ${
                    activeMarkerColor === c.id ? 'border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.swatch }}
                />
              ))}
            </div>
          </div>

          {(
            [
              {
                icon: 'ink_highlighter',
                label: 'Highlight',
                action: () =>
                  createAnchoredItem(
                    pendingSelection.block,
                    'type',
                    pendingSelection.text,
                    activeMarkerColor,
                    true
                  ),
              },
              {
                icon: 'edit_note',
                label: 'Add a note',
                action: () =>
                  createAnchoredItem(
                    pendingSelection.block,
                    'type',
                    pendingSelection.text,
                    activeMarkerColor
                  ),
              },
              {
                icon: 'mic',
                label: 'Record a voice note',
                action: () =>
                  createAnchoredItem(
                    pendingSelection.block,
                    'voice',
                    pendingSelection.text,
                    activeMarkerColor
                  ),
              },
              {
                icon: 'draw',
                label: 'Add a sketch',
                action: () =>
                  createAnchoredItem(
                    pendingSelection.block,
                    'draw',
                    pendingSelection.text,
                    activeMarkerColor
                  ),
              },
              {
                icon: 'photo_camera',
                label: 'Add a photo',
                action: () =>
                  createAnchoredItem(
                    pendingSelection.block,
                    'snap',
                    pendingSelection.text,
                    activeMarkerColor
                  ),
              },
            ] as const
          ).map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onMouseDown={(e) => {
                e.preventDefault();
                item.action();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left text-body-sm text-on-surface hover:bg-secondary-container transition-colors"
            >
              <span className="material-symbols-outlined text-[17px] text-primary" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          ))}

          <div className="border-t border-outline-variant my-0.5" />
          <button
            type="button"
            role="menuitem"
            onMouseDown={(e) => {
              e.preventDefault();
              platform.exportFile
                .copyText(pendingSelection.text)
                .then((res) => showToast(res.ok ? 'Copied' : res.error))
                .catch(() => showToast('Copying did not work here.'));
              setPendingSelection(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left text-body-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              content_copy
            </span>
            <span>Copy text</span>
          </button>
        </div>
      )}

      {/* Article Reading Surface (7 cols) */}
      <article className="lg:col-span-7 md:bg-surface-container-low md:border md:border-outline-variant md:rounded-lg md:p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md md:gap-gutter-lg lg:gap-gutter-xl">
        {/* Article Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm md:gap-gutter-md pb-gutter-md border-b border-outline-variant">
          <div className="flex flex-col md:flex-row md:items-center gap-gutter-xs md:gap-gutter-sm w-full md:w-auto min-w-0">
            <span className="font-label text-label-sm text-primary uppercase tracking-wide truncate">
              {currentArchive?.title ?? 'ZIM'}
            </span>
            {!isMainPage && (
              <button
                type="button"
                onClick={() => navigate('R05', { zimId: article.zimId, start: true })}
                className="inline-flex items-center gap-1 min-h-[44px] md:min-h-[36px] px-gutter-sm rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary font-label text-label-md whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">toc</span>
                Start page
              </button>
            )}
            {listsWhole(currentArchive, zimArticles.length) ? (
              <select
                aria-label="Choose article"
                value={article.id}
                onChange={(e) => {
                  const chosen = zimArticles.find((a) => a.id === e.target.value);
                  if (chosen) navigate('R05', { zimId: chosen.zimId, articleId: chosen.id });
                }}
                className="min-h-[44px] md:min-h-[36px] w-full md:w-auto md:max-w-[260px] px-gutter-sm rounded border border-outline-variant text-body-md md:text-body-sm focus:border-primary focus:outline-none"
              >
                {zimArticles.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            ) : (
              <button
                type="button"
                onClick={() =>
                  navigate('R04', { search: { query: '', zimId: article.zimId, titlesOnly: false, includeNotes: true } })
                }
                className="inline-flex items-center gap-1 min-h-[44px] md:min-h-[36px] px-gutter-sm rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary font-label text-label-md whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">search</span>
                Find an article
              </button>
            )}
          </div>

          <div className="flex items-center gap-gutter-xs flex-wrap">
            <button
              type="button"
              onClick={() => {
                if (!readAloudOpen) {
                  setReadAloudOpen(true);
                  if (!tts.isPlaying && !tts.isPaused) {
                    tts.startFromBlock(0, 0);
                  }
                } else if (tts.isPlaying || tts.isPaused) {
                  tts.togglePlayPause();
                } else {
                  setReadAloudOpen(false);
                }
              }}
              aria-pressed={tts.isPlaying}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-gutter-md rounded border font-label text-label-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tts.isPlaying
                  ? 'bg-primary-container text-on-primary-container border-primary'
                  : readAloudOpen
                  ? 'bg-secondary-container text-primary border-primary'
                  : 'bg-surface-container text-on-surface border-outline-variant hover:border-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                {tts.isPlaying ? 'graphic_eq' : 'volume_up'}
              </span>
              <span>{tts.isPlaying ? 'Pause' : 'Read aloud'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                updatePreferences({
                  readerFontSizePx: Math.max(14, preferences.readerFontSizePx - 1),
                })
              }
              aria-label="Decrease text size"
              className="inline-flex items-center justify-center min-w-[36px] h-[36px] px-gutter-sm rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface font-mono text-mono-sm"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() =>
                updatePreferences({
                  readerFontSizePx: Math.min(24, preferences.readerFontSizePx + 1),
                })
              }
              aria-label="Increase text size"
              className="inline-flex items-center justify-center min-w-[36px] h-[36px] px-gutter-sm rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface font-mono text-mono-sm"
            >
              A+
            </button>
            <button
              type="button"
              onClick={() => toggleBookmark(article.id)}
              aria-label="Bookmark article"
              aria-pressed={isBookmarked}
              className={`hidden lg:inline-flex items-center justify-center w-[36px] h-[36px] rounded border transition-colors ${
                isBookmarked
                  ? 'bg-secondary-container text-primary border-outline-variant'
                  : 'bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  isBookmarked ? 'material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                bookmark
              </span>
            </button>

          </div>
        </div>

        {/* Built-in Kokoro-82M Neural Read-Aloud & Continuous Karaoke Control Bar */}
        {readAloudOpen && (
          <div className="bg-surface-container border border-primary/50 rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={tts.prevBlock}
                  aria-label="Previous passage"
                  title="Previous passage"
                  className="inline-flex items-center justify-center w-[34px] h-[34px] rounded bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-primary"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    skip_previous
                  </span>
                </button>
                <button
                  type="button"
                  onClick={tts.togglePlayPause}
                  aria-label={tts.isPlaying ? 'Pause reading' : 'Play reading'}
                  className="inline-flex items-center justify-center gap-1 min-h-[34px] px-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-sm font-semibold"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {tts.isSynthesizing
                      ? 'hourglass_top'
                      : tts.isPlaying
                      ? 'pause'
                      : 'play_arrow'}
                  </span>
                  <span>
                    {tts.isSynthesizing
                      ? tts.kokoroStatus.state === 'loading'
                        ? `Loading ${tts.kokoroStatus.progress}%`
                        : 'Synthesizing…'
                      : tts.isPlaying
                      ? 'Pause'
                      : tts.isPaused
                      ? 'Resume'
                      : 'Play'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={tts.nextBlock}
                  aria-label="Next passage"
                  title="Next passage"
                  className="inline-flex items-center justify-center w-[34px] h-[34px] rounded bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-primary"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    skip_next
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    tts.stop();
                    setReadAloudOpen(false);
                  }}
                  aria-label="Stop reading aloud"
                  title="Stop"
                  className="inline-flex items-center justify-center w-[34px] h-[34px] rounded bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-tertiary"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    stop
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-xs">
                {/* Kokoro-82M Neural Voice Picker */}
                <select
                  aria-label="Choose a voice"
                  value={ttsKokoroVoice}
                  onChange={(e) => {
                    updatePreferences({ ttsKokoroVoice: e.target.value, ttsEngine: 'kokoro' });
                    if (tts.isPlaying && tts.activeBlockIndex >= 0) {
                      window.setTimeout(
                        () => tts.startFromBlock(tts.activeBlockIndex, Math.max(0, tts.activeWordIndex)),
                        20
                      );
                    }
                  }}
                  className="min-h-[34px] px-2 rounded bg-surface-container-lowest border border-outline-variant text-[12px] text-on-surface max-w-[195px]"
                >
                  {KOKORO_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} ({v.accent} {v.gender})
                    </option>
                  ))}
                </select>

                {/* Speed Selector */}
                <select
                  aria-label="Reading speed"
                  value={String(ttsRate)}
                  onChange={(e) => {
                    const nextRate = Number(e.target.value);
                    updatePreferences({ ttsRate: nextRate });
                    if (tts.isPlaying && tts.activeBlockIndex >= 0) {
                      window.setTimeout(
                        () => tts.startFromBlock(tts.activeBlockIndex, Math.max(0, tts.activeWordIndex)),
                        20
                      );
                    }
                  }}
                  className="min-h-[34px] px-2 rounded bg-surface-container-lowest border border-outline-variant font-mono text-[12px] text-on-surface"
                >
                  {[0.75, 1.0, 1.25, 1.5, 1.75, 2.0].map((spd) => (
                    <option key={spd} value={String(spd)}>
                      {spd}× speed
                    </option>
                  ))}
                </select>

                {/* Live Volume Slider */}
                <label className="inline-flex items-center gap-1.5 min-h-[34px] px-2 rounded bg-surface-container-lowest border border-outline-variant">
                  <span
                    className="material-symbols-outlined text-[15px] text-primary"
                    aria-hidden="true"
                  >
                    {ttsVolume === 0 ? 'volume_off' : ttsVolume < 0.5 ? 'volume_down' : 'volume_up'}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    aria-label="Read aloud volume"
                    value={Math.round(ttsVolume * 100)}
                    onChange={(e) =>
                      updatePreferences({ ttsVolume: Number(e.target.value) / 100 })
                    }
                    className="w-16 h-1.5 accent-primary cursor-pointer"
                  />
                </label>

                {/* Continuous Play Toggle (auto-advance through paragraphs & into next article) */}
                <button
                  type="button"
                  onClick={() => updatePreferences({ ttsContinuous: !ttsContinuous })}
                  aria-pressed={ttsContinuous}
                  title="Keep reading into the next article"
                  className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded border font-label text-label-sm whitespace-nowrap ${
                    ttsContinuous
                      ? 'bg-secondary-container text-primary border-primary'
                      : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    playlist_play
                  </span>
                  <span>Keep going</span>
                </button>

                <button
                  type="button"
                  onClick={() => updatePreferences({ ttsKaraokeGlow: !ttsKaraokeGlow })}
                  aria-pressed={ttsKaraokeGlow}
                  title="Light up each word as it is read"
                  className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded border font-label text-label-sm whitespace-nowrap ${
                    ttsKaraokeGlow
                      ? 'bg-secondary-container text-primary border-primary'
                      : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    flare
                  </span>
                  <span>Word light</span>
                </button>

                <button
                  type="button"
                  onClick={() => updatePreferences({ ttsAutoScroll: !ttsAutoScroll })}
                  aria-pressed={ttsAutoScroll}
                  title="Keep spoken text scrolled into view"
                  className={`inline-flex items-center gap-1 min-h-[34px] px-2 rounded border font-label text-label-sm whitespace-nowrap ${
                    ttsAutoScroll
                      ? 'bg-secondary-container text-primary border-primary'
                      : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    vertical_align_center
                  </span>
                  <span>Follow</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('S01')}
                  title="Open reading-aloud settings"
                  className="inline-flex items-center justify-center w-[34px] h-[34px] rounded bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary"
                  aria-label="Reading-aloud settings"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    tune
                  </span>
                </button>
              </div>
            </div>

            {/* Kokoro-82M first-run offline model download progress bar */}
            {tts.kokoroStatus.state === 'loading' && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[12px] font-mono text-primary">
                  <span>{tts.kokoroStatus.detail}</span>
                  <span className="tabular-nums">{tts.kokoroStatus.progress}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-surface-container-lowest overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all duration-200"
                    style={{ width: `${Math.max(4, tts.kokoroStatus.progress)}%` }}
                  />
                </div>
              </div>
            )}

            {tts.audioError && (
              <div className="flex items-center justify-between gap-2 text-[12px] text-tertiary bg-surface-container-lowest border border-tertiary/40 rounded px-2.5 py-1.5">
                <span>{tts.audioError}</span>
                <button
                  type="button"
                  onClick={() => tts.startFromBlock(Math.max(0, tts.activeBlockIndex), 0)}
                  className="font-label text-label-sm text-primary hover:underline shrink-0"
                >
                  Try again
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-on-surface-variant">
              <span>
                Voice made on this device ·{' '}
                {ttsContinuous ? 'Reads on into the next article' : 'Stops at the end of this article'} · Tap any word to start there
              </span>
              <span className="font-mono tabular-nums text-primary">
                {tts.activeBlockIndex >= 0
                  ? `Passage ${tts.activeBlockIndex + 1}/${article.blocks.length} · Word ${Math.max(
                      1,
                      tts.activeWordIndex + 1
                    )}/${Math.max(1, tts.totalWordsInBlock)}`
                  : 'Ready to read'}
              </span>
            </div>
          </div>
        )}

        {/* Simple, Intuitive Highlighter & Note Instruction Bar. A main page is for choosing where to go, so it stays clear of note tools. */}
        <div className={`${isMainPage ? 'hidden ' : ''}bg-surface-container border border-outline-variant rounded-md px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm`}>
          <div className="flex items-center gap-gutter-sm text-body-sm text-on-surface-variant">
            <span className="material-symbols-outlined text-primary text-[18px]" aria-hidden="true">
              ink_highlighter
            </span>
            <span className="md:hidden">
              <strong className="text-on-surface">Press and hold text</strong> to highlight it and
              add a note.
            </span>
            <span className="hidden md:inline">
              <strong className="text-on-surface">Select any text</strong> or{' '}
              <strong className="text-on-surface">right-click</strong> to highlight it and add a note, voice note or sketch.
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-label text-label-sm text-outline">Marker:</span>
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.label}
                aria-label={c.label}
                onClick={() => setActiveMarkerColor(c.id)}
                className={`w-4 h-4 rounded-full border-2 transition-transform ${
                  activeMarkerColor === c.id ? 'border-on-surface scale-110' : 'border-transparent opacity-75'
                }`}
                style={{ backgroundColor: c.swatch }}
              />
            ))}
          </div>
        </div>

        {/* Long-Form Editorial Content */}
        <div
          ref={readingCanvasRef}
          id="reading-canvas"
          className="relative flex flex-col gap-gutter-lg max-w-prose select-text"
          style={{ fontSize: `${preferences.readerFontSizePx}px` }}
        >
          {/* Gliding Karaoke Luminous Moving Marker Beam */}
          {karaokeBeam.visible && ttsKaraokeGlow && (
            <div
              aria-hidden="true"
              className="karaoke-moving-beam"
              style={{
                width: `${karaokeBeam.w}px`,
                transform: `translate3d(${karaokeBeam.x}px, ${karaokeBeam.y}px, 0)`,
                opacity: tts.isPlaying ? 1 : 0.45,
              }}
            />
          )}

          {isMainPage && currentArchive && (
            <ZimSearchBar key={currentArchive.id} zimId={currentArchive.id} zimTitle={currentArchive.title} />
          )}
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-outline uppercase">
              {article.domain} · {article.topic}
            </span>
            <div className="flex items-start gap-gutter-sm">
              <h1 className="font-editorial text-headline-lg-mobile lg:text-editorial-lg text-on-surface text-balance flex-1">
                {article.title}
              </h1>
              <button
                type="button"
                onClick={() => {
                  const gate = canUseCapability('zim_author');
                  if (!gate.allowed) {
                    openUpgradeModal(gate.reason, { placement: 'zim_author_studio' });
                    return;
                  }
                  setEditorError(null);
                  setEditorOpen(true);
                }}
                className="shrink-0 inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded-lg border border-outline-variant font-label text-label-md text-on-surface hover:bg-surface-container-high"
                aria-label="Edit this article"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">edit</span>
                Edit
              </button>
            </div>
          </div>
          {editorOpen && (
            <ZimEditor
              mode="edit"
              sourceLabel={archives.find((a) => a.id === article.zimId)?.title ?? 'ZIM'}
              initialZimTitle={`${archives.find((a) => a.id === article.zimId)?.title ?? 'ZIM'} (edited)`}
              initialArticle={{
                slug: article.slug || article.id.split('::').pop(),
                title: article.title,
                domain: article.domain,
                topic: article.topic,
                kicker: article.kicker,
                blocks: article.blocks,
              }}
              saving={editorSaving}
              error={editorError}
              onClose={() => setEditorOpen(false)}
              onSave={async ({ zimTitle, article: edited }) => {
                setEditorSaving(true);
                setEditorError(null);
                const result = await saveEditedZim({ mode: 'edit', sourceZimId: article.zimId, zimTitle, article: edited });
                setEditorSaving(false);
                if (result.ok) setEditorOpen(false);
                else setEditorError(result.error ?? 'The ZIM was not saved.');
              }}
            />
          )}

          {article.blocks.map((block, blockIdx) => {
            const isJumpedTarget = highlightedAnchor === block.semanticAnchor;
            const isKaraokeBlock =
              (tts.isPlaying || tts.isPaused) && tts.activeBlockIndex === blockIdx;
            const attachedNotes = articleNotes.filter(
              (n) =>
                n.semanticAnchor === block.semanticAnchor ||
                (n.anchorFingerprint && n.anchorFingerprint === block.anchorFingerprint)
            );
            const hasActiveNote = Boolean(
              activeNote && attachedNotes.some((n) => n.id === activeNote.id)
            );

            const renderBlockBody = () =>
              isKaraokeBlock
                ? renderKaraokeContent(
                    block.content,
                    tts.activeWordIndex,
                    ttsKaraokeGlow,
                    (wIdx) => {
                      setReadAloudOpen(true);
                      tts.startFromBlock(blockIdx, wIdx);
                    }
                  )
                : renderHighlightedContent(
                    block.content,
                    attachedNotes,
                    activeNote?.id ?? null,
                    (id) => setSelectedNoteId(id)
                  );

            // On the main page a line that is only a link is drawn as that link, below its heading.
            if (isMainPage && block.type !== 'heading' && mainLinkTitles.has(block.content)) return null;
            const linksBelow =
              isMainPage && block.type === 'heading' && mainLinkGroups.has(block.content)
                ? linkButtons(mainLinks.filter((l) => l.group === block.content))
                : null;

            return (
              <React.Fragment key={block.id}>
              <div className="group relative">
                {/* Quiet hover button to start Read-Aloud right from this passage */}
                <button
                  type="button"
                  onClick={() => {
                    setReadAloudOpen(true);
                    tts.startFromBlock(blockIdx, 0);
                  }}
                  title="Read aloud from here"
                  aria-label={`Read aloud from ${block.semanticLabel}`}
                  className={`absolute -right-2 top-1 z-10 inline-flex items-center justify-center w-7 h-7 rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary transition-opacity ${
                    isKaraokeBlock ? 'opacity-100 text-primary border-primary' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    {isKaraokeBlock && tts.isPlaying ? 'graphic_eq' : 'volume_up'}
                  </span>
                </button>

                {block.type === 'diagram' && block.pictorialFrames ? (
                  <Pictorial frames={block.pictorialFrames} caption={block.content} anchor={block.semanticAnchor} />
                ) : block.type === 'heading' ? (
                  <h2
                    data-semantic-anchor={block.semanticAnchor}
                    className={`font-headline text-headline-sm text-on-surface pt-gutter-sm rounded px-gutter-sm -mx-gutter-sm ${
                      isKaraokeBlock ? 'karaoke-block-active py-1' : ''
                    }`}
                  >
                    {renderBlockBody()}
                  </h2>
                ) : block.type === 'caution' ? (
                  <div
                    data-semantic-anchor={block.semanticAnchor}
                    onMouseUp={() => handleBlockMouseUp(block)}
                    onContextMenu={(e) => handleBlockContextMenu(e, block)}
                    className={`canvas-block ${
                      isKaraokeBlock
                        ? 'karaoke-block-active border-primary'
                        : isJumpedTarget || hasActiveNote
                        ? 'border-primary'
                        : 'border-outline-variant'
                    } bg-surface-container border rounded-md p-gutter-lg flex flex-col gap-gutter-xs transition-all`}
                  >
                    <span className="font-label text-label-sm text-tertiary uppercase">
                      {block.semanticLabel}
                    </span>
                    <p
                      className="text-on-surface text-pretty"
                      style={{ fontSize: `${Math.max(14, preferences.readerFontSizePx - 1)}px`, lineHeight: '1.6' }}
                    >
                      {renderBlockBody()}
                    </p>
                  </div>
                ) : (
                  <p
                    data-semantic-anchor={block.semanticAnchor}
                    onMouseUp={() => handleBlockMouseUp(block)}
                    onContextMenu={(e) => handleBlockContextMenu(e, block)}
                    style={{ fontSize: `${preferences.readerFontSizePx}px`, lineHeight: '1.68' }}
                    className={`canvas-block ${
                      isKaraokeBlock
                        ? 'karaoke-block-active'
                        : isJumpedTarget
                        ? 'ring-2 ring-primary bg-secondary-container/30'
                        : ''
                    } font-editorial text-on-surface-variant text-pretty rounded py-gutter-xs px-gutter-sm -mx-gutter-sm transition-colors`}
                  >
                    {renderBlockBody()}
                  </p>
                )}
              </div>
              {linksBelow}
              </React.Fragment>
            );
          })}
          {/* Links of the main page that sit under no heading the page shows. */}
          {isMainPage &&
            linkButtons(
              mainLinks.filter((l) => !l.group || !article.blocks.some((b) => b.type === 'heading' && b.content === l.group))
            )}
          {/* A place the assistant may write in when the build lets it (VITE_ASSISTANT_PAGE_ACCESS). Emptied when the article changes. */}
          {import.meta.env.VITE_ENABLE_SYNTHESIS_CHATBOT === 'true' && <div key={article.id} data-assistant-slot="article" />}
        </div>

        {/* Article Footer Controls */}
        <footer className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-sm md:gap-gutter-md pt-gutter-lg border-t border-outline-variant">
          <div className="grid grid-cols-2 md:flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={goPrevArticle}
              className="inline-flex items-center justify-center gap-gutter-xs min-h-[48px] md:min-h-[40px] px-gutter-md rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_back
              </span>
              <span className="font-label text-label-lg">Previous</span>
            </button>
            <button
              type="button"
              onClick={goNextArticle}
              className="inline-flex items-center justify-center gap-gutter-xs min-h-[48px] md:min-h-[40px] px-gutter-md rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary"
            >
              <span className="font-label text-label-lg">Next</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums text-center md:text-right">
            Article {currentArticleIndex + 1} of {articles.length}
          </span>
        </footer>
      </article>

      {/* Secondary Column: Anchored Margin Notes & Highlights (5 cols) */}
      <div className={`${isMainPage && articleNotes.length === 0 ? 'hidden ' : ''}lg:col-span-5 flex flex-col gap-gutter-lg`}>
        <section
          aria-label="Notes and highlights on this article"
          className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md"
        >
          <header className="flex items-start justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-md">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-primary uppercase">
                On this article
              </span>
              <h2 className="font-title text-title-md text-on-surface">
                Highlights, Notes &amp; Recordings ({articleNotes.length})
              </h2>
            </div>
            {purchasesAvailable && !isProActive && !currentArchive?.isStarterPack && (
              <button
                type="button"
                onClick={() =>
                  openUpgradeModal(
                    'Voice notes, sketches and photos on every ZIM are part of Pro Lite.',
                    { placement: 'reader_rich_notes' }
                  )
                }
                className="font-mono text-mono-sm text-secondary bg-secondary-container px-gutter-sm py-0.5 rounded-sm hover:opacity-90 shrink-0 tabular-nums"
              >
                {richTasteTestUsed} of {entitlement.richTasteTestLimit} free used · See Pro Lite
              </button>
            )}
          </header>

          {/* Quick-add buttons for the current article */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['type', 'edit_note', 'Add a note'],
                ['voice', 'mic', 'Voice note'],
                ['draw', 'draw', 'Sketch'],
                ['snap', 'photo_camera', 'Photo'],
              ] as Array<[NoteCaptureKind, string, string]>
            ).map(([kind, icon, label]) => (
              <button
                key={kind}
                type="button"
                onClick={() => {
                  const firstPara =
                    article.blocks.find((b) => b.type === 'paragraph') ?? article.blocks[0];
                  if (firstPara) createAnchoredItem(firstPara, kind, undefined, activeMarkerColor);
                }}
                className="inline-flex items-center gap-1 min-h-[34px] px-gutter-sm rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:border-primary hover:text-on-surface font-label text-label-sm transition-colors"
              >
                <span className="material-symbols-outlined text-[15px] text-primary" aria-hidden="true">
                  {icon}
                </span>
                <span>{label}</span>
              </button>
            ))}
          </div>

          {articleNotes.length === 0 ? (
            <div className="bg-surface-container-lowest border border-dashed border-outline-variant rounded-md p-gutter-lg text-center flex flex-col items-center gap-gutter-xs">
              <span className="material-symbols-outlined text-primary text-[28px]" aria-hidden="true">
                ink_highlighter
              </span>
              <p className="text-body-sm text-on-surface font-medium">
                Nothing marked on this article
              </p>
              <p className="text-body-sm text-on-surface-variant">
                Select any sentence to highlight it and add a note or a voice note.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-md">
              {articleNotes.map((note) => {
                const isSelected = activeNote?.id === note.id;
                const color = note.highlightColor || 'yellow';
                return (
                  <aside
                    key={note.id}
                    data-margin-note-id={note.id}
                    onClick={() => setSelectedNoteId(note.id)}
                    className={`bg-surface-container border rounded-md p-gutter-md flex flex-col gap-gutter-xs cursor-pointer transition-all ${
                      isSelected
                        ? 'border-primary ring-1 ring-primary shadow-md'
                        : 'border-outline-variant hover:border-primary/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                      <span className="font-mono text-mono-sm text-primary flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          {note.kind === 'voice'
                            ? 'mic'
                            : note.kind === 'draw'
                            ? 'draw'
                            : note.kind === 'snap'
                            ? 'photo_camera'
                            : 'ink_highlighter'}
                        </span>
                        <span className="truncate max-w-[180px]">{note.semanticLabel}</span>
                      </span>
                      <div className="flex items-center gap-1">
                        {note.badges.map((badge) => (
                          <span
                            key={badge}
                            className="font-mono text-mono-sm text-secondary bg-secondary-container px-gutter-xs py-0.5 rounded-sm"
                          >
                            {badge}
                          </span>
                        ))}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteNote(note.id);
                          }}
                          aria-label="Delete note"
                          className="ml-1 text-outline hover:text-tertiary p-0.5"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            close
                          </span>
                        </button>
                      </div>
                    </div>

                    {note.quoteText && (
                      <div className="text-body-sm italic text-on-surface py-1">
                        <span className={`marker-highlight marker-highlight-${color}`}>
                          &ldquo;{note.quoteText}&rdquo;
                        </span>
                      </div>
                    )}

                    {note.synthesis ? (
                      <div onClick={(e) => e.stopPropagation()}>
                        <SavedAnswer noteId={note.id} text={note.htmlContent} />
                      </div>
                    ) : (
                    <div
                      ref={(el) => {
                        noteEditorRefs.current[note.id] = el;
                      }}
                      contentEditable
                      suppressContentEditableWarning
                      role="textbox"
                      aria-label={`Note for ${note.semanticLabel}`}
                      data-placeholder="Write your note"
                      onClick={(e) => e.stopPropagation()}
                      onFocus={() => setSelectedNoteId(note.id)}
                      onBlur={(e) =>
                        updateNoteContent(note.id, {
                          htmlContent: e.currentTarget.textContent ?? note.htmlContent,
                        })
                      }
                      className="bg-surface-container-lowest border border-outline-variant rounded px-gutter-sm py-gutter-xs text-body-sm text-on-surface focus:border-primary focus:outline-none min-h-[34px]"
                    >
                      {note.htmlContent}
                    </div>
                    )}

                    {note.kind === 'draw' && (
                      <div onClick={(e) => e.stopPropagation()}>
                        <MiniSketchPad
                          initialDataUrl={note.sketchDataUrl}
                          onSave={(url) => updateNoteContent(note.id, { sketchDataUrl: url })}
                        />
                      </div>
                    )}

                    {note.kind === 'voice' && (
                      <div onClick={(e) => e.stopPropagation()}>
                        <VoiceRecorderWidget
                          voiceDataUrl={note.voiceDataUrl}
                          onSave={(url, duration) =>
                            updateNoteContent(note.id, {
                              voiceDataUrl: url,
                              voiceDuration: duration,
                              badges: [`Voice ${duration}`],
                            })
                          }
                        />
                      </div>
                    )}

                    {(note.kind === 'snap' || note.kind === 'image') && (
                      <div
                        className="flex flex-col gap-gutter-xs mt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <label className="inline-flex items-center gap-1 w-fit min-h-[34px] px-gutter-md rounded bg-secondary-container text-primary border border-outline-variant cursor-pointer font-label text-label-sm">
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            photo_camera
                          </span>
                          <span>{note.photoDataUrl ? 'Change the photo' : 'Add a photo'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handlePhotoUpload(note.id, f);
                            }}
                          />
                        </label>
                        {note.photoDataUrl && (
                          <img
                            src={note.photoDataUrl}
                            alt={`Attachment for ${note.semanticLabel}`}
                            className="max-h-48 w-auto rounded border border-outline-variant object-contain bg-surface-container-lowest"
                          />
                        )}
                      </div>
                    )}
                  </aside>
                );
              })}
            </div>
          )}
        </section>

        {chatbotEnabled && (
          <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-on-surface">Ask this ZIM and your notes</h2>
            <AssistantPanel currentArticleId={article.id} />
          </section>
        )}
      </div>
    </div>
  );
};
