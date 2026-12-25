export interface Point {
  readonly x: number;
  readonly value: number;
}

export interface Axis {
  readonly start: number;
  readonly end: number;
  readonly ticks: readonly number[]; // every second one is dropped on a narrow screen
  readonly unit: string;
}

export interface Trace {
  readonly colour: string; // a CSS custom property
  readonly points: readonly Point[];
  readonly label?: string;
}

export interface ChartModel {
  readonly title: string;
  readonly unit: string;
  readonly height: number;
  readonly axis: Axis;
  readonly traces: readonly Trace[];
  readonly playhead: number;
  readonly range: readonly [low: number, high: number];
  readonly digits: number;
  readonly reference?: number;
  readonly band?: number;
  readonly theory?: readonly Point[];
  readonly marks?: readonly { readonly x: number; readonly label: string; readonly row: number }[];
  readonly showAxis: boolean;
  readonly keyWidth?: number; // px for one trace name
}

const margin = { left: 52, right: 14, top: 30, bottom: 8 };

export function positionAt(axis: Axis, offsetX: number, width: number): number {
  const plot = width - margin.left - margin.right;
  const position = axis.start + ((offsetX - margin.left) / plot) * (axis.end - axis.start);
  return Math.min(Math.max(position, axis.start), axis.end);
}

export function tickValues([low, high]: readonly [number, number], count: number): number[] {
  const rough = (high - low) / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rough)!;
  const first = Math.ceil(low / step);
  return Array.from({ length: Math.floor(high / step) - first + 1 }, (_, i) => (first + i) * step);
}

export function drawChart(svg: SVGSVGElement, model: ChartModel): void {
  const width = svg.clientWidth;
  const height = model.height + (model.showAxis ? 22 : 0);
  const [low, high] = model.range;
  const right = width - margin.right;
  const bottom = model.height - margin.bottom;
  const { axis } = model;
  const x = (position: number) => margin.left + ((position - axis.start) / (axis.end - axis.start)) * (right - margin.left);
  const y = (value: number) => bottom - ((Math.min(Math.max(value, low), high) - low) / (high - low)) * (bottom - margin.top);
  const path = (points: readonly Point[]) => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.x).toFixed(1)} ${y(p.value).toFixed(1)}`).join('');

  const levels = tickValues(model.range, model.height > 180 ? 5 : 3).map((value) => `<path class="grid" d="M${margin.left} ${y(value)}H${right}"/><text class="tick" x="${margin.left - 8}" y="${y(value) + 4}" text-anchor="end">${value.toFixed(model.digits).replace('-', '−')}</text>`);
  const ticks = axis.ticks.filter((_, i) => width >= 480 || i % 2 === 0);
  const columns = ticks.map((tick) => `<path class="grid" d="M${x(tick)} ${margin.top}V${bottom}"/>${model.showAxis ? `<text class="tick" x="${x(tick)}" y="${height - 6}" text-anchor="${tick === axis.end ? 'end' : 'middle'}">${String(tick).replace('-', '−')}${axis.unit}</text>` : ''}`);

  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('height', String(height));
  svg.innerHTML = [
    `<text class="title" x="0" y="16">${model.title} <tspan class="unit">${model.unit}</tspan></text>`,
    key(model.traces, width, model.keyWidth ?? 52),
    ...levels, ...columns, band(),
    model.theory ? `<path class="theory" d="${path(model.theory)}"/>` : '',
    ...marks(), ...model.traces.map(trace),
  ].join('');

  function band(): string {
    if (model.reference === undefined || model.band === undefined) return '';
    const top = y(model.reference + model.band);
    return `<rect class="band" x="${margin.left}" y="${top}" width="${right - margin.left}" height="${Math.max(y(model.reference - model.band) - top, 1)}"/><path class="reference" d="M${margin.left} ${y(model.reference)}H${right}"/>`;
  }

  function marks(): string[] {
    return (model.marks ?? []).map(({ x: position, label, row }) => {
      const flip = x(position) > width - 180;
      return `<path class="mark" d="M${x(position)} ${margin.top}V${bottom}"/><text class="note" x="${x(position) + (flip ? -6 : 6)}" y="${bottom - 8 - 18 * row}" text-anchor="${flip ? 'end' : 'start'}">${label}</text>`;
    });
  }

  function trace({ colour, points }: Trace): string {
    const shown = points.filter((point) => point.x >= axis.start && point.x <= model.playhead);
    const head = shown.at(-1);
    if (!head) return '';
    return `<path class="trace" stroke="var(${colour})" d="${path(shown)}"/><circle class="head" cx="${x(head.x)}" cy="${y(head.value)}" r="5" fill="var(${colour})"/>`;
  }
}

// Names the traces at the right of the title, in the order they are drawn
function key(traces: readonly Trace[], width: number, itemWidth: number): string {
  const named = traces.filter(({ label }) => label);
  return named.map(({ colour, label }, i) => {
    const left = width - margin.right - (named.length - i) * itemWidth;
    return `<path class="trace" stroke="var(${colour})" d="M${left} 11h16"/><text class="note" x="${left + 22}" y="16">${label}</text>`;
  }).join('');
}
