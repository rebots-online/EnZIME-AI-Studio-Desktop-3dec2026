import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';
import { ArticleBlock, CitationStation, NoteCaptureKind } from '../types/enzime';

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
    ctx.fillStyle = '#090B13';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (initialDataUrl) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0);
      img.src = initialDataUrl;
    } else {
      // Draw subtle grid guides
      ctx.strokeStyle = '#1E2438';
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
          ctx.strokeStyle = '#5EFDF0';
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
        <span>Draw directly on field sketchpad</span>
        <button
          type="button"
          onClick={() => {
            const c = canvasRef.current;
            if (!c) return;
            const ctx = c.getContext('2d');
            if (!ctx) return;
            ctx.fillStyle = '#090B13';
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

export const ReaderView: React.FC = () => {
  const {
    navigate,
    archives,
    articles,
    notes,
    bookmarkedArticleIds,
    activeArticleId,
    setActiveArticleId,
    setActiveZimId,
    scrollToLocalAiFlag,
    clearScrollToLocalAiFlag,
    toggleBookmark,
    addOrFocusNote,
    updateNoteContent,
    deleteNote,
    preferences,
    updatePreferences,
    setDyndonSourceZims,
    showToast,
  } = useEnzime();

  const currentArticleIndex = Math.max(
    0,
    articles.findIndex((a) => a.id === activeArticleId)
  );
  const article = articles[currentArticleIndex] ?? articles[0];
  const currentArchive = archives.find((z) => z.id === article.zimId) ?? archives[0];
  const isBookmarked = bookmarkedArticleIds.includes(article.id);

  const [activeTool, setActiveTool] = useState<NoteCaptureKind>('type');
  const [currentStep, setCurrentStep] = useState(0);
  const [isWalking, setIsWalking] = useState(false);
  const [localQuery, setLocalQuery] = useState('');
  const [customSynthesis, setCustomSynthesis] = useState<{
    prompt: string;
    latencyLabel: string;
    answer: string;
    stations: CitationStation[];
  } | null>(null);
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(null);

  const mainRef = useRef<HTMLDivElement>(null);
  const localAiRef = useRef<HTMLElement>(null);
  const tetherBaseRef = useRef<SVGPathElement>(null);
  const tetherBeamRef = useRef<SVGPathElement>(null);
  const dotStartRef = useRef<SVGCircleElement>(null);
  const dotEndRef = useRef<SVGCircleElement>(null);
  const noteEditorRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const activeSynthesis = customSynthesis
    ? {
        prompt: customSynthesis.prompt,
        latencyLabel: customSynthesis.latencyLabel,
        stations: customSynthesis.stations,
      }
    : {
        prompt: article.synthesis.prompt,
        latencyLabel: article.synthesis.latencyLabel,
        stations: article.synthesis.stations,
      };

  const activeStation =
    activeSynthesis.stations[currentStep % Math.max(1, activeSynthesis.stations.length)] ??
    activeSynthesis.stations[0];
  const activeCiteId = preferences.localAiEnabled ? activeStation?.citeId : undefined;

  // Reset step & custom synthesis when switching articles
  useEffect(() => {
    setCurrentStep(0);
    setIsWalking(false);
    setCustomSynthesis(null);
  }, [article.id]);

  // Handle jump-to-local-ai from Home
  useEffect(() => {
    if (scrollToLocalAiFlag && localAiRef.current) {
      localAiRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      clearScrollToLocalAiFlag();
    }
  }, [scrollToLocalAiFlag, clearScrollToLocalAiFlag]);

  // Walk auto-stepper
  useEffect(() => {
    if (!isWalking || !preferences.localAiEnabled) return;
    const len = activeSynthesis.stations.length || 1;
    const timer = setInterval(() => {
      setCurrentStep((prev) => (prev + 1) % len);
    }, 2000);
    return () => clearInterval(timer);
  }, [isWalking, preferences.localAiEnabled, activeSynthesis.stations.length]);

  // Update animated SVG Bezier Tether connecting active cite-span to active station
  const updateTether = useCallback(() => {
    const mainEl = mainRef.current;
    if (!mainEl || !activeCiteId || !preferences.localAiEnabled) return;

    const citeEl = mainEl.querySelector(`[data-cite-id="${activeCiteId}"]`) as HTMLElement | null;
    const stationEl = mainEl.querySelector(
      `[data-station-index="${currentStep}"]`
    ) as HTMLElement | null;

    if (!citeEl || !stationEl || !tetherBaseRef.current || !tetherBeamRef.current) return;

    const mRect = mainEl.getBoundingClientRect();
    const cRect = citeEl.getBoundingClientRect();
    const sRect = stationEl.getBoundingClientRect();

    const x1 = Math.round(cRect.right - mRect.left + 6);
    const y1 = Math.round(cRect.top + cRect.height / 2 - mRect.top);
    const x2 = Math.round(sRect.left - mRect.left - 8);
    const y2 = Math.round(sRect.top + sRect.height / 2 - mRect.top);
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
  }, [activeCiteId, currentStep, preferences.localAiEnabled]);

  useLayoutEffect(() => {
    const raf = requestAnimationFrame(updateTether);
    window.addEventListener('resize', updateTether);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateTether);
    };
  }, [updateTether, notes, preferences.readerFontSizePx, preferences.diagramZoomPercent]);

  // Focus newly created note
  useEffect(() => {
    if (!focusedNoteId) return;
    const el = noteEditorRefs.current[focusedNoteId];
    if (el) {
      el.focus();
      setFocusedNoteId(null);
    }
  }, [focusedNoteId, notes]);

  const articleNotes = useMemo(
    () => notes.filter((n) => n.articleId === article.id),
    [notes, article.id]
  );

  const handleExecCommand = (cmd: string) => {
    document.execCommand(cmd, false, cmd === 'hiliteColor' ? '#1E2438' : undefined);
  };

  const handleCanvasBlockClick = (block: ArticleBlock) => {
    const noteId = addOrFocusNote({
      articleId: article.id,
      semanticAnchor: block.semanticAnchor,
      semanticLabel: block.semanticLabel,
      kind: activeTool,
    });
    setFocusedNoteId(noteId);
  };

  const handleWriteAiNoteToPassage = () => {
    const targetCite = activeStation?.citeId ?? 'cite-1';
    const targetBlock =
      article.blocks.find((b) => b.citations?.some((c) => c.citeId === targetCite)) ??
      article.blocks[0];
    if (!targetBlock) return;
    const noteId = addOrFocusNote({
      articleId: article.id,
      semanticAnchor: targetBlock.semanticAnchor,
      semanticLabel: targetBlock.semanticLabel,
      kind: 'type',
      isAiGenerated: true,
      badges: ['Cited'],
      htmlContent: activeStation?.aiNoteText ?? 'Synthesized offline citation note.',
    });
    setFocusedNoteId(noteId);
    showToast(`Anchored AI note to "${targetBlock.semanticLabel}"`);
  };

  const handleLocalQuerySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = localQuery.trim();
    if (!q) {
      setCustomSynthesis(null);
      return;
    }

    const keywords = q
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 2);

    // Find best matching blocks in current article first, then fallback to stations
    const matchedStations = article.synthesis.stations.filter((st) =>
      keywords.some(
        (kw) =>
          st.title.toLowerCase().includes(kw) ||
          st.aiNoteText.toLowerCase().includes(kw) ||
          st.sourceRef.toLowerCase().includes(kw)
      )
    );

    const usedStations = matchedStations.length > 0 ? matchedStations : article.synthesis.stations;
    const crossArticles = articles.filter(
      (a) =>
        a.id !== article.id &&
        keywords.some(
          (kw) =>
            a.title.toLowerCase().includes(kw) ||
            a.blocks.some((b) => b.content.toLowerCase().includes(kw))
        )
    );

    const extraRef =
      crossArticles.length > 0
        ? ` Cross-referenced with ${crossArticles[0].zimId} ("${crossArticles[0].title}").`
        : '';

    setCustomSynthesis({
      prompt: q,
      latencyLabel: '1.1s · 16.4 tok/s',
      answer: `${usedStations.map((s, idx) => `${s.aiNoteText} [${idx + 1}]`).join(' ')}${extraRef}`,
      stations: usedStations.map((s, idx) => ({ ...s, stepIndex: idx })),
    });
    setCurrentStep(0);
    setLocalQuery('');
  };

  const renderBlockContent = (block: ArticleBlock) => {
    if (!block.citations || block.citations.length === 0) {
      return block.content;
    }

    // Replace {{cite-x}} placeholders with interactive <mark> spans
    const parts = block.content.split(/(\{\{cite-\d+\}\})/g);
    return parts.map((part, idx) => {
      const match = part.match(/^\{\{(cite-\d+)\}\}$/);
      if (!match) return <React.Fragment key={idx}>{part}</React.Fragment>;
      const citeId = match[1];
      const span = block.citations!.find((c) => c.citeId === citeId);
      if (!span) return null;
      const isCitedActive = activeCiteId === citeId;
      return (
        <mark
          key={citeId}
          data-cite-id={citeId}
          onClick={(e) => {
            e.stopPropagation();
            const foundIdx = activeSynthesis.stations.findIndex((s) => s.citeId === citeId);
            if (foundIdx >= 0) setCurrentStep(foundIdx);
          }}
          className={`cite-span cursor-pointer ${isCitedActive ? 'cite-active' : ''}`}
        >
          {span.text}
        </mark>
      );
    });
  };

  const goPrevArticle = () => {
    const prevIdx = (currentArticleIndex - 1 + articles.length) % articles.length;
    const prevArt = articles[prevIdx];
    setActiveZimId(prevArt.zimId);
    setActiveArticleId(prevArt.id);
  };

  const goNextArticle = () => {
    const nextIdx = (currentArticleIndex + 1) % articles.length;
    const nextArt = articles[nextIdx];
    setActiveZimId(nextArt.zimId);
    setActiveArticleId(nextArt.id);
  };

  const colorClasses = (token: 'primary' | 'secondary' | 'tertiary') => {
    if (token === 'secondary') {
      return {
        dot: 'bg-secondary text-surface-container-lowest',
        text: 'text-secondary',
      };
    }
    if (token === 'tertiary') {
      return {
        dot: 'bg-tertiary text-surface-container-lowest',
        text: 'text-tertiary',
      };
    }
    return {
      dot: 'bg-primary-container text-on-primary-container',
      text: 'text-primary',
    };
  };

  return (
    <div
      ref={mainRef}
      id="reader-main"
      className="relative px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start"
    >
      {/* Animated SVG Tether Connecting Cited Passage to Sidebar Subway Step */}
      {preferences.localAiEnabled && activeCiteId && (
        <svg
          id="citation-tether-svg"
          className="hidden lg:block pointer-events-none absolute inset-0 w-full h-full z-10 overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <filter id="tether-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <path
            ref={tetherBaseRef}
            d="M 520 430 C 610 430, 640 385, 725 385"
            fill="none"
            stroke="rgba(86, 240, 228, 0.22)"
            strokeWidth="2"
          />
          <path
            ref={tetherBeamRef}
            d="M 520 430 C 610 430, 640 385, 725 385"
            fill="none"
            stroke="#56F0E4"
            strokeWidth="2"
            className="tether-beam"
            filter="url(#tether-glow)"
          />
          <circle ref={dotStartRef} cx="520" cy="430" r="4" fill="#56F0E4" filter="url(#tether-glow)" />
          <circle ref={dotEndRef} cx="725" cy="385" r="4" fill="#56F0E4" filter="url(#tether-glow)" />
        </svg>
      )}

      {/* Article Reading Surface (7 cols) */}
      <article className="lg:col-span-7 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg lg:gap-gutter-xl">
        {/* Article Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-md border-b border-outline-variant">
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-sm py-gutter-xs rounded-sm">
              {currentArchive?.filename ?? article.zimId}
            </span>
            <select
              aria-label="Select article in offline archive"
              value={article.id}
              onChange={(e) => {
                const chosen = articles.find((a) => a.id === e.target.value);
                if (chosen) {
                  setActiveZimId(chosen.zimId);
                  setActiveArticleId(chosen.id);
                }
              }}
              className="hidden sm:inline-block min-h-[36px] px-gutter-sm rounded bg-surface-container text-on-surface-variant border border-outline-variant text-body-sm focus:border-primary focus:outline-none max-w-[230px]"
            >
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-gutter-xs">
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
                  readerFontSizePx: Math.min(22, preferences.readerFontSizePx + 1),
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

        {/* Notes Formatting Toolbar (Desktop & Tablet) */}
        <section
          aria-label="Notes Formatting"
          className="hidden sm:flex bg-surface-container border border-outline-variant rounded-md px-gutter-md py-gutter-sm flex-col gap-gutter-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="font-label text-label-sm text-on-surface uppercase">Notes Formatting</span>
              <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-sm py-0.5 rounded-sm">
                Click canvas to add · reflow-safe
              </span>
            </div>
            <span className="font-mono text-mono-sm text-outline">Anchored to meaning</span>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-xs">
            <div
              className="flex items-center gap-1 pr-gutter-sm border-r border-outline-variant"
              role="group"
              aria-label="Text formatting"
            >
              {[
                { cmd: 'bold', icon: 'format_bold', label: 'Bold' },
                { cmd: 'italic', icon: 'format_italic', label: 'Italic' },
                { cmd: 'underline', icon: 'format_underlined', label: 'Underline' },
                { cmd: 'insertUnorderedList', icon: 'format_list_bulleted', label: 'Bulleted list' },
                { cmd: 'insertOrderedList', icon: 'format_list_numbered', label: 'Numbered list' },
                { cmd: 'hiliteColor', icon: 'ink_highlighter', label: 'Highlight text' },
              ].map((item) => (
                <button
                  key={item.cmd}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleExecCommand(item.cmd);
                  }}
                  className="inline-flex items-center justify-center w-[32px] h-[32px] rounded bg-surface-container-low text-on-surface-variant border border-outline-variant hover:bg-surface-container-high hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {item.icon}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Insert note media">
              {(
                [
                  ['type', 'edit', 'Type'],
                  ['draw', 'draw', 'Draw'],
                  ['voice', 'mic', 'Voice'],
                  ['video', 'videocam', 'Video'],
                  ['snap', 'photo_camera', 'Snap'],
                  ['image', 'image', 'Insert pic'],
                ] as Array<[NoteCaptureKind, string, string]>
              ).map(([kind, icon, label]) => {
                const active = activeTool === kind;
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setActiveTool(kind)}
                    className={`inline-flex items-center gap-1 h-[32px] px-gutter-sm rounded border text-label-sm transition-colors ${
                      active
                        ? 'bg-secondary-container text-on-surface border-outline-variant'
                        : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:bg-surface-container-high hover:text-on-surface'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[15px] ${active ? 'text-primary' : ''}`}
                      aria-hidden="true"
                    >
                      {icon}
                    </span>
                    <span className="whitespace-nowrap">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Long-Form Editorial Content (Click Anywhere to Add Meaning-Anchored Notes) */}
        <div
          id="reading-canvas"
          className={`${
            preferences.localAiEnabled ? 'citation-focus-active' : ''
          } flex flex-col gap-gutter-lg max-w-prose`}
          style={{ fontSize: `${preferences.readerFontSizePx}px` }}
        >
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-outline uppercase">{article.kicker}</span>
            <h1 className="font-editorial text-headline-lg-mobile lg:text-editorial-lg text-on-surface text-balance">
              {article.title}
            </h1>
          </div>

          {article.blocks.map((block) => {
            const isCitedBlock = Boolean(
              activeCiteId && block.citations?.some((c) => c.citeId === activeCiteId)
            );
            const attachedNotes = articleNotes.filter(
              (n) => n.semanticAnchor === block.semanticAnchor
            );

            return (
              <React.Fragment key={block.id}>
                {block.type === 'heading' ? (
                  <h2 className="font-headline text-headline-sm text-on-surface pt-gutter-sm">
                    {block.content}
                  </h2>
                ) : block.type === 'caution' ? (
                  <div
                    onClick={() => handleCanvasBlockClick(block)}
                    className={`canvas-block ${
                      isCitedBlock ? 'is-cited-block' : ''
                    } bg-surface-container border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs cursor-text hover:border-primary transition-colors duration-state-change`}
                  >
                    <span className="font-label text-label-sm text-tertiary uppercase">
                      {block.semanticLabel}
                    </span>
                    <p className="text-body-sm text-on-surface text-pretty">
                      {renderBlockContent(block)}
                    </p>
                  </div>
                ) : block.type === 'diagram' ? (
                  <figure
                    onClick={() => handleCanvasBlockClick(block)}
                    className="canvas-block bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm cursor-text hover:border-primary transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-mono-sm text-primary uppercase">
                        Offline Vector Diagram · {preferences.diagramZoomPercent}%
                      </span>
                      <span className="font-mono text-mono-sm text-outline">ZIM Asset</span>
                    </div>
                    <div className="overflow-x-auto flex justify-center py-gutter-sm bg-surface-container rounded border border-outline-variant">
                      <svg
                        viewBox="0 0 360 110"
                        className="transition-transform duration-150 origin-center"
                        style={{
                          width: `${Math.round((320 * preferences.diagramZoomPercent) / 100)}px`,
                          height: 'auto',
                        }}
                        role="img"
                        aria-label={block.content}
                      >
                        {/* Syringe Barrel */}
                        <rect x="16" y="34" width="110" height="32" rx="4" fill="#171C2C" stroke="#BCC3FF" strokeWidth="1.5" />
                        <line x1="36" y1="34" x2="36" y2="44" stroke="#858CA8" strokeWidth="1" />
                        <line x1="56" y1="34" x2="56" y2="44" stroke="#858CA8" strokeWidth="1" />
                        <line x1="76" y1="34" x2="76" y2="44" stroke="#858CA8" strokeWidth="1" />
                        <line x1="96" y1="34" x2="96" y2="44" stroke="#858CA8" strokeWidth="1" />
                        <text x="40" y="55" fill="#F4F6FF" fontSize="10" fontFamily="JetBrains Mono">
                          60 mL
                        </text>
                        {/* 18G Tip */}
                        <polygon points="126,42 152,47 152,53 126,58" fill="#34E0D4" />
                        <text x="122" y="25" fill="#5EFDF0" fontSize="9" fontFamily="JetBrains Mono">
                          18G Tip
                        </text>
                        {/* Laminar Jet Stream */}
                        <line x1="154" y1="50" x2="255" y2="50" stroke="#5EFDF0" strokeWidth="2.5" strokeDasharray="5 4" />
                        <text x="178" y="40" fill="#5EFDF0" fontSize="9" fontFamily="JetBrains Mono">
                          5–8 PSI · 2 cm
                        </text>
                        {/* Tissue Bed */}
                        <path d="M 260 22 Q 274 50 260 78 L 340 78 L 340 22 Z" fill="#282E50" stroke="#FFC47C" strokeWidth="1.5" />
                        <text x="275" y="53" fill="#FFC47C" fontSize="9" fontFamily="JetBrains Mono">
                          Wound Bed
                        </text>
                      </svg>
                    </div>
                    <figcaption className="font-mono text-mono-sm text-on-surface-variant">
                      {block.diagramCaption}
                    </figcaption>
                  </figure>
                ) : (
                  <p
                    onClick={() => handleCanvasBlockClick(block)}
                    style={{ fontSize: `${preferences.readerFontSizePx}px`, lineHeight: '1.65' }}
                    className={`canvas-block ${
                      isCitedBlock ? 'is-cited-block' : ''
                    } font-editorial text-on-surface-variant text-pretty cursor-text rounded py-gutter-xs px-gutter-xs -mx-gutter-xs hover:bg-surface-container transition-colors duration-state-change`}
                  >
                    {renderBlockContent(block)}
                  </p>
                )}

                {/* Inline Meaning-Anchored Notes (Reflow with Parent Passage) */}
                {attachedNotes.map((note) => (
                  <aside
                    key={note.id}
                    data-note-anchor={note.semanticAnchor}
                    className={`bg-surface-container border ${
                      note.isAiGenerated ? 'border-primary' : 'border-outline-variant'
                    } border-l-2 border-l-primary rounded-r-md p-gutter-md flex flex-col gap-gutter-xs`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                      <span className="font-mono text-mono-sm text-primary flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          {note.isAiGenerated ? 'smart_toy' : 'link'}
                        </span>
                        <span>
                          {note.isAiGenerated
                            ? `AI DOM note · ${note.semanticLabel}`
                            : `Meaning anchor: ${note.semanticLabel}`}
                        </span>
                      </span>
                      <div className="flex items-center gap-1 font-mono text-mono-sm text-secondary">
                        {note.badges.map((badge) => (
                          <span
                            key={badge}
                            className={`px-gutter-xs py-0.5 rounded-sm ${
                              note.isAiGenerated
                                ? 'text-primary bg-success-container'
                                : 'bg-secondary-container'
                            }`}
                          >
                            {badge}
                          </span>
                        ))}
                        <button
                          type="button"
                          onClick={() => deleteNote(note.id)}
                          aria-label="Remove note"
                          className="ml-1 text-outline hover:text-tertiary p-0.5"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            close
                          </span>
                        </button>
                      </div>
                    </div>

                    <div
                      ref={(el) => {
                        noteEditorRefs.current[note.id] = el;
                      }}
                      contentEditable
                      suppressContentEditableWarning
                      role="textbox"
                      aria-label={`Inline note anchored to ${note.semanticLabel}`}
                      onBlur={(e) =>
                        updateNoteContent(note.id, {
                          htmlContent: e.currentTarget.textContent ?? note.htmlContent,
                        })
                      }
                      className="text-body-sm text-on-surface focus:outline-none"
                    >
                      {note.htmlContent}
                    </div>

                    {note.kind === 'draw' && (
                      <MiniSketchPad
                        initialDataUrl={note.sketchDataUrl}
                        onSave={(url) => updateNoteContent(note.id, { sketchDataUrl: url })}
                      />
                    )}
                  </aside>
                ))}
              </React.Fragment>
            );
          })}
        </div>

        {/* Article Footer Controls */}
        <footer className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-lg border-t border-outline-variant">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={goPrevArticle}
              className="inline-flex items-center justify-center gap-gutter-xs min-h-[40px] px-gutter-md rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_back
              </span>
              <span className="font-label text-label-lg">Previous</span>
            </button>
            <button
              type="button"
              onClick={goNextArticle}
              className="inline-flex items-center justify-center gap-gutter-xs min-h-[40px] px-gutter-md rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface"
            >
              <span className="font-label text-label-lg">Next</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
          <span className="font-mono text-mono-sm text-outline tabular-nums">
            Article {currentArticleIndex + 1} of {articles.length}
          </span>
        </footer>
      </article>

      {/* Secondary Column: Local AI & Article Tools (5 cols) */}
      <div className="lg:col-span-5 flex flex-col gap-gutter-xl">
        {/* Local Practical Assistant */}
        <section
          ref={localAiRef}
          id="local-ai"
          data-dom-access="read-write"
          className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <header className="flex items-start justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center gap-gutter-sm">
                <span className="font-label text-label-sm text-primary uppercase">Local AI · On-Device</span>
                <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-xs py-0.5 rounded-sm">
                  DOM R/W
                </span>
              </div>
              <h2 className="font-title text-title-md text-on-surface">Synthesize with your library</h2>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={preferences.localAiEnabled}
              aria-label="Local AI active"
              onClick={() => updatePreferences({ localAiEnabled: !preferences.localAiEnabled })}
              className={`relative inline-flex items-center w-[44px] h-[24px] rounded-full shrink-0 transition-colors ${
                preferences.localAiEnabled ? 'bg-primary-container' : 'bg-surface-container-highest'
              }`}
            >
              <span
                className={`inline-block w-4 h-4 rounded-full transition-transform ${
                  preferences.localAiEnabled
                    ? 'bg-on-primary-container translate-x-[22px]'
                    : 'bg-outline translate-x-[4px]'
                }`}
              />
            </button>
          </header>

          {preferences.localAiEnabled ? (
            <>
              <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-outline uppercase">Prompt</span>
                  {customSynthesis && (
                    <button
                      type="button"
                      onClick={() => setCustomSynthesis(null)}
                      className="font-mono text-mono-sm text-secondary hover:text-primary"
                    >
                      Reset default
                    </button>
                  )}
                </div>
                <p className="text-body-md text-on-surface">{activeSynthesis.prompt}</p>
              </div>

              <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-primary uppercase">Cited local synthesis</span>
                  <span className="font-mono text-mono-sm text-outline tabular-nums">
                    {activeSynthesis.latencyLabel}
                  </span>
                </div>

                {customSynthesis ? (
                  <p className="text-body-sm text-on-surface-variant text-pretty">
                    {customSynthesis.answer}
                  </p>
                ) : (
                  <p className="text-body-sm text-on-surface-variant text-pretty">
                    {article.synthesis.responseParts.map((part, i) =>
                      part.citeStep !== undefined ? (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setCurrentStep(part.citeStep!)}
                          className={`font-mono text-mono-sm underline mx-0.5 ${
                            part.colorToken === 'secondary'
                              ? 'text-secondary'
                              : part.colorToken === 'tertiary'
                              ? 'text-tertiary'
                              : 'text-primary'
                          }`}
                        >
                          {part.text}
                        </button>
                      ) : (
                        <React.Fragment key={i}>{part.text}</React.Fragment>
                      )
                    )}
                  </p>
                )}

                {/* Mini Schematic Subway Map for Citation Reasoning */}
                <div
                  className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm"
                  aria-label="Citation reasoning subway map"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-mono text-mono-sm text-primary tabular-nums">
                      Route · Step {currentStep + 1}/{activeSynthesis.stations.length}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentStep(
                            (prev) =>
                              (prev - 1 + activeSynthesis.stations.length) %
                              activeSynthesis.stations.length
                          )
                        }
                        aria-label="Previous citation step"
                        className="inline-flex items-center justify-center w-[28px] h-[28px] rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          chevron_left
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentStep((prev) => (prev + 1) % activeSynthesis.stations.length)
                        }
                        aria-label="Next citation step"
                        className="inline-flex items-center justify-center w-[28px] h-[28px] rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          chevron_right
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsWalking((w) => !w)}
                        className="inline-flex items-center gap-1 h-[28px] px-gutter-sm rounded bg-secondary-container text-on-surface border border-outline-variant hover:bg-surface-container-high font-label text-label-sm"
                      >
                        <span className="material-symbols-outlined text-[14px] text-primary" aria-hidden="true">
                          {isWalking ? 'pause' : 'play_arrow'}
                        </span>
                        <span>{isWalking ? 'Pause' : 'Walk'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Subway Track & Stations */}
                  <div className="relative pl-6 flex flex-col gap-gutter-sm">
                    <div
                      className="absolute left-3 top-3 bottom-3 border-l-2 border-outline-variant"
                      aria-hidden="true"
                    />

                    {activeSynthesis.stations.map((station, idx) => {
                      const isActive = idx === currentStep;
                      const colors = colorClasses(station.colorToken);
                      return (
                        <button
                          key={station.citeId + idx}
                          type="button"
                          data-station-index={idx}
                          onClick={() => setCurrentStep(idx)}
                          aria-current={isActive ? 'step' : undefined}
                          className={`relative flex items-start justify-between gap-gutter-sm text-left rounded px-gutter-sm py-1.5 transition-colors duration-state-change border ${
                            isActive
                              ? 'bg-surface-container border-primary'
                              : 'hover:bg-surface-container border-outline-variant'
                          }`}
                        >
                          <span
                            className={`absolute -left-[22px] top-2.5 w-4 h-4 rounded-full font-mono text-[10px] font-bold flex items-center justify-center ring-2 ring-surface-container-lowest ${colors.dot}`}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <span className="block font-label text-label-sm text-on-surface">
                              {station.title}
                            </span>
                            <span className={`block font-mono text-mono-sm ${colors.text}`}>
                              {station.sourceRef}
                            </span>
                          </div>
                          <span
                            className={`material-symbols-outlined text-[16px] shrink-0 mt-0.5 ${
                              isActive ? 'text-primary' : 'text-outline'
                            }`}
                            aria-hidden="true"
                          >
                            {isActive ? 'my_location' : 'arrow_forward'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-gutter-xs border-t border-outline-variant">
                    <span className="font-mono text-mono-sm text-outline">DOM write ready</span>
                    <button
                      type="button"
                      onClick={handleWriteAiNoteToPassage}
                      className="inline-flex items-center gap-1 h-[28px] px-gutter-sm rounded bg-surface-container text-primary border border-outline-variant hover:bg-surface-container-high font-label text-label-sm"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        edit_note
                      </span>
                      <span>Write note to passage</span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md text-body-sm text-on-surface-variant">
              Local AI citation focus is paused. Toggle the switch above to resume on-device ZIM synthesis.
            </div>
          )}

          <form onSubmit={handleLocalQuerySubmit} className="flex items-center gap-gutter-sm">
            <input
              type="text"
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="Ask across installed ZIMs..."
              className="flex-1 min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send local query"
              className="inline-flex items-center justify-center w-[44px] h-[44px] rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_upward
              </span>
            </button>
          </form>
        </section>

        {/* Media & Reading Controls */}
        <section className="hidden lg:flex bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex-col gap-gutter-md">
          <h2 className="font-title text-title-md text-on-surface">Work with this article</h2>
          <label className="flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-on-surface">Diagram zoom</span>
              <span className="font-mono text-mono-md text-primary tabular-nums">
                {preferences.diagramZoomPercent}%
              </span>
            </div>
            <input
              type="range"
              min={75}
              max={200}
              value={preferences.diagramZoomPercent}
              onChange={(e) =>
                updatePreferences({ diagramZoomPercent: Number(e.target.value) })
              }
              className="w-full h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setDyndonSourceZims([article.zimId]);
              navigate('D01', { zimId: article.zimId });
            }}
            className="flex items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-md py-gutter-sm hover:bg-surface-container-high transition-colors text-left"
          >
            <span className="font-label text-label-lg text-on-surface">Open in DynDon to adjust depth</span>
            <span className="material-symbols-outlined text-on-surface-variant text-[18px]" aria-hidden="true">
              chevron_right
            </span>
          </button>
        </section>
      </div>
    </div>
  );
};
