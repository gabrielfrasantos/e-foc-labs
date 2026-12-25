import '@fontsource-variable/literata';
import type { WheelAnchor } from '../../scene/wheelBench';
import { WheelBench } from '../../scene/wheelBench';
import type { WheelSample } from '../../sim/heldWheel';
import { askedWhileHeld } from '../../theory/windup';
import { drawChart } from '../../ui/chart';
import { createScene, element, input } from '../../ui/dom';
import { Playback } from '../../ui/playback';
import { bindScrub } from '../../ui/scrub';
import { placeTags } from '../../ui/tags';
import type { ControllerName, Outcome } from './experiment';
import { bandwidth, controllerNames, durationMs, fullTurn, highestAsked, lateLimit, motor, runWheel, testController, topSpeed, turnsBehind, usualTurns } from './experiment';

const axis = { start: 0, end: durationMs, ticks: [0, 500, 1000, 1500, 2000], unit: ' ms' };
const controllerLabels: Record<ControllerName, string> = { stops: `Stops at ${motor.maxCurrent} A`, never: 'Never stops', late: `Stops at ${lateLimit} A` };
const chartStep = 5; // ms

const fixed = (value: number, digits: number) => value.toFixed(digits).replace(/^-(0\.?0*)$/, '$1').replace('-', '−');
const heldOf = () => input('held').valueAsNumber;
const chosen = () => document.querySelector<HTMLInputElement>('input[name=integral]:checked')!.value as 'never' | 'stops';

let runs: Record<'never' | 'stops', readonly WheelSample[]> = { never: [], stops: [] };
const playback = new Playback({ start: axis.start, end: axis.end, perSecond: 1000 / 5 }, refresh);
const bench = createScene(element('stage'), () => {
  const created: WheelBench = new WheelBench(element<HTMLCanvasElement>('scene'), () => placeTags((anchor) => created.locate(anchor as WheelAnchor)), motor.maxCurrent);
  return created;
});

function setUp(): void {
  runs = { never: runWheel('never', usualTurns, heldOf()), stops: runWheel('stops', usualTurns, heldOf()) };
  element('held-out').textContent = `${heldOf()} ms`;
  fillTable();
  refresh();
}

const sampleAt = (timeMs: number) => runs[chosen()][Math.min(Math.round(timeMs), durationMs)]!;

function refresh(): void {
  const now = sampleAt(playback.position);
  element('play').textContent = playback.buttonLabel;
  input('time').value = String(playback.position);
  element('clock').textContent = `${playback.position.toFixed(0)} ms`;
  element('wheel-tag').textContent = `${fixed(turnsBehind(now, usualTurns), 1)} turns behind`;
  element('asked-tag').textContent = `asks for ${fixed(now.asked, 1)} A`;
  element('limit-tag').textContent = `limit ${motor.maxCurrent} A`;
  bench?.show({ ...now, requestedAngle: (usualTurns * fullTurn * now.timeMs) / 1000, held: now.timeMs < heldOf() });
  showFigures();
  drawCharts();
}

function showFigures(): void {
  const run = runs[chosen()];
  const behind = turnsBehind(run.at(-1)!, usualTurns);
  const shown = (text: string) => (playback.finished ? text : '–');
  element('asked').textContent = shown(fixed(highestAsked(run), 1));
  element('top').textContent = shown(fixed(topSpeed(run), 1));
  element('behind').textContent = shown(fixed(behind, 1));
  compare('guess-asked', 'asked-check', highestAsked(run), 0.3, `It is ${fixed(highestAsked(run), 1)} A.`);
  compare('guess-behind', 'behind-check', behind, 0.3, `It is ${fixed(behind, 1)} turns.`);
}

function compare(guessId: string, checkId: string, expected: number, tolerance: number, text: string): void {
  const guess = input(guessId).valueAsNumber;
  const close = Math.abs(guess - expected) <= tolerance;
  element(checkId).textContent = !playback.finished || Number.isNaN(guess) ? '' : `${close ? 'Right.' : 'Not quite.'} ${text}`;
}

function drawCharts(): void {
  const samples = runs[chosen()].filter((_, i) => i % chartStep === 0);
  const trace = (read: (sample: WheelSample) => number) => samples.map((sample) => ({ x: sample.timeMs, value: read(sample) }));
  const marks = heldOf() > 0 ? [{ x: heldOf(), label: 'let go', row: 0 }] : [];
  // Both controllers share the ranges, so that switching between them compares them
  drawChart(element<SVGSVGElement>('speed-chart'), {
    title: 'Speed', unit: 'turns per second', height: 220, axis, playhead: playback.position, digits: 0, showAxis: false, marks,
    range: [0, 1.1 * topSpeed(runs.never)], reference: usualTurns, band: 0,
    traces: [{ colour: '--speed', points: trace(({ speed }) => speed / fullTurn) }],
  });
  const lowest = Math.min(...runs.never.map(({ asked }) => asked), 0);
  drawChart(element<SVGSVGElement>('current-chart'), {
    title: 'Current', unit: 'A', height: 200, axis, playhead: playback.position, digits: 0, showAxis: true, marks: marks.map((mark) => ({ ...mark, label: '' })), keyWidth: 88,
    range: [1.1 * lowest, 1.1 * Math.max(highestAsked(runs.never), motor.maxCurrent)],
    traces: [{ colour: '--phase-a', label: 'asked', points: trace(({ asked }) => asked) }, { colour: '--current', label: 'delivered', points: trace(({ current }) => current) }],
  });
}

function fillTable(): void {
  element('rows').innerHTML = runs[chosen()].filter((_, i) => i % 25 === 0).map((sample) => {
    const cells = [fixed(sample.speed / fullTurn, 2), fixed(sample.asked, 2), fixed(sample.current, 2), fixed(turnsBehind(sample, usualTurns), 2)];
    return `<tr><td>${sample.timeMs}</td>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
  }).join('');
}

function showVerdicts(): void {
  const [turnsPerSecond, heldMs, excess] = [input('turns').valueAsNumber, input('hold').valueAsNumber, input('excess').valueAsNumber];
  element('turns-out').textContent = `${turnsPerSecond} ${turnsPerSecond > 1 ? 'turns' : 'turn'} per second`;
  element('hold-out').textContent = `${heldMs} ms`;
  element('excess-out').textContent = `${excess} % above the request`;
  const results = controllerNames.map((name) => ({ name, ...testController(name, { turnsPerSecond, heldMs, allowedExcess: excess / 100 }) }));
  element('verdicts').innerHTML = results.map(({ name, asked, top, passed, correct }) =>
    `<li><strong>${controllerLabels[name]}: ${passed ? 'passed' : 'failed'}</strong><span class="why number soft">asks for ${fixed(asked, 1)} A, reaches ${fixed(top, 1)} turns/s</span><span class="call ${correct ? 'pass">✓ Good' : 'fail">✗ Bad'}</span></li>`).join('');
  element('conclusion').textContent = conclude(results);
}

function conclude(outcomes: readonly Outcome[]): string {
  const missed = outcomes.filter(({ passed, correct }) => passed && !correct).length;
  if (missed > 0) return `You approve ${missed === 1 ? 'a controller' : `${missed} controllers`} that can race.`;
  if (outcomes.some(({ correct }) => !correct)) return 'You approve nothing dangerous, but the good controller fails too.';
  return 'Only the protected controller passes. This test does its job.';
}

function readAt(timeMs: number): string | undefined {
  if (timeMs > playback.position) return undefined;
  const { speed, asked, current } = sampleAt(timeMs);
  return `${timeMs} ms: ${fixed(speed / fullTurn, 1)} turns/s, asked ${fixed(asked, 1)} A, delivered ${fixed(current, 1)} A`;
}

function showLine(): void {
  const { atOnce, perSecond } = askedWhileHeld(motor, bandwidth, usualTurns * fullTurn);
  element('at-once').textContent = atOnce.toFixed(1);
  element('per-second').textContent = perSecond.toFixed(1);
}

function bind(): void {
  element('play').addEventListener('click', () => playback.toggle());
  input('time').addEventListener('input', () => playback.seek(input('time').valueAsNumber));
  input('held').addEventListener('input', setUp);
  document.querySelectorAll('input[name=integral]').forEach((radio) => radio.addEventListener('change', () => { fillTable(); refresh(); }));
  for (const id of ['guess-asked', 'guess-behind']) input(id).addEventListener('input', showFigures);
  for (const id of ['turns', 'hold', 'excess']) input(id).addEventListener('input', showVerdicts);
  bindScrub({ plots: element('plots'), chart: element<SVGSVGElement>('speed-chart'), tip: element('tip'), axis, seek: (timeMs) => playback.seek(timeMs), read: readAt });
  const layout = new ResizeObserver(() => { bench?.resize(); drawCharts(); });
  layout.observe(element('stage'));
  layout.observe(element('plots'));
}

bind();
showLine();
setUp();
showVerdicts();
