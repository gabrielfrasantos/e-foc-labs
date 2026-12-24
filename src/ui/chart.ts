export interface Point {
  readonly timeMs: number;
  readonly value: number;
}

export interface ChartModel {
  readonly title: string;
  readonly unit: string;
  readonly colour: string; // a CSS custom property
  readonly height: number;
  readonly trace: readonly Point[];
  readonly playheadMs: number;
  readonly range: readonly [low: number, high: number];
  readonly digits: number;
  readonly reference?: number;
  readonly band?: number;
  readonly theory?: readonly Point[];
  readonly marks?: readonly { readonly timeMs: number; readonly label: string; readonly row: number }[];
  readonly showTimeAxis: boolean;
}

export const chartStartMs = -50;
export const chartEndMs = 400;
const margin = { left: 52, right: 14, top: 30, bottom: 8 };

export const timeAt = (offsetX: number, width: number) => {
  const plot = width - margin.left - margin.right;
  const time = chartStartMs + ((offsetX - margin.left) / plot) * (chartEndMs - chartStartMs);
  return Math.min(Math.max(time, chartStartMs), chartEndMs);
};

export function tickValues([low, high]: readonly [number, number], count: number): number[] {
  const rough = (high - low) / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rough)!;
  const first = Math.ceil(low / step);
  return Array.from({ length: Math.floor(high / step) - first + 1 }, (_, i) => (first + i) * step);
}

export function drawChart(svg: SVGSVGElement, model: ChartModel): void {
  const width = svg.clientWidth;
  const height = model.height + (model.showTimeAxis ? 22 : 0);
  const [low, high] = model.range;
  const right = width - margin.right;
  const bottom = model.height - margin.bottom;
  const x = (time: number) => margin.left + ((time - chartStartMs) / (chartEndMs - chartStartMs)) * (right - margin.left);
  const y = (value: number) => bottom - ((value - low) / (high - low)) * (bottom - margin.top);
  const inside = (value: number) => Math.min(Math.max(value, low), high);
  const path = (points: readonly Point[]) => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.timeMs).toFixed(1)} ${y(inside(p.value)).toFixed(1)}`).join('');

  const grid = tickValues(model.range, model.height > 180 ? 5 : 3).map((value) => `<path class="grid" d="M${margin.left} ${y(value)}H${right}"/><text class="tick" x="${margin.left - 8}" y="${y(value) + 4}" text-anchor="end">${value.toFixed(model.digits)}</text>`);
  const times = (width < 480 ? [0, 200, 400] : [0, 100, 200, 300, 400]).map((time) => `<path class="grid" d="M${x(time)} ${margin.top}V${bottom}"/>${model.showTimeAxis ? `<text class="tick" x="${x(time)}" y="${height - 6}" text-anchor="${time === 400 ? 'end' : 'middle'}">${time} ms</text>` : ''}`);
  const band = model.reference === undefined || model.band === undefined ? '' : bandMarkup(model.reference, model.band);
  const shown = model.trace.filter(({ timeMs }) => timeMs >= chartStartMs && timeMs <= model.playheadMs);
  const head = shown.at(-1);

  function bandMarkup(reference: number, halfBand: number): string {
    const top = y(inside(reference + halfBand));
    return `<rect class="band" x="${margin.left}" y="${top}" width="${right - margin.left}" height="${Math.max(y(inside(reference - halfBand)) - top, 1)}"/><path class="reference" d="M${margin.left} ${y(reference)}H${right}"/>`;
  }

  const marks = (model.marks ?? []).map(({ timeMs, label, row }) => {
    const flip = x(timeMs) > width - 180;
    return `<path class="mark" d="M${x(timeMs)} ${margin.top}V${bottom}"/><text class="note" x="${x(timeMs) + (flip ? -6 : 6)}" y="${bottom - 8 - 18 * row}" text-anchor="${flip ? 'end' : 'start'}">${label}</text>`;
  });
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('height', String(height));
  svg.innerHTML = [
    `<text class="title" x="0" y="16">${model.title} <tspan class="unit">${model.unit}</tspan></text>`,
    ...grid, ...times, band,
    model.theory ? `<path class="theory" d="${path(model.theory)}"/>` : '',
    ...marks,
    shown.length > 1 ? `<path class="trace" stroke="var(${model.colour})" d="${path(shown)}"/>` : '',
    head ? `<circle class="head" cx="${x(head.timeMs)}" cy="${y(inside(head.value))}" r="5" fill="var(${model.colour})"/>` : '',
  ].join('');
}
