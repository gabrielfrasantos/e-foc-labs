import '@fontsource-variable/literata';
import type { StepMetrics } from '../../metrics/step';
import { StepBench } from '../../scene/stepBench';
import type { StepSample } from '../../sim/currentStep';
import { tickMs } from '../../sim/currentStep';
import { freeRotorError, riseTime } from '../../theory/currentStep';
import { drawChart } from '../../ui/chart';
import { createScene, element, input } from '../../ui/dom';
import { Playback } from '../../ui/playback';
import { bindScrub } from '../../ui/scrub';
import { placeTags } from '../../ui/tags';
import type { ControllerName, Limits, SetupName, VoltageParts } from './experiment';
import { controllerNames, durationMs, measureController, measureRun, motor, passes, request, runStep, setups, voltageParts } from './experiment';

const axis = { start: 0, end: durationMs, ticks: [0, 2.5, 5, 7.5, 10], unit: ' ms' };
const controllerLabels: Record<ControllerName, string> = {
  good: 'Good',
  slow: 'Half the bandwidth',
  lowResistance: 'Resistance set to half',
  highResistance: 'Resistance set to double',
};

const setupOf = () => document.querySelector<HTMLInputElement>('input[name=setup]:checked')!.value as SetupName;
const bandwidthOf = () => input('bandwidth').valueAsNumber;
const percent = (share: number) => `${(100 * share).toFixed(0)} %`;

let run: readonly StepSample[] = [];
let volts: readonly VoltageParts[] = [];
const playback = new Playback({ start: axis.start, end: axis.end, perSecond: 1 }, refresh);
const bench = createScene(element('stage'), () => {
  const created: StepBench = new StepBench(element<HTMLCanvasElement>('scene'), () => placeTags((anchor) => created.locate(anchor)), request);
  return created;
});

function setUp(): void {
  run = runStep(setupOf(), bandwidthOf());
  volts = voltageParts(run, setupOf());
  element('bandwidth-out').textContent = `${bandwidthOf()} rad/s`;
  bench?.setClamped(setups[setupOf()].clamped);
  fillTable();
  refresh();
}

const indexAt = (timeMs: number) => Math.min(Math.round(timeMs / tickMs), run.length - 1);

function refresh(): void {
  const index = indexAt(playback.position);
  const { angle, currents } = run[index]!;
  const { resistance, inductance, rotor } = volts[index]!;
  element('play').textContent = playback.buttonLabel;
  input('time').value = String(playback.position);
  element('clock').textContent = `${playback.position.toFixed(2)} ms`;
  bench?.show({ angle, currents, volts: [resistance, inductance, rotor] });
  [resistance, inductance, rotor].forEach((value, part) => {
    document.querySelector<HTMLElement>(`[data-anchor="${part}"]`)!.hidden = value < 0.25;
  });
  showFigures();
  drawCharts();
}

function showFigures(): void {
  const done = playback.finished;
  const { riseMs, finalError } = measureRun(run);
  element('rise').textContent = done ? (riseMs?.toFixed(2) ?? 'never') : '–';
  element('end').textContent = done ? (request * (1 - finalError)).toFixed(2) : '–';
  element('speed').textContent = done ? String(Math.round((run.at(-1)!.speed * 30) / Math.PI)) : '–';
  compare('guess-rise', 'rise-check', done, riseTime(bandwidthOf()), 'ms');
  compare('guess-end', 'end-check', done, request * (1 - freeRotorError(motor, bandwidthOf())), 'A');
}

function compare(guessId: string, checkId: string, show: boolean, expected: number, unit: string): void {
  const guess = input(guessId).valueAsNumber;
  const close = Math.abs(guess - expected) <= 0.06 * expected;
  element(checkId).textContent = !show || Number.isNaN(guess) ? '' : `${close ? 'Right.' : 'Not quite.'} The formula gives ${expected.toFixed(2)} ${unit}.`;
}

function drawCharts(): void {
  drawChart(element<SVGSVGElement>('current-chart'), {
    title: setups[setupOf()].axis === 'q' ? 'Current that makes torque' : 'Current along the magnet', unit: 'A', height: 220, axis, playhead: playback.position, digits: 0, showAxis: false,
    range: [0, 1.15 * request], reference: request, band: 0,
    traces: [{ colour: '--current', points: run.map(({ timeMs, current }) => ({ x: timeMs, value: current })) }],
  });
  const points = (part: keyof VoltageParts) => run.map(({ timeMs }, i) => ({ x: timeMs, value: volts[i]![part] }));
  drawChart(element<SVGSVGElement>('voltage-chart'), {
    title: 'Where the voltage goes', unit: 'V', height: 200, axis, playhead: playback.position, digits: 0, showAxis: true, keyWidth: 98,
    range: [0, Math.max(4.5, 1.1 * Math.max(...volts.map(({ rotor }) => rotor)))],
    traces: [
      { colour: '--phase-a', label: 'resistance', points: points('resistance') },
      { colour: '--phase-b', label: 'inductance', points: points('inductance') },
      { colour: '--speed', label: 'rotor', points: points('rotor') },
    ],
  });
}

function fillTable(): void {
  element('rows').innerHTML = run.map(({ timeMs, current }, i) => {
    if (i % 5 !== 0) return '';
    const { resistance, inductance, rotor } = volts[i]!;
    return `<tr><td>${timeMs.toFixed(2)}</td>${[current, resistance, inductance, rotor].map((value) => `<td>${value.toFixed(2)}</td>`).join('')}</tr>`;
  }).join('');
}

function showVerdicts(): void {
  const limits: Limits = { riseMs: input('limit-rise').valueAsNumber, overshoot: input('limit-overshoot').valueAsNumber / 100, finalError: input('limit-error').valueAsNumber / 100 };
  element('limit-rise-out').textContent = `${limits.riseMs.toFixed(1)} ms`;
  element('limit-overshoot-out').textContent = percent(limits.overshoot);
  element('limit-error-out').textContent = percent(limits.finalError);
  const setup = element<HTMLSelectElement>('test-setup').value as SetupName;
  const results = controllerNames.map((name) => {
    const metrics = measureController(name, setup);
    return { name, metrics, passed: passes(metrics, limits) };
  });
  element('verdicts').innerHTML = results.map(({ name, metrics, passed }) =>
    `<li><strong>${controllerLabels[name]}</strong><span class="why number soft">${describe(metrics)}</span><span class="call ${passed ? 'pass">✓ Pass' : 'fail">✗ Fail'}</span></li>`).join('');
  element('conclusion').textContent = conclude(results.map(({ passed }) => passed));
}

function describe({ riseMs, overshoot, finalError }: StepMetrics): string {
  const rise = riseMs === undefined ? 'never reaches 90 %' : `rise ${riseMs.toFixed(2)} ms`;
  const over = overshoot > 0.005 ? `, overshoot ${percent(overshoot)}` : '';
  return `${rise}${over}, error ${(100 * Math.abs(finalError)).toFixed(1)} %`;
}

function conclude([good, ...wrong]: readonly boolean[]): string {
  const missed = wrong.filter(Boolean).length;
  if (!good && missed > 0) return 'This test fails the good controller and passes a wrong one.';
  if (!good) return 'This test passes nobody. It cannot tell you which controller is good.';
  if (missed > 0) return `The good controller passes, but so ${missed === 1 ? 'does one wrong one' : `do ${missed} wrong ones`}.`;
  return 'Only the good controller passes. This is the test to run.';
}

// The scrub moves in whole steps, so it works in control periods
const tickAxis = { ...axis, end: durationMs / tickMs };

function readAt(tick: number): string | undefined {
  if (tick * tickMs > playback.position) return undefined;
  const { current } = run[tick]!;
  const { resistance, inductance, rotor } = volts[tick]!;
  return `${(tick * tickMs).toFixed(2)} ms: ${current.toFixed(2)} A, ${(resistance + inductance + rotor).toFixed(1)} V`;
}

function bind(): void {
  element('play').addEventListener('click', () => playback.toggle());
  input('time').addEventListener('input', () => playback.seek(input('time').valueAsNumber));
  input('bandwidth').addEventListener('input', setUp);
  document.querySelectorAll('input[name=setup]').forEach((radio) => radio.addEventListener('change', setUp));
  for (const id of ['guess-rise', 'guess-end']) input(id).addEventListener('input', showFigures);
  for (const id of ['test-setup', 'limit-rise', 'limit-overshoot', 'limit-error']) element(id).addEventListener('input', showVerdicts);
  bindScrub({ plots: element('plots'), chart: element<SVGSVGElement>('current-chart'), tip: element('tip'), axis: tickAxis, seek: (tick) => playback.seek(tick * tickMs), read: readAt });
  const layout = new ResizeObserver(() => { bench?.resize(); drawCharts(); });
  layout.observe(element('stage'));
  layout.observe(element('plots'));
}

bind();
setUp();
showVerdicts();
