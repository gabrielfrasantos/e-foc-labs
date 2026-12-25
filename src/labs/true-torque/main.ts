import '@fontsource-variable/literata';
import type { ScaleAnchor } from '../../scene/scaleBench';
import { ScaleBench } from '../../scene/scaleBench';
import type { StallSample } from '../../sim/stall';
import { samplePeriodMs } from '../../sim/stall';
import { shaftTorque } from '../../theory/trueTorque';
import { drawChart } from '../../ui/chart';
import { createScene, element, input } from '../../ui/dom';
import { Playback } from '../../ui/playback';
import { bindScrub } from '../../ui/scrub';
import { placeTags } from '../../ui/tags';
import type { DriveName, InstrumentName, Outcome } from './experiment';
import { driveNames, durationMs, instruments, motor, request, requestedTorque, runStall, testDrive } from './experiment';

const axis = { start: 0, end: durationMs, ticks: [0, 25, 50, 75, 100], unit: ' ms' };
const driveLabels: Record<DriveName, string> = {
  healthy: 'Healthy',
  angle: 'Angle off by 25°',
  sensors: 'Sensors read 20 % high',
  magnets: 'Magnets lost 15 %',
};

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const fixed = (value: number, digits: number) => value.toFixed(digits).replace(/^-(0\.?0*)$/, '$1').replace('-', '−');
const errorOf = () => input('error').valueAsNumber;
const gainOf = () => input('gain').valueAsNumber / 100;

let run: readonly StallSample[] = [];
const playback = new Playback({ start: axis.start, end: axis.end, perSecond: 1000 / 20 }, refresh);
const bench = createScene(element('stage'), () => {
  const created: ScaleBench = new ScaleBench(element<HTMLCanvasElement>('scene'), () => placeTags((anchor) => created.locate(anchor as ScaleAnchor)), 0.25, request);
  return created;
});

function setUp(): void {
  run = runStall(errorOf(), gainOf());
  element('error-out').textContent = `${errorOf()}°`;
  element('gain-out').textContent = input('gain').value === '100' ? 'correctly' : `${input('gain').value} % of the real current`;
  element('believed-tag').hidden = errorOf() === 0;
  bench?.setBelief(radians(errorOf()) / motor.polePairs);
  fillTable();
  refresh();
}

const sampleAt = (timeMs: number) => run[Math.min(Math.round(timeMs / samplePeriodMs), run.length - 1)]!;

function refresh(): void {
  const now = sampleAt(playback.position);
  element('play').textContent = playback.buttonLabel;
  input('time').value = String(playback.position);
  element('clock').textContent = `${playback.position.toFixed(0)} ms`;
  element('scale-tag').textContent = `scale: ${fixed(now.trueTorque, 3)} N·m`;
  element('controller-tag').textContent = `controller: ${fixed(now.seenTorque, 3)} N·m`;
  bench?.show(now);
  showFigures();
  drawCharts();
}

function showFigures(): void {
  const { seenCurrent, trueCurrent, trueTorque } = run.at(-1)!;
  const shown = (text: string) => (playback.finished ? text : '–');
  element('logged').textContent = shown(fixed(seenCurrent, 2));
  element('real').textContent = shown(fixed(trueCurrent, 2));
  element('torque').textContent = shown(fixed(trueTorque, 3));
  compare('guess-log', 'log-check', request, 0.05, `The log says ${request.toFixed(2)} A, as requested.`);
  const expected = shaftTorque(motor, request, radians(errorOf()), gainOf());
  compare('guess-torque', 'torque-check', expected, 0.005, `The formula gives ${fixed(expected, 3)} N·m.`);
}

function compare(guessId: string, checkId: string, expected: number, tolerance: number, text: string): void {
  const guess = input(guessId).valueAsNumber;
  const close = Math.abs(guess - expected) <= tolerance;
  element(checkId).textContent = !playback.finished || Number.isNaN(guess) ? '' : `${close ? 'Right.' : 'Not quite.'} ${text}`;
}

function drawCharts(): void {
  const trace = (part: 'seenCurrent' | 'trueCurrent' | 'seenTorque' | 'trueTorque') => run.map((sample) => ({ x: sample.timeMs, value: sample[part] }));
  const { trueCurrent, trueTorque } = run.at(-1)!;
  drawChart(element<SVGSVGElement>('current-chart'), {
    title: 'Current that makes torque', unit: 'A', height: 200, axis, playhead: playback.position, digits: 0, showAxis: false, keyWidth: 70,
    range: [Math.min(1.1 * trueCurrent, 0), 1.15 * Math.max(request, trueCurrent)],
    traces: [{ colour: '--speed', label: 'log', points: trace('seenCurrent') }, { colour: '--current', label: 'real', points: trace('trueCurrent') }],
  });
  drawChart(element<SVGSVGElement>('torque-chart'), {
    title: 'Torque', unit: 'N·m', height: 200, axis, playhead: playback.position, digits: 2, showAxis: true, keyWidth: 92,
    range: [Math.min(1.1 * trueTorque, 0), 1.15 * Math.max(requestedTorque, trueTorque)],
    traces: [{ colour: '--speed', label: 'calculated', points: trace('seenTorque') }, { colour: '--current', label: 'on the shaft', points: trace('trueTorque') }],
  });
}

function fillTable(): void {
  element('rows').innerHTML = run.map((sample, i) => {
    if (i % 5 !== 0) return '';
    const cells = [fixed(sample.seenCurrent, 2), fixed(sample.trueCurrent, 2), fixed(sample.seenTorque, 3), fixed(sample.trueTorque, 3)];
    return `<tr><td>${sample.timeMs.toFixed(1)}</td>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
  }).join('');
}

function showVerdicts(): void {
  const limit = input('limit').valueAsNumber;
  element('limit-out').textContent = `${limit} %`;
  const instrument = element<HTMLSelectElement>('instrument').value as InstrumentName;
  const { unit, digits } = instruments[instrument];
  const results = driveNames.map((name) => ({ name, ...testDrive(name, instrument, limit / 100) }));
  element('verdicts').innerHTML = results.map(({ name, reading, deviation, passed, correct }) =>
    `<li><strong>${driveLabels[name]}: ${passed ? 'passed' : 'rejected'}</strong><span class="why number soft">reads ${reading.toFixed(digits)} ${unit}, ${fixed(100 * deviation, 1)} %</span><span class="call ${correct ? 'pass">✓ Good' : 'fail">✗ Bad'}</span></li>`).join('');
  element('conclusion').textContent = conclude(results);
}

function conclude(outcomes: readonly Outcome[]): string {
  const missed = outcomes.filter(({ passed, correct }) => passed && !correct).length;
  if (missed > 0) return `You ship ${missed === 1 ? 'a faulty drive' : `${missed} faulty drives`}.`;
  if (outcomes.some(({ correct }) => !correct)) return 'You ship nothing faulty, but you also throw away a healthy drive.';
  return 'Only the healthy drive passes. This inspection does its job.';
}

function readAt(timeMs: number): string | undefined {
  if (timeMs > playback.position) return undefined;
  const { seenCurrent, trueCurrent, trueTorque } = sampleAt(timeMs);
  return `${timeMs} ms: log ${fixed(seenCurrent, 2)} A, real ${fixed(trueCurrent, 2)} A, ${fixed(trueTorque, 3)} N·m`;
}

function bind(): void {
  element('play').addEventListener('click', () => playback.toggle());
  input('time').addEventListener('input', () => playback.seek(input('time').valueAsNumber));
  for (const id of ['error', 'gain']) input(id).addEventListener('input', setUp);
  for (const id of ['guess-log', 'guess-torque']) input(id).addEventListener('input', showFigures);
  for (const id of ['instrument', 'limit']) element(id).addEventListener('input', showVerdicts);
  bindScrub({ plots: element('plots'), chart: element<SVGSVGElement>('current-chart'), tip: element('tip'), axis, seek: (timeMs) => playback.seek(timeMs), read: readAt });
  const layout = new ResizeObserver(() => { bench?.resize(); drawCharts(); });
  layout.observe(element('stage'));
  layout.observe(element('plots'));
}

bind();
setUp();
showVerdicts();
