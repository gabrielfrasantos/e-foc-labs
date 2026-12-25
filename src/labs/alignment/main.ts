import '@fontsource-variable/literata';
import { measureSwing } from '../../metrics/settling';
import { AlignmentBench } from '../../scene/alignmentBench';
import type { AlignmentSample, Hold } from '../../sim/alignment';
import { restPosition, swingFrequency } from '../../theory/alignment';
import { drawChart } from '../../ui/chart';
import { createScene, element, input } from '../../ui/dom';
import { Playback } from '../../ui/playback';
import { bindScrub } from '../../ui/scrub';
import { placeTags } from '../../ui/tags';
import type { CaseName, Outcome } from './experiment';
import { caseNames, limitMs, motor, pullToZero, tryTest } from './experiment';

const axis = { start: 0, end: limitMs, ticks: [0, 125, 250, 375, 500], unit: ' ms' };
const caseLabels: Record<CaseName, string> = {
  rests: 'Voltage held, comes to rest',
  swings: 'Current held, keeps swinging',
  balanced: 'Starts balanced at 45°',
  unplugged: 'Encoder unplugged',
};

const degrees = (radians: number) => (radians * 180) / Math.PI;
const radians = (value: number) => (value * Math.PI) / 180;
const number = (value: number, digits: number) => value.toFixed(digits).replace(/^-(0\.?0*)$/, '$1').replace('-', '−');
const holdOf = () => document.querySelector<HTMLInputElement>('input[name=hold]:checked')!.value as Hold;

let run: readonly AlignmentSample[] = [];
const playback = new Playback({ start: axis.start, end: axis.end, perSecond: 1000 / 40 }, refresh);
const bench = createScene(element('stage'), () => {
  const created: AlignmentBench = new AlignmentBench(element<HTMLCanvasElement>('scene'), () => placeTags((anchor) => created.locate(anchor)));
  return created;
});

const startAngle = () => radians(input('start').valueAsNumber);
const isBalanced = () => input('start').valueAsNumber === 45;

function setUp(): void {
  const current = input('current').valueAsNumber;
  run = pullToZero(holdOf(), current, startAngle());
  element('start-out').textContent = `${input('start').value}°`;
  element('current-out').textContent = `${current.toFixed(1)} A`;
  bench?.setPull(current, motor.polePairs);
  fillTable();
  refresh();
}

function sampleAt(timeMs: number): AlignmentSample {
  const before = run[Math.floor(timeMs)]!;
  const after = run[Math.ceil(timeMs)]!;
  return { timeMs, angle: before.angle + (after.angle - before.angle) * (timeMs % 1), currents: before.currents };
}

function refresh(): void {
  const now = sampleAt(playback.position);
  element('play').textContent = playback.buttonLabel;
  input('time').value = String(Math.round(playback.position));
  element('clock').textContent = `${playback.position.toFixed(0)} ms`;
  bench?.show(now);
  showFigures();
  drawCharts();
}

function showFigures(): void {
  const done = playback.finished;
  const { frequency, remaining } = measureSwing(run.map(({ angle }) => angle), isBalanced() ? startAngle() : restPosition(motor, startAngle()));
  element('end').textContent = done ? `${number(degrees(run.at(-1)!.angle), 1)}°` : '–';
  element('frequency').textContent = done ? (frequency?.toFixed(1) ?? 'none') : '–';
  element('remaining').textContent = done ? `${number(degrees(remaining), 1)}°` : '–';
  element('rest-check').textContent = done ? checkRest(input('guess-rest').valueAsNumber) : '';
  element('swing-check').textContent = done ? checkSwing(input('guess-swing').valueAsNumber) : '';
}

function checkRest(guess: number): string {
  if (Number.isNaN(guess)) return '';
  if (isBalanced()) return `It stayed at 45°, halfway between two resting places.`;
  const rest = degrees(restPosition(motor, startAngle()));
  return Math.abs(guess - rest) < 2 ? `Right, the nearest resting place is ${rest}°.` : `Not quite. The nearest resting place is ${rest}°.`;
}

function checkSwing(guess: number): string {
  if (Number.isNaN(guess)) return '';
  const formula = swingFrequency(motor, input('current').valueAsNumber);
  const near = (value: number) => Math.abs(guess - value) < 0.12 * value;
  if (near(formula)) return `Right. The formula gives ${formula.toFixed(1)}.`;
  return near(formula / Math.sqrt(motor.polePairs)) ? 'Half of the real value: the pole pairs are missing.' : `Not quite. The formula gives ${formula.toFixed(1)}.`;
}

const movement = (index: number) => (index === 0 ? 0 : Math.abs(degrees(run[index]!.angle - run[index - 1]!.angle)));

function drawCharts(): void {
  const angles = run.map(({ timeMs, angle }) => ({ x: timeMs, value: degrees(angle) }));
  const rest = degrees(restPosition(motor, startAngle()));
  const reach = Math.max(...angles.map(({ value }) => Math.abs(value - rest)), 5);
  drawChart(element<SVGSVGElement>('angle-chart'), {
    title: 'Rotor angle', unit: '°', height: 230, axis, playhead: playback.position, digits: 0, showAxis: false,
    range: [rest - 1.15 * reach, rest + 1.15 * reach], reference: rest, band: 0,
    traces: [{ colour: '--speed', points: angles }],
  });
  const moves = run.map(({ timeMs }, i) => ({ x: timeMs, value: movement(i) }));
  drawChart(element<SVGSVGElement>('motion-chart'), {
    title: 'What the test sees: movement in one millisecond', unit: '°', height: 140, axis, playhead: playback.position, digits: 1, showAxis: true,
    range: [0, Math.max(1.15 * Math.max(...moves.map(({ value }) => value)), 0.5)],
    traces: [{ colour: '--current', points: moves }],
  });
}

function fillTable(): void {
  element('rows').innerHTML = run.map(({ timeMs, angle }, i) => (i % 5 === 0 ? `<tr><td>${timeMs}</td><td>${number(degrees(angle), 2)}</td><td>${movement(i).toFixed(3)}</td></tr>` : '')).join('');
}

function showVerdicts(): void {
  const still = 10 ** input('still').valueAsNumber;
  const test = { stillPerMs: radians(still), windowMs: input('window').valueAsNumber, moveFieldFirst: input('first').checked };
  element('still-out').textContent = `${still.toPrecision(2)}° per ms`;
  element('window-out').textContent = `${test.windowMs} ms`;
  const results = caseNames.map((name) => ({ name, outcome: tryTest(name, test) }));
  element('verdicts').innerHTML = results.map(({ name, outcome }) =>
    `<li><strong>${caseLabels[name]}</strong><span class="why number soft">${describe(name, outcome)}</span><span class="call ${outcome.correct ? 'pass">✓ Good' : 'fail">✗ Bad'}</span></li>`).join('');
  element('conclusion').textContent = conclude(results.map(({ outcome }) => outcome));
}

function describe(name: CaseName, { settledMs, error }: Outcome): string {
  if (settledMs === undefined) return 'no answer';
  if (name === 'unplugged') return `accepted after ${settledMs} ms, but nothing was measured`;
  return `accepted after ${settledMs} ms, ${number(degrees(error), 1)}° electrical off`;
}

function conclude(outcomes: readonly Outcome[]): string {
  const accepted = outcomes.filter(({ correct, settledMs }) => !correct && settledMs !== undefined).length;
  if (accepted > 0) return `This test accepts ${accepted === 1 ? 'one wrong angle' : `${['', '', 'two', 'three', 'four'][accepted]} wrong angles`}.`;
  if (outcomes.some(({ correct }) => !correct)) return 'It accepts nothing wrong, but it also refuses a motor that could be aligned.';
  return 'Right angle or no answer, on all four. This test is worth trusting.';
}

function readAt(timeMs: number): string | undefined {
  if (timeMs > playback.position) return undefined;
  return `${timeMs} ms: ${number(degrees(run[timeMs]!.angle), 2)}°, moved ${movement(timeMs).toFixed(2)}° in 1 ms`;
}

function bind(): void {
  element('play').addEventListener('click', () => playback.toggle());
  input('time').addEventListener('input', () => playback.seek(input('time').valueAsNumber));
  for (const id of ['start', 'current']) input(id).addEventListener('input', setUp);
  for (const id of ['guess-rest', 'guess-swing']) input(id).addEventListener('input', showFigures);
  for (const id of ['still', 'window', 'first']) input(id).addEventListener('input', showVerdicts);
  document.querySelectorAll('input[name=hold]').forEach((radio) => radio.addEventListener('change', setUp));
  bindScrub({ plots: element('plots'), chart: element<SVGSVGElement>('angle-chart'), tip: element('tip'), axis, seek: (timeMs) => playback.seek(timeMs), read: readAt });
  const layout = new ResizeObserver(() => { bench?.resize(); drawCharts(); });
  layout.observe(element('stage'));
  layout.observe(element('plots'));
}

bind();
setUp();
showVerdicts();
