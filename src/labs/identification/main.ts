import '@fontsource-variable/literata';
import type { WindingAnchor } from '../../scene/windingBench';
import { WindingBench } from '../../scene/windingBench';
import type { WindingSample } from '../../sim/winding';
import type { Trace } from '../../ui/chart';
import { drawChart } from '../../ui/chart';
import { createScene, element, input } from '../../ui/dom';
import { Playback } from '../../ui/playback';
import { bindScrub } from '../../ui/scrub';
import { placeTags } from '../../ui/tags';
import type { CheckName, EntryName, Findings, MeasurementName } from './experiment';
import { deviation, durations, entries, entryNames, measure, rejectedBy, runMeasurement, samples, supplyVolts, turningSpeed } from './experiment';

const percent = { start: 0, end: 100, ticks: [], unit: '' };
const supplyWords = { reading: 'Resistance between the clips, Ω', timing: 'Time to 63 % of the final current, ms', phase: 'Resistance of one winding, Ω', digits: 2, frequencyDigits: 2, tolerance: 0.03, timingTolerance: 0.04 };
const turnedWords = { reading: 'Highest voltage between two wires, V', timing: 'Frequency of the voltage, Hz', phase: 'Magnet strength of one winding, mWb', digits: 2, frequencyDigits: 0, tolerance: 0.15, timingTolerance: 2 };
const checkLabels: Record<CheckName, string> = { settled: 'final current', timeConstant: 'time constant', rise: 'rise time', voltage: 'voltage' };
const entryLabels: Record<EntryName, string> = {
  right: '0.36 Ω, 0.20 mH, 6.4 mWb',
  doubled: '0.72 Ω, 0.40 mH, 6.4 mWb',
  inductance: '0.36 Ω, 0.40 mH, 6.4 mWb',
  flux: '0.36 Ω, 0.20 mH, 11.1 mWb',
};

const fixed = (value: number, digits: number) => value.toFixed(digits).replace(/^-(0\.?0*)$/, '$1').replace('-', '−');
const chosen = () => document.querySelector<HTMLInputElement>('input[name=measurement]:checked')!.value as MeasurementName;
const words = () => (chosen() === 'turned' ? turnedWords : supplyWords);

let run: readonly WindingSample[] = [];
let findings: Findings = { reading: 0, timing: 0, perPhase: 0 };
const playback = new Playback({ start: percent.start, end: percent.end, perSecond: 16 }, refresh);
const bench = createScene(element('stage'), () => {
  const created: WindingBench = new WindingBench(element<HTMLCanvasElement>('scene'), () => placeTags((anchor) => created.locate(anchor as WindingAnchor)), 2);
  return created;
});

function setUp(): void {
  const name = chosen();
  run = runMeasurement(name);
  findings = measure(name, run);
  bench?.setUp({ clamped: name !== 'turned', joined: name === 'joined', fullScale: name === 'turned' ? 5 : 2 });
  const { reading, timing, phase } = words();
  element('reading-label').textContent = element('reading-name').textContent = reading;
  element('timing-label').textContent = element('timing-name').textContent = timing;
  element('phase-name').textContent = phase;
  fillTable();
  refresh();
}

const sampleAt = (position: number) => run[Math.min(Math.round((position / 100) * samples), samples)]!;
const readingOf = ({ currents, between }: WindingSample) => (chosen() === 'turned' ? between : currents.a);

function refresh(): void {
  const now = sampleAt(playback.position);
  const turned = chosen() === 'turned';
  element('play').textContent = playback.buttonLabel;
  input('time').value = String(playback.position);
  element('clock').textContent = `${now.timeMs.toFixed(turned ? 1 : 2)} ms`;
  element('meter-tag').textContent = turned ? `${fixed(now.between, 2)} V` : `${fixed(now.currents.a, 2)} A at ${supplyVolts} V`;
  bench?.show({ angle: turned ? (turningSpeed * now.timeMs) / 1000 : 0, currents: now.currents, charges: now.charges, reading: readingOf(now) });
  showFigures();
  draw();
}

function showFigures(): void {
  const { digits, frequencyDigits, tolerance, timingTolerance } = words();
  const turned = chosen() === 'turned';
  const shown = (text: string) => (playback.finished ? text : '–');
  element('reading').textContent = shown(fixed(findings.reading, digits));
  element('timing').textContent = shown(fixed(findings.timing, frequencyDigits));
  element('phase').textContent = shown(turned ? fixed(1000 * findings.perPhase, 1) : fixed(findings.perPhase, 2));
  compare('guess-reading', 'reading-check', findings.reading, tolerance, `${fixed(findings.reading, digits)} ${turned ? 'V' : 'Ω'}.`);
  compare('guess-timing', 'timing-check', findings.timing, timingTolerance, `${fixed(findings.timing, frequencyDigits)} ${turned ? 'Hz' : 'ms'}.`);
}

function compare(guessId: string, checkId: string, expected: number, tolerance: number, text: string): void {
  const guess = input(guessId).valueAsNumber;
  const close = Math.abs(guess - expected) <= tolerance;
  element(checkId).textContent = !playback.finished || Number.isNaN(guess) ? '' : `${close ? 'Right:' : 'Not quite. It is'} ${text}`;
}

function draw(): void {
  const turned = chosen() === 'turned';
  const end = durations[chosen()];
  const trace = (colour: string, read: (sample: WindingSample) => number, label?: string): Trace => ({ colour, points: run.map((sample) => ({ x: sample.timeMs, value: read(sample) })), ...(label && { label }) });
  const axis = { start: 0, end, ticks: [0, 1, 2, 3, 4].map((quarter) => (quarter * end) / 4), unit: ' ms' };
  drawChart(element<SVGSVGElement>('chart'), {
    title: turned ? 'Voltage' : 'Current in wire a', unit: turned ? 'V' : 'A', height: 240, axis, playhead: (playback.position / 100) * end, digits: turned ? 0 : 1, showAxis: true, keyWidth: 134,
    range: turned ? [-5.5, 5.5] : [0, 2],
    marks: turned || !playback.finished ? [] : [{ x: findings.timing, label: '63 %', row: 0 }],
    traces: turned ? [trace('--phase-a', ({ single }) => single, 'winding a alone'), trace('--current', ({ between }) => between, 'a against b')] : [trace('--current', ({ currents }) => currents.a)],
  });
}

function fillTable(): void {
  const turned = chosen() === 'turned';
  const names = turned ? ['a against b, V', 'winding a, V'] : ['Wire a, A', 'Wire b, A', 'Wire c, A'];
  element('columns').innerHTML = ['Time, ms', ...names].map((name) => `<th>${name}</th>`).join('');
  element('rows').innerHTML = run.filter((_, i) => i % 5 === 0).map(({ timeMs, currents, between, single }) => {
    const cells = turned ? [between, single] : [currents.a, currents.b, currents.c];
    return `<tr><td>${timeMs.toFixed(2)}</td>${cells.map((cell) => `<td>${fixed(cell, 2)}</td>`).join('')}</tr>`;
  }).join('');
}

function showVerdicts(): void {
  const checks = [...document.querySelectorAll<HTMLInputElement>('input[name=check]:checked')].map(({ value }) => value as CheckName);
  const results = entryNames.map((entry) => ({ entry, rejected: rejectedBy(entry, checks) }));
  element('verdicts').innerHTML = results.map(({ entry, rejected }) => {
    const correct = (rejected === undefined) === (entries[entry] === entries.right);
    const why = rejected ? `rejected: ${checkLabels[rejected]} ${fixed(100 * deviation(entry, rejected), 0)} %` : 'accepted';
    return `<li><strong class="number">${entryLabels[entry]}</strong><span class="why number soft">${why}</span><span class="call ${correct ? 'pass">✓ Good' : 'fail">✗ Bad'}</span></li>`;
  }).join('');
  element('conclusion').textContent = conclude(results.filter(({ entry, rejected }) => entry !== 'right' && !rejected).length, checks.length);
}

function conclude(missed: number, used: number): string {
  if (missed > 0) return `${missed === 1 ? 'One wrong entry gets' : `${missed} wrong entries get`} into a drive.`;
  if (used > 3) return 'You find all three, but one of your checks never finds anything.';
  return 'You find all three, and every check is needed.';
}

function readAt(position: number): string | undefined {
  if (position > playback.position) return undefined;
  const sample = sampleAt(position);
  if (chosen() === 'turned') return `${sample.timeMs.toFixed(1)} ms: a against b ${fixed(sample.between, 2)} V, winding a ${fixed(sample.single, 2)} V`;
  return `${sample.timeMs.toFixed(2)} ms: ${fixed(sample.currents.a, 2)} A`;
}

function bind(): void {
  element('play').addEventListener('click', () => playback.toggle());
  input('time').addEventListener('input', () => playback.seek(input('time').valueAsNumber));
  document.querySelectorAll('input[name=measurement]').forEach((radio) => radio.addEventListener('change', () => {
    for (const id of ['guess-reading', 'guess-timing']) input(id).value = '';
    playback.seek(0);
    setUp();
  }));
  for (const id of ['guess-reading', 'guess-timing']) input(id).addEventListener('input', showFigures);
  document.querySelectorAll('input[name=check]').forEach((box) => box.addEventListener('change', showVerdicts));
  bindScrub({ plots: element('plots'), chart: element<SVGSVGElement>('chart'), tip: element('tip'), axis: percent, seek: (position) => playback.seek(position), read: readAt });
  const layout = new ResizeObserver(() => { bench?.resize(); draw(); });
  layout.observe(element('stage'));
  layout.observe(element('plots'));
}

setUp();
bind();
showVerdicts();
