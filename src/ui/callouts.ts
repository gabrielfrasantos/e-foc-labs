import type { Anchor } from '../scene/bench';

// Draws a leader line from each label to the part it names.
export class Callouts {
  private readonly labels: HTMLElement[];

  constructor(private readonly stage: HTMLElement, private readonly svg: SVGSVGElement) {
    this.labels = [...stage.querySelectorAll<HTMLElement>('[data-anchor]')];
  }

  update(locate: (anchor: Anchor) => { x: number; y: number }): void {
    const stage = this.stage.getBoundingClientRect();
    this.svg.innerHTML = this.labels.map((label) => {
      const { x, y } = locate(label.dataset['anchor'] as Anchor);
      const box = label.getBoundingClientRect();
      const startX = (label.classList.contains('right') ? box.left - 6 : box.right + 6) - stage.left;
      const startY = box.top + 10 - stage.top;
      return `<path d="M${startX} ${startY}L${x} ${y}"/><circle cx="${x}" cy="${y}" r="3"/>`;
    }).join('');
  }
}
