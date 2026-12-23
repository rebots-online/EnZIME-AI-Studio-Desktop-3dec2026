import React, { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { PictorialFrame, TWEENED } from '../lib/pictorial';

const STEP_MS = 2600;
const MOVE_MS = 900;

function prefersStill(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Slides shapes that share an id to their place in the next keyframe, then shows that keyframe. */
function moveTo(stage: HTMLElement, nextSvg: string, onDone: () => void): () => void {
  const current = stage.querySelector('svg');
  const holder = document.createElement('div');
  holder.innerHTML = nextSvg;
  const next = holder.querySelector('svg');
  if (!current || !next || prefersStill()) {
    stage.innerHTML = nextSvg;
    onDone();
    return () => {};
  }
  const plans: Array<(t: number) => void> = [];
  current.querySelectorAll<SVGElement>('[id]').forEach((shape) => {
    const target = next.querySelector<SVGElement>(`[id="${CSS.escape(shape.id)}"]`);
    if (!target) {
      plans.push((t) => shape.setAttribute('opacity', String(1 - t)));
      return;
    }
    for (const name of TWEENED) {
      const from = parseFloat(shape.getAttribute(name) ?? '');
      const to = parseFloat(target.getAttribute(name) ?? '');
      if (Number.isFinite(from) && Number.isFinite(to) && from !== to) {
        plans.push((t) => shape.setAttribute(name, String(from + (to - from) * t)));
      }
    }
  });
  let frame = 0;
  const started = performance.now();
  const tick = (now: number) => {
    const linear = Math.min(1, (now - started) / MOVE_MS);
    const eased = linear < 0.5 ? 2 * linear * linear : 1 - Math.pow(-2 * linear + 2, 2) / 2;
    plans.forEach((plan) => plan(eased));
    if (linear < 1) {
      frame = requestAnimationFrame(tick);
    } else {
      stage.innerHTML = nextSvg;
      onDone();
    }
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

/** A pictorial from a ZIM article: plays its keyframes, or lays them out as numbered stills. */
const Pictorial: React.FC<{ frames: PictorialFrame[]; caption: string; anchor?: string }> = ({
  frames,
  caption,
  anchor,
}) => {
  const clean = useMemo(
    () =>
      frames.map((frame) => ({
        name: frame.name,
        svg: DOMPurify.sanitize(frame.svg, { USE_PROFILES: { svg: true } }),
      })),
    [frames]
  );
  const stage = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(() => !prefersStill());
  const [stills, setStills] = useState(() => prefersStill());

  useEffect(() => {
    if (!stage.current || stills) return;
    return moveTo(stage.current, clean[step]?.svg ?? '', () => {});
  }, [step, clean, stills]);

  useEffect(() => {
    if (!playing || stills || clean.length < 2) return;
    const timer = window.setInterval(() => setStep((s) => (s + 1) % clean.length), STEP_MS);
    return () => window.clearInterval(timer);
  }, [playing, stills, clean.length]);

  const go = (to: number) => {
    setPlaying(false);
    setStep((to + clean.length) % clean.length);
  };
  const button =
    'inline-flex items-center justify-center min-h-[36px] min-w-[36px] px-gutter-xs rounded border border-outline-variant bg-surface-container text-on-surface-variant hover:border-primary';

  return (
    <figure
      data-semantic-anchor={anchor}
      className="canvas-block bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm text-on-surface"
    >
      {!stills && (
        <div className="print:hidden flex flex-col gap-gutter-sm">
          <div ref={stage} className="w-full [&_svg]:w-full [&_svg]:h-auto" aria-hidden="true" />
          <p className="text-body-sm font-medium text-on-surface" aria-live="polite">
            {step + 1} of {clean.length} · {clean[step]?.name}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className={button} onClick={() => go(step - 1)} aria-label="Previous step">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_left</span>
            </button>
            <button
              type="button"
              className={button}
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause' : 'Play'}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {playing ? 'pause' : 'play_arrow'}
              </span>
            </button>
            <button type="button" className={button} onClick={() => go(step + 1)} aria-label="Next step">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_right</span>
            </button>
            <button type="button" className={`${button} text-label-md`} onClick={() => setStills(true)}>
              Show every step
            </button>
          </div>
        </div>
      )}
      {/* The stills: shown on request, when motion is turned off on the device, and always on paper. */}
      <ol className={`${stills ? 'grid' : 'hidden'} print:grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm list-none p-0 m-0`}>
        {clean.map((frame, index) => (
          <li key={frame.name} className="flex flex-col gap-1">
            <div className="[&_svg]:w-full [&_svg]:h-auto" dangerouslySetInnerHTML={{ __html: frame.svg }} />
            <span className="text-body-sm text-on-surface">
              {index + 1}. {frame.name}
            </span>
          </li>
        ))}
      </ol>
      {stills && (
        <button type="button" className={`${button} text-label-md self-start print:hidden`} onClick={() => setStills(false)}>
          Play as animation
        </button>
      )}
      <figcaption className="text-body-sm text-on-surface-variant">{caption}</figcaption>
    </figure>
  );
};

export default Pictorial;
