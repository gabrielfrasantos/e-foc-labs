import '@fontsource-variable/literata';
import type { PushAnchor } from '../../scene/pushBench';
import { PushBench } from '../../scene/pushBench';
import type { ModeName, PushSample } from '../../sim/pushedWheel';
import { drawChart } from '../../ui/chart';
import { createScene, element, input } from '../../ui/dom';
import { Playback } from '../../ui/playback';
import { bindScrub } from '../../ui/scrub';
import { placeTags } from '../../ui/tags';
import type { JobName } from './experiment';
import { durationMs, fullTurn, jobNames, motor, pushEndMs, pushStartMs, runPush, shiftsOf, strongestTorque, tryMode } from './experiment';

const axis = { start: 0, end: durationMs, ticks: [0, 500, 1000, 1500, 2000, 2500, 3000], unit: ' ms' };
const chartStep = 10; // ms
const jobLabels: Record<JobName, string> = { conveyor: 'Conveyor belt', joint: 'Robot joint', winder: 'Film winder' };

const fixed = (value: number, digits: number) => value.toFixed(digits).replace(/^-(0\.?0*)$/, '$1').replace('-', '−');
const degrees = (radians: number) => (360 * radians) / fullTurn;
const shiftText = (radians: number) => (Math.abs(radians) < fullTurn ? `${fixed(degrees(radians), 1)}°` : `${fixed(radians / fullTurn, 1)} turns`);
const modeOf = () => document.querySelector<HTMLInputElement>('input[name=mode]:checked')!.value as ModeName;
const pushOf = () => input('push').valueAsNumber;

let run: readonly PushSample[] = [];
let free: readonly PushSample[] = [];
let shifts: readonly number[] = [];
const playback = new Playback({ start: axis.start, end: axis.end, perSecond: 1000 / 4 }, refresh);
const bench = createScene(element('stage'), () => {
  const created: PushBench = new PushBench(element<HTMLCanvasElement>('scene'), () => placeTags((anchor) => created.locate(anchor as PushAnchor)), strongestTorque, motor.maxCurrent);
  return created;
});

function setUp(): void {
  run = runPush(modeOf(), pushOf());
  free = runPush(modeOf(), 0);
  shifts = shiftsOf(run, free);
  element('push-out').textContent = `${pushOf().toFixed(2)} N·m`;
  fillTable();
  refresh();
}

const indexAt = (timeMs: number) => Math.min(Math.round(timeMs), durationMs);

function refresh(): void {
  const index = indexAt(playback.position);
  const now = run[index]!;
  element('play').textContent = playback.buttonLabel;
  input('time').value = String(playback.position);
  element('clock').textContent = `${playback.position.toFixed(0)} ms`;
  element('push-tag').textContent = `you: ${now.push.toFixed(3)} N·m`;
  element('motor-tag').textContent = `motor: ${fixed(now.motorTorque, 3)} N·m`;
  bench?.show({ ...now, freeAngle: free[index]!.angle });
  showFigures();
  drawCharts();
}

function showFigures(): void {
  const { current, speed } = run[pushEndMs]!;
  const turns = speed / fullTurn;
  const shown = (text: string) => (playback.finished ? text : '–');
  element('current').textContent = shown(fixed(current, 2));
  element('speed').textContent = shown(fixed(turns, 1));
  element('shift').textContent = shown(shiftText(shifts[pushEndMs]!));
  compare('guess-current', 'current-check', current, 0.05, `It is ${fixed(current, 2)} A.`);
  compare('guess-speed', 'speed-check', turns, Math.max(0.05 * Math.abs(turns), 0.1), `It is ${fixed(turns, 1)}${turns < -0.1 ? ', backwards' : ''}.`);
}

// The size counts. The sign is only a convention.
function compare(guessId: string, checkId: string, expected: number, tolerance: number, text: string): void {
  const guess = input(guessId).valueAsNumber;
  const close = Math.abs(Math.abs(guess) - Math.abs(expected)) <= tolerance;
  element(checkId).textContent = !playback.finished || Number.isNaN(guess) ? '' : `${close ? 'Right.' : 'Not quite.'} ${text}`;
}

function rangeOf(values: readonly number[], smallest: number): [number, number] {
  const [low, high] = [Math.min(...values, 0), Math.max(...values, 0)];
  const room = Math.max(0.1 * (high - low), smallest);
  return [low < 0 ? low - room : -room / 2, high + room];
}

const digitsFor = ([low, high]: readonly [number, number]) => (high - low > 5 ? 0 : 1);

function drawCharts(): void {
  const samples = run.filter((_, i) => i % chartStep === 0);
  const trace = (read: (sample: PushSample) => number) => samples.map((sample) => ({ x: sample.timeMs, value: read(sample) }));
  const shared = { height: 190, axis, playhead: playback.position };
  const marks = [{ x: pushStartMs, label: '', row: 0 }, { x: pushEndMs, label: '', row: 0 }];
  drawChart(element<SVGSVGElement>('torque-chart'), {
    ...shared, title: 'Torque', unit: 'N·m', digits: 2, showAxis: false, keyWidth: 74, marks,
    range: rangeOf(run.flatMap(({ motorTorque, push }) => [motorTorque, push]), 0.004),
    traces: [{ colour: '--good', label: 'you', points: trace(({ push }) => push) }, { colour: '--current', label: 'motor', points: trace(({ motorTorque }) => motorTorque) }],
  });
  const speeds = trace(({ speed }) => speed / fullTurn);
  const speedRange = rangeOf(speeds.map(({ value }) => value), 0.2);
  drawChart(element<SVGSVGElement>('speed-chart'), {
    ...shared, title: 'Speed', unit: 'turns per second', digits: digitsFor(speedRange), showAxis: false,
    range: speedRange, traces: [{ colour: '--speed', points: speeds }],
  });
  const inTurns = Math.max(...shifts.map(Math.abs)) > fullTurn;
  const shiftPoints = samples.map(({ timeMs }) => ({ x: timeMs, value: inTurns ? shifts[timeMs]! / fullTurn : degrees(shifts[timeMs]!) }));
  const shiftRange = rangeOf(shiftPoints.map(({ value }) => value), 1);
  drawChart(element<SVGSVGElement>('shift-chart'), {
    ...shared, title: 'Shift caused by the push', unit: inTurns ? 'turns' : 'degrees', digits: digitsFor(shiftRange), showAxis: true,
    range: shiftRange, traces: [{ colour: '--phase-a', points: shiftPoints }],
  });
}

function fillTable(): void {
  element('rows').innerHTML = run.filter((_, i) => i % 50 === 0).map(({ timeMs, push, motorTorque, speed }) => {
    const cells = [push.toFixed(3), fixed(motorTorque, 3), fixed(speed / fullTurn, 2), fixed(degrees(shifts[timeMs]!), 1)];
    return `<tr><td>${timeMs}</td>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
  }).join('');
}

const describeJob: Readonly<Record<JobName, (value: number) => string>> = {
  conveyor: (turns) => (turns < 0.05 ? 'the belt stands still' : `runs at ${fixed(turns, 2)} turns per second`),
  joint: (angle) => (Math.abs(angle) > 360 ? 'the arm falls' : `is ${fixed(Math.abs(angle), 1)}° off`),
  winder: (torque) => (torque < 0 ? `fights the film with ${fixed(-torque, 3)} N·m` : `pulls with ${fixed(torque, 3)} N·m`),
};

function showVerdicts(): void {
  const results = jobNames.map((job) => ({ job, ...tryMode(job, document.querySelector<HTMLSelectElement>(`select[data-job=${job}]`)!.value as ModeName) }));
  element('verdicts').innerHTML = results.map(({ job, value, passed }) =>
    `<li><strong>${jobLabels[job]}</strong><span class="why number soft">${describeJob[job](value)}</span><span class="call ${passed ? 'pass">✓ Works' : 'fail">✗ Fails'}</span></li>`).join('');
  const failing = results.filter(({ passed }) => !passed).length;
  const text = failing === 0 ? 'All three machines work, and each needs a different mode.' : `${failing === 1 ? 'One machine does' : `${failing} machines do`} not do the job.`;
  element('conclusion').textContent = text;
}

function readAt(timeMs: number): string | undefined {
  if (timeMs > playback.position) return undefined;
  const { motorTorque, speed } = run[timeMs]!;
  return `${timeMs} ms: motor ${fixed(motorTorque, 3)} N·m, ${fixed(speed / fullTurn, 1)} turns/s, shift ${shiftText(shifts[timeMs]!)}`;
}

function bind(): void {
  element('play').addEventListener('click', () => playback.toggle());
  input('time').addEventListener('input', () => playback.seek(input('time').valueAsNumber));
  input('push').addEventListener('input', setUp);
  document.querySelectorAll('input[name=mode]').forEach((radio) => radio.addEventListener('change', setUp));
  for (const id of ['guess-current', 'guess-speed']) input(id).addEventListener('input', showFigures);
  document.querySelectorAll('select[data-job]').forEach((select) => select.addEventListener('change', showVerdicts));
  bindScrub({ plots: element('plots'), chart: element<SVGSVGElement>('torque-chart'), tip: element('tip'), axis, seek: (timeMs) => playback.seek(timeMs), read: readAt });
  const layout = new ResizeObserver(() => { bench?.resize(); drawCharts(); });
  layout.observe(element('stage'));
  layout.observe(element('plots'));
}

bind();
setUp();
showVerdicts();
