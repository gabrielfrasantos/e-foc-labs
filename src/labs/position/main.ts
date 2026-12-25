import '@fontsource-variable/literata';
import type { ArmAnchor } from '../../scene/armBench';
import { ArmBench } from '../../scene/armBench';
import type { MoveSample } from '../../sim/positionMove';
import { drawChart } from '../../ui/chart';
import { createScene, element, input } from '../../ui/dom';
import { Playback } from '../../ui/playback';
import { bindScrub } from '../../ui/scrub';
import { placeTags } from '../../ui/tags';
import type { Move, MoveResult, MoveVerdict } from './experiment';
import { degrees, fullTurn, judge, motor, moves, runMove, timeLimits, tryMove } from './experiment';

const axis = { start: 0, end: 1200, ticks: [0, 200, 400, 600, 800, 1000, 1200], unit: ' ms' };
const chartStep = 5; // ms
const shownPlan = 30; // turns/s²

const fixed = (value: number, digits: number) => value.toFixed(digits).replace(/^-(0\.?0*)$/, '$1').replace('-', '−');
const checked = (name: string) => document.querySelector<HTMLInputElement>(`input[name=${name}]:checked`)!.value;
const moveOf = () => Number(checked('move')) as Move;

let run: readonly MoveSample[] = [];
let result: MoveResult = { arrivalMs: 0, past: 0, topSpeed: 0 };
const playback = new Playback({ start: axis.start, end: axis.end, perSecond: 1000 / 4 }, refresh);
const bench = createScene(element('stage'), () => {
  const created: ArmBench = new ArmBench(element<HTMLCanvasElement>('scene'), () => placeTags((anchor) => created.locate(anchor as ArmAnchor)));
  return created;
});

function setUp(): void {
  const gain = input('gain').valueAsNumber;
  run = runMove(moveOf(), gain, checked('request') === 'plan' ? shownPlan : undefined);
  result = judge(run, moveOf());
  element('gain-out').textContent = String(gain);
  fillTable();
  refresh();
}

function refresh(): void {
  const now = run[Math.round(playback.position)]!;
  element('play').textContent = playback.buttonLabel;
  input('time').value = String(playback.position);
  element('clock').textContent = `${playback.position.toFixed(0)} ms`;
  element('arm-tag').textContent = `${fixed(degrees(now.angle), 0)}°`;
  bench?.show({ angle: now.angle, target: (moveOf() * fullTurn) / 360, push: now.current / motor.maxCurrent });
  showFigures();
  drawCharts();
}

function showFigures(): void {
  const { topSpeed, past, arrivalMs } = result;
  const shown = (text: string) => (playback.finished ? text : '–');
  element('speed').textContent = shown(fixed(topSpeed, 1));
  element('past').textContent = shown(`${fixed(past, 0)}°`);
  element('arrival').textContent = shown(arrivalMs > axis.end ? `more than ${axis.end}` : String(arrivalMs));
  compare('guess-speed', 'speed-check', topSpeed, Math.max(0.06 * topSpeed, 0.1), `It is ${fixed(topSpeed, 1)}.`);
  compare('guess-past', 'past-check', past, Math.max(0.2 * past, 3), `It is ${fixed(past, 0)}°.`);
}

function compare(guessId: string, checkId: string, expected: number, tolerance: number, text: string): void {
  const guess = input(guessId).valueAsNumber;
  const verdict = Math.abs(guess - expected) <= tolerance ? 'Right.' : 'Not quite.';
  element(checkId).textContent = !playback.finished || Number.isNaN(guess) ? '' : `${verdict} ${text}`;
}

function rangeOf(values: readonly number[]): [number, number] {
  const [low, high] = [Math.min(...values, 0), Math.max(...values)];
  const room = 0.08 * (high - low);
  return [low - room, high + room];
}

const digitsFor = ([low, high]: readonly [number, number]) => (high - low > 5 ? 0 : 1);

function drawCharts(): void {
  const samples = run.filter(({ timeMs }) => timeMs <= axis.end && timeMs % chartStep === 0);
  const trace = (read: (sample: MoveSample) => number) => samples.map((sample) => ({ x: sample.timeMs, value: read(sample) }));
  const shared = { height: 190, axis, playhead: playback.position };
  const [request, angle, speed] = [trace((sample) => degrees(sample.request)), trace((sample) => degrees(sample.angle)), trace((sample) => sample.speed / fullTurn)];
  drawChart(element<SVGSVGElement>('angle-chart'), {
    ...shared, title: 'Angle', unit: '°', digits: 0, showAxis: false, keyWidth: 84, range: rangeOf([...request, ...angle].map(({ value }) => value)),
    traces: [{ colour: '--good', label: 'request', points: request }, { colour: '--phase-a', label: 'arm', points: angle }],
  });
  const speedRange = rangeOf(speed.map(({ value }) => value));
  drawChart(element<SVGSVGElement>('speed-chart'), {
    ...shared, title: 'Speed', unit: 'turns per second', digits: digitsFor(speedRange), showAxis: false, range: speedRange, traces: [{ colour: '--speed', points: speed }],
  });
  drawChart(element<SVGSVGElement>('current-chart'), {
    ...shared, title: 'Current', unit: 'A', digits: 0, showAxis: true, range: [-3.6, 3.6], traces: [{ colour: '--current', points: trace(({ current }) => current) }],
  });
}

function fillTable(): void {
  element('rows').innerHTML = run.filter(({ timeMs }) => timeMs <= axis.end && timeMs % 25 === 0).map(({ timeMs, request, angle, speed, current }) => {
    const cells = [fixed(degrees(request), 1), fixed(degrees(angle), 1), fixed(speed / fullTurn, 2), fixed(current, 2)];
    return `<tr><td>${timeMs}</td>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
  }).join('');
}

function describe(move: Move, { arrivalMs, past }: MoveVerdict): string {
  if (past > 1) return `goes ${fixed(past, 0)}° too far`;
  return `${arrivalMs} ms, ${timeLimits[move]} allowed`;
}

function showVerdicts(): void {
  const [gain, acceleration, planned] = [input('trial-gain').valueAsNumber, input('acceleration').valueAsNumber, checked('trial-request') === 'plan'];
  element('trial-gain-out').textContent = String(gain);
  element('acceleration-out').textContent = `${acceleration} turns/s²`;
  input('acceleration').disabled = !planned;
  const results = moves.map((move) => ({ move, ...tryMove(move, gain, planned ? acceleration : undefined) }));
  element('verdicts').innerHTML = results.map((verdict) =>
    `<li><strong>${verdict.move}°</strong><span class="why number soft">${describe(verdict.move, verdict)}</span><span class="call ${verdict.passed ? 'pass">✓ Passes' : 'fail">✗ Fails'}</span></li>`).join('');
  const failing = results.filter(({ passed }) => !passed).length;
  element('conclusion').textContent = failing === 0 ? 'All three moves pass.' : `${failing} of 3 moves ${failing === 1 ? 'fails' : 'fail'}.`;
}

function readAt(timeMs: number): string | undefined {
  if (timeMs > playback.position) return undefined;
  const { angle, speed, current } = run[timeMs]!;
  return `${timeMs} ms: ${fixed(degrees(angle), 1)}°, ${fixed(speed / fullTurn, 1)} turns/s, ${fixed(current, 1)} A`;
}

const onChange = (selector: string, event: string, handler: () => void) =>
  document.querySelectorAll(selector).forEach((control) => control.addEventListener(event, handler));

function bind(): void {
  element('play').addEventListener('click', () => playback.toggle());
  input('time').addEventListener('input', () => playback.seek(input('time').valueAsNumber));
  onChange('#gain', 'input', setUp);
  onChange('input[name=move], input[name=request]', 'change', setUp);
  onChange('#guess-speed, #guess-past', 'input', showFigures);
  onChange('#trial-gain, #acceleration', 'input', showVerdicts);
  onChange('input[name=trial-request]', 'change', showVerdicts);
  bindScrub({ plots: element('plots'), chart: element<SVGSVGElement>('angle-chart'), tip: element('tip'), axis, seek: (timeMs) => playback.seek(timeMs), read: readAt });
  const layout = new ResizeObserver(() => { bench?.resize(); drawCharts(); });
  layout.observe(element('stage'));
  layout.observe(element('plots'));
}

bind();
setUp();
showVerdicts();
