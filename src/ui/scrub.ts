import type { Axis } from './chart';
import { positionAt } from './chart';

export interface ScrubTarget {
  readonly plots: HTMLElement;
  readonly chart: SVGSVGElement;
  readonly tip: HTMLElement;
  readonly axis: Axis;
  readonly seek: (position: number) => void;
  // The text for a position, or nothing where the trace has not been drawn yet
  readonly read: (position: number) => string | undefined;
}

// Dragging over the charts moves the playhead. Hovering reads the values.
export function bindScrub({ plots, chart, tip, axis, seek, read }: ScrubTarget): void {
  const offset = (event: PointerEvent) => event.clientX - plots.getBoundingClientRect().left;
  const pointed = (event: PointerEvent) => Math.round(positionAt(axis, offset(event), chart.clientWidth));
  plots.addEventListener('pointerdown', (event) => seek(pointed(event)));
  plots.addEventListener('pointermove', (event) => {
    if (event.buttons === 1) seek(pointed(event));
    const text = read(pointed(event));
    tip.hidden = text === undefined;
    if (text === undefined) return;
    tip.textContent = text;
    tip.style.left = `${Math.min(Math.max(offset(event) - tip.offsetWidth / 2, 0), chart.clientWidth - tip.offsetWidth)}px`;
    tip.style.top = '-14px';
  });
  plots.addEventListener('pointerleave', () => { tip.hidden = true; });
}
