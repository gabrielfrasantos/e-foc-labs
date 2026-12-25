export interface BarSeries {
  readonly colour: string; // a CSS custom property
  readonly label: string;
  readonly values: readonly number[];
}

export interface BarModel {
  readonly title: string;
  readonly unit: string;
  readonly height: number;
  readonly names: readonly string[]; // one per group
  readonly series: readonly BarSeries[];
  readonly top: number;
  readonly keyWidth: number; // px for one series name
}

const margin = { left: 52, right: 14, top: 30, bottom: 30 };
const gap = 2;

// Groups of bars, one bar per series
export function drawBars(svg: SVGSVGElement, { title, unit, height, names, series, top, keyWidth }: BarModel): void {
  const width = svg.clientWidth;
  const right = width - margin.right;
  const bottom = height - margin.bottom;
  const y = (value: number) => bottom - (Math.min(value, top) / top) * (bottom - margin.top);
  const group = (right - margin.left) / names.length;
  const thickness = Math.min(22, (group * 0.7) / series.length);

  const levels = [0, 0.5, 1].map((share) => `<path class="grid" d="M${margin.left} ${y(share * top)}H${right}"/><text class="tick" x="${margin.left - 8}" y="${y(share * top) + 4}" text-anchor="end">${+(share * top).toFixed(1)}</text>`);
  const labels = names.map((name, i) => `<text class="tick" x="${margin.left + (i + 0.5) * group}" y="${height - 10}" text-anchor="middle">${name}</text>`);
  const bars = series.flatMap(({ colour, values }, s) => values.map((value, i) => {
    const x = margin.left + (i + 0.5) * group + (s - series.length / 2) * (thickness + gap);
    return `<rect x="${x}" y="${y(value)}" width="${thickness}" height="${bottom - y(value)}" rx="2" fill="var(${colour})"/>`;
  }));
  const keys = series.map(({ colour, label }, s) => {
    const left = right - (series.length - s) * keyWidth;
    return `<rect x="${left}" y="6" width="11" height="11" rx="2" fill="var(${colour})"/><text class="note" x="${left + 17}" y="16">${label}</text>`;
  });

  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('height', String(height));
  svg.innerHTML = [`<text class="title" x="0" y="16">${title} <tspan class="unit">${unit}</tspan></text>`, ...keys, ...levels, ...labels, ...bars].join('');
}
