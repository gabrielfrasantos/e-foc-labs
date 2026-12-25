import '@fontsource-variable/literata';
import type { DelayAnchor } from '../../scene/delayBench';
import { DelayBench } from '../../scene/delayBench';
import type { LoopSample } from '../../sim/delayedLoop';
import { period } from '../../sim/delayedLoop';
import { fastestLoop, phaseMargin } from '../../theory/delay';
import type { Point } from '../../ui/chart';
import { drawChart } from '../../ui/chart';
import { createScene, element, input } from '../../ui/dom';
import { Playback } from '../../ui/playback';
import { bindScrub } from '../../ui/scrub';
import { placeTags } from '../../ui/tags';
import type { Outcome, Reserve } from './experiment';
import { loopsUnderTest, measureReserve, overshootOf, periods, request, runLoop, tryApproval } from './experiment';

const periodUs = 1e6 * period;
const axis = { start: 0, end: periods * periodUs, ticks: [0, 375, 750, 1125, 1500], unit: ' µs' };

const degrees = (radians: number) => (radians * 180) / Math.PI;
const bandwidthOf = () => input('bandwidth').valueAsNumber;
const delayOf = () => Number(document.querySelector<HTMLInputElement>('input[name=delay]:checked')!.value);
const minus = (text: string) => text.replaceAll('-', '−');

let run: readonly LoopSample[] = [];
let reserve: Reserve | undefined;
const playback = new Playback({ start: axis.start, end: axis.end, perSecond: 100 }, refresh);
const bench = createScene(element('stage'), () => {
  const created: DelayBench = new DelayBench(element<HTMLCanvasElement>('scene'), () => placeTags((anchor) => created.locate(anchor as DelayAnchor)), request, 2);
  return created;
});

function setUp(): void {
  run = runLoop(bandwidthOf(), delayOf());
  reserve = measureReserve(bandwidthOf(), delayOf());
  element('bandwidth-out').textContent = `${bandwidthOf()} rad/s`;
  element('belt-tag').hidden = delayOf() === 0;
  bench?.setDelay(delayOf());
  fillTable();
  refresh();
}

// The current moves in a straight line between two samples
function currentAt(position: number): number {
  const before = run[Math.floor(position)]!.current;
  const after = run[Math.ceil(position)]!.current;
  return before + (after - before) * (position % 1);
}

function refresh(): void {
  const position = playback.position / periodUs;
  element('play').textContent = playback.buttonLabel;
  input('time').value = String(playback.position);
  element('clock').textContent = `${playback.position.toFixed(0)} µs`;
  bench?.show({ position, asked: run.map(({ asked }) => asked), current: currentAt(position) });
  showFigures();
  drawCharts();
}

function showFigures(): void {
  const done = playback.finished;
  const shown = (text: string) => (done ? text : '–');
  element('overshoot').textContent = shown(`${(100 * Math.max(overshootOf(run), 0)).toFixed(0)} %`);
  element('margin').textContent = shown(reserve ? `${degrees(reserve.margin).toFixed(0)}°` : 'none');
  element('gain').textContent = shown(reserve ? `× ${reserve.gainLeft.toFixed(1)}` : 'none');
  const margin = Math.max(degrees(phaseMargin(bandwidthOf(), delayOf())), 0);
  compare('guess-margin', 'margin-check', margin, 3, `${margin.toFixed(0)}°`);
  const limit = fastestLoop(delayOf());
  compare('guess-limit', 'limit-check', limit, 0.06 * limit, `${(100 * Math.round(limit / 100)).toFixed(0)} rad/s`);
}

function compare(guessId: string, checkId: string, expected: number, tolerance: number, text: string): void {
  const guess = input(guessId).valueAsNumber;
  const close = Math.abs(guess - expected) <= tolerance;
  element(checkId).textContent = !playback.finished || Number.isNaN(guess) ? '' : `${close ? 'Right.' : 'Not quite.'} The formula gives ${text}.`;
}

// Each voltage is held for its whole period
const held = (part: 'asked' | 'applied'): Point[] =>
  run.slice(0, periods).flatMap((sample, i) => [{ x: i * periodUs, value: sample[part] }, { x: (i + 1) * periodUs, value: sample[part] }]);

function drawCharts(): void {
  const currents = run.map(({ current }) => current);
  drawChart(element<SVGSVGElement>('current-chart'), {
    title: 'Current', unit: 'A', height: 220, axis, playhead: playback.position, digits: 0, showAxis: false,
    range: [Math.min(0, 1.1 * Math.min(...currents)), 1.1 * Math.max(...currents, 1.1 * request)], reference: request, band: 0,
    traces: [{ colour: '--current', points: currents.map((value, i) => ({ x: i * periodUs, value })) }],
  });
  const volts = run.map(({ asked }) => asked);
  drawChart(element<SVGSVGElement>('voltage-chart'), {
    title: 'Voltage', unit: 'V', height: 200, axis, playhead: playback.position, digits: 0, showAxis: true, keyWidth: 90,
    range: [Math.min(-1, 1.1 * Math.min(...volts)), 1.1 * Math.max(...volts)],
    traces: [
      { colour: '--speed', label: 'asked for', points: held('asked') },
      { colour: '--phase-a', label: 'applied', points: held('applied') },
    ],
  });
}

function fillTable(): void {
  element('rows').innerHTML = run.map(({ current, asked, applied }, i) =>
    `<tr><td>${(i * periodUs).toFixed(0)}</td>${[current, asked, applied].map((value) => `<td>${minus(value.toFixed(2))}</td>`).join('')}</tr>`).join('');
}

function showVerdicts(): void {
  const limit = input('limit').valueAsNumber;
  element('limit-out').textContent = `${limit} %`;
  const delay = Number(element<HTMLSelectElement>('where').value);
  const outcomes = loopsUnderTest.map((bandwidth) => ({ bandwidth, ...tryApproval(bandwidth, delay, limit / 100) }));
  element('verdicts').innerHTML = outcomes.map(({ bandwidth, overshoot, approved, survives }) =>
    `<li><strong>${bandwidth} rad/s: ${approved ? 'approved' : 'rejected'}</strong><span class="why number soft">overshoot ${(100 * overshoot).toFixed(0)} %, in service it ${survives ? 'settles' : 'oscillates'}</span><span class="call ${approved === survives ? 'pass">✓ Good' : 'fail">✗ Bad'}</span></li>`).join('');
  element('conclusion').textContent = conclude(outcomes);
}

function conclude(outcomes: readonly Outcome[]): string {
  const dangerous = outcomes.filter(({ approved, survives }) => approved && !survives).length;
  if (dangerous > 0) return `You approved ${dangerous === 1 ? 'a loop that oscillates' : `${dangerous} loops that oscillate`} in service.`;
  if (outcomes.some(({ approved, survives }) => survives && !approved)) return 'Nothing oscillates, but you rejected a loop that is good enough.';
  return 'Four good decisions. This approval is worth its signature.';
}

function readAt(timeUs: number): string | undefined {
  if (timeUs > playback.position) return undefined;
  const { asked, applied } = run[Math.floor(timeUs / periodUs)]!;
  return minus(`${timeUs} µs: ${currentAt(timeUs / periodUs).toFixed(2)} A, asked for ${asked.toFixed(1)} V, applied ${applied.toFixed(1)} V`);
}

function bind(): void {
  element('play').addEventListener('click', () => playback.toggle());
  input('time').addEventListener('input', () => playback.seek(input('time').valueAsNumber));
  input('bandwidth').addEventListener('input', setUp);
  document.querySelectorAll('input[name=delay]').forEach((radio) => radio.addEventListener('change', setUp));
  for (const id of ['guess-margin', 'guess-limit']) input(id).addEventListener('input', showFigures);
  for (const id of ['where', 'limit']) element(id).addEventListener('input', showVerdicts);
  bindScrub({ plots: element('plots'), chart: element<SVGSVGElement>('current-chart'), tip: element('tip'), axis, seek: (timeUs) => playback.seek(timeUs), read: readAt });
  const layout = new ResizeObserver(() => { bench?.resize(); drawCharts(); });
  layout.observe(element('stage'));
  layout.observe(element('plots'));
}

bind();
setUp();
showVerdicts();
