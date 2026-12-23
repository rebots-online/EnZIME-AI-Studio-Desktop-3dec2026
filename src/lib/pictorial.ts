/**
 * A pictorial is a short animation stored in a ZIM article as its keyframes:
 *
 *   <figure data-block-type="pictorial">
 *     <svg data-keyframe="Step name" viewBox="…">…</svg>   (one per keyframe)
 *     <figcaption>What the picture shows</figcaption>
 *   </figure>
 *
 * Each keyframe is a complete still, so any ZIM reader shows the steps in order and a
 * printed page carries them. This app moves between keyframes: shapes that keep the same
 * id from one keyframe to the next slide to their new place.
 */
export interface PictorialFrame {
  name: string;
  svg: string;
}

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The article HTML for one pictorial. Frame SVG is written as given; names and caption are escaped. */
export function pictorialHtml(caption: string, frames: PictorialFrame[]): string {
  const stills = frames
    .map((frame) =>
      frame.svg.replace(/^<svg\b(?![^>]*data-keyframe)/, `<svg data-keyframe="${escape(frame.name)}"`)
    )
    .join('');
  return `<figure data-block-type="pictorial">${stills}<figcaption>${escape(caption)}</figcaption></figure>`;
}

/** Attributes that slide between keyframes when both hold a number. */
export const TWEENED = ['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'opacity'];
