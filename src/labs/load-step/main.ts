import '@fontsource-variable/literata';
import { judge } from '../../metrics/disturbance';
import type { Verdict } from '../../metrics/disturbance';
import { Bench } from '../../scene/bench';
import { loadMassGrams } from '../../scene/load';
import type { Sample } from '../../sim/loadStep';
import { Callouts } from '../../ui/callouts';
import type { Point } from '../../ui/chart';
import { chartEndMs, chartStartMs, drawChart, timeAt } from '../../ui/chart';
import type { Experiment, LoopName } from './experiment';
import { loadAngle, loopNames, measureRun, measuringBand, referenceAngle, runExperiment, sampleAt, speedReference } from './experiment';
import { Playback } from './playback';

const element = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const input = (id: string) => element<HTMLInputElement>(id);
const chosen = (name: string) => document.querySelector<HTMLInputElement>(`input[name=${name}]:checked`)!.value;
const degrees = (radians: number) => (radians * 180) / Math.PI;

const loopLabels: Record<LoopName, string> = { yours: 'Your loop', slow: 'Half the bandwidth', 'no-integral': 'No integral term' };

let experiment: Experiment = readExperiment();
const playback = new Playback(refresh);
const callouts = new Callouts(element('stage'), element<SVGSVGElement>('leaders'));
const bench = createBench();

function readExperiment(): Experiment {
  return runExperiment(input('torque').valueAsNumber / 1000, input('bandwidth').valueAsNumber);
}

function createBench(): Bench | undefined {
  try {
    const created: Bench = new Bench(element<HTMLCanvasElement>('scene'), () => callouts.update((anchor) => created.locate(anchor)));
    return created;
  } catch {
    element('stage').innerHTML = '<p class="failed">Your browser cannot show 3D graphics (WebGL). The charts and the test below still work.</p>';
    return undefined;
  }
}

const currentRun = () => experiment.runs[chosen('loop') as LoopName];

function setUp(): void {
  experiment = readExperiment();
  const torque = experiment.loadTorque;
  element('torque-out').textContent = `${(torque * 1000).toFixed(1)} mN·m`;
  element('bandwidth-out').textContent = `${experiment.bandwidth} rad/s`;
  const label = document.getElementById('load-label');
  if (label) label.textContent = `Load: ${loadMassGrams(torque).toFixed(0)} g on the 6 mm shaft, ${(torque * 1000).toFixed(1)} mN·m`;
  showRun();
}

function showRun(): void {
  const visible = currentRun().filter(({ timeMs }) => timeMs >= chartStartMs);
  bench?.setLoad(experiment.loadTorque, Math.max(...visible.map(({ currentQ }) => Math.abs(currentQ))));
  fillTable(visible);
  refresh();
  showVerdicts();
}

function refresh(): void {
  const run = currentRun();
  const now = sampleAt(run, playback.timeMs);
  element('play').textContent = playback.playing ? 'Pause' : playback.finished ? 'Replay' : 'Play';
  input('time').value = String(Math.round(playback.timeMs));
  element('clock').textContent = `${playback.timeMs.toFixed(0).replace('-', '−')} ms`;
  const speed = document.getElementById('live-speed');
  if (speed) speed.textContent = now.speed.toFixed(2);
  bench?.show({
    rotorAngle: now.angle,
    referenceAngle: referenceAngle(run, playback.timeMs),
    woundAngle: now.angle - loadAngle(run),
    loaded: playback.timeMs >= 0,
    currents: now.currents,
  });
  showFigures(run);
  drawCharts(run);
}

function showFigures(run: readonly Sample[]): void {
  const done = playback.finished;
  const metrics = measureRun(run, measuringBand);
  const lost = referenceAngle(run, chartEndMs) - sampleAt(run, chartEndMs).angle;
  const recovery = metrics.recoveryMs === undefined ? 'never' : metrics.recoveryMs.toFixed(0);
  element('dip').textContent = done ? metrics.maxDeviation.toFixed(2) : '–';
  element('recovery').textContent = done ? recovery : '–';
  element('lost').textContent = done ? `${degrees(lost).toFixed(1)}°` : '–';
  compareGuess('guess-dip', 'dip-check', done, metrics.maxDeviation, 2);
  compareGuess('guess-time', 'time-check', done, metrics.recoveryMs, 0);
}

function compareGuess(guessId: string, checkId: string, done: boolean, measured: number | undefined, digits: number): void {
  const guess = input(guessId).valueAsNumber;
  const check = element(checkId);
  if (!done || Number.isNaN(guess)) check.textContent = '';
  else if (measured === undefined) check.textContent = 'Measured: it never does.';
  else if (measured < 1e-9) check.textContent = 'Measured 0: it never left the band.';
  else check.textContent = `Measured ${measured.toFixed(digits)}. You were ${((100 * Math.abs(guess - measured)) / measured).toFixed(0)} % off.`;
}

function drawCharts(run: readonly Sample[]): void {
  const theory = theoryPoints();
  const speeds = run.filter(({ timeMs }) => timeMs >= chartStartMs).map(({ speed }) => speed);
  const deepest = Math.max(...speeds.map((speed) => Math.abs(speed - speedReference)), experiment.prediction.maxDeviation);
  const metrics = measureRun(run, measuringBand);
  const marks = [{ timeMs: 0, label: 'load arrives', row: 0 }];
  if (playback.finished && metrics.recoveryMs) marks.push({ timeMs: metrics.recoveryMs, label: `back in band, ${metrics.recoveryMs} ms`, row: 1 });
  drawChart(element<SVGSVGElement>('speed-chart'), {
    title: 'Speed', unit: 'rad/s', colour: '--speed', height: 250, digits: 1, showTimeAxis: false, playheadMs: playback.timeMs,
    trace: run.map(({ timeMs, speed }) => ({ timeMs, value: speed })),
    range: [speedReference - 1.15 * deepest, speedReference + 0.45 * deepest],
    reference: speedReference, band: measuringBand, marks, ...(playback.finished && chosen('loop') === 'yours' ? { theory } : {}),
  });
  const largest = Math.max(...run.filter(({ timeMs }) => timeMs >= chartStartMs).map(({ currentQ }) => currentQ));
  drawChart(element<SVGSVGElement>('current-chart'), {
    title: 'Torque-making current', unit: 'A', colour: '--current', height: 140, digits: 2, showTimeAxis: true, playheadMs: playback.timeMs,
    trace: run.map(({ timeMs, currentQ }) => ({ timeMs, value: currentQ })), range: [0, 1.15 * largest],
  });
}

function theoryPoints(): Point[] {
  return Array.from({ length: chartEndMs / 2 + 1 }, (_, i) => ({ timeMs: 2 * i, value: speedReference - experiment.prediction.errorAt(2 * i) }));
}

function fillTable(samples: readonly Sample[]): void {
  element('rows').innerHTML = samples.filter(({ timeMs }) => timeMs % 10 === 0)
    .map(({ timeMs, speed, currentQ, motorTorque }) => `<tr><td>${timeMs}</td><td>${speed.toFixed(3)}</td><td>${currentQ.toFixed(4)}</td><td>${(motorTorque * 1000).toFixed(3)}</td></tr>`).join('');
}

function showVerdicts(): void {
  const test = { band: 10 ** input('band').valueAsNumber, limitMs: input('limit').valueAsNumber, rejectIfNeverLeft: input('guard').checked };
  element('band-out').textContent = `±${test.band.toPrecision(2)} rad/s`;
  element('limit-out').textContent = `${test.limitMs} ms`;
  const results = loopNames.map((name) => {
    const metrics = measureRun(experiment.runs[name], test.band);
    return { name, metrics, verdict: judge(test, metrics) };
  });
  element('verdicts').innerHTML = results.map(({ name, metrics, verdict }) => {
    const why = !metrics.leftBand ? 'never left the band, 0 ms' : metrics.recoveryMs === undefined ? 'still outside after 400 ms' : `back after ${metrics.recoveryMs} ms`;
    return `<li><strong>${loopLabels[name]}</strong><span class="why number soft">${why}</span><span class="call ${verdict === 'pass' ? 'pass">✓ Pass' : 'fail">✗ Fail'}</span></li>`;
  }).join('');
  element('conclusion').textContent = conclude(results.map(({ verdict }) => verdict));
}

function conclude([yours, ...broken]: readonly Verdict[]): string {
  const missed = broken.filter((verdict) => verdict === 'pass').length;
  if (yours !== 'pass' && missed === 0) return 'This test rejects every loop, the good one too. It is too strict to be useful.';
  if (yours !== 'pass') return 'This test rejects the good loop and passes a broken one.';
  if (missed === broken.length) return 'Both broken loops pass. This test tells you nothing.';
  if (missed > 0) return 'One broken loop still passes. Getting closer.';
  return 'Only the good loop passes. This test is worth running.';
}

function bindCharts(): void {
  const plots = element('plots');
  const tip = element('tip');
  const width = () => element<SVGSVGElement>('speed-chart').clientWidth;
  const pointed = (event: PointerEvent) => timeAt(event.clientX - plots.getBoundingClientRect().left, width());
  plots.addEventListener('pointerdown', (event) => playback.seek(Math.round(pointed(event))));
  plots.addEventListener('pointermove', (event) => {
    const time = Math.round(pointed(event));
    if (event.buttons === 1) playback.seek(time);
    tip.hidden = time > playback.timeMs;
    if (tip.hidden) return;
    const { speed, currentQ } = sampleAt(currentRun(), time);
    tip.textContent = `${time} ms: ${speed.toFixed(2)} rad/s, ${currentQ.toFixed(3)} A`;
    const x = event.clientX - plots.getBoundingClientRect().left;
    tip.style.left = `${Math.min(Math.max(x - tip.offsetWidth / 2, 0), width() - tip.offsetWidth)}px`;
    tip.style.top = '-14px';
  });
  plots.addEventListener('pointerleave', () => { tip.hidden = true; });
}

function bind(): void {
  element('play').addEventListener('click', () => playback.toggle());
  input('time').addEventListener('input', () => playback.seek(input('time').valueAsNumber));
  for (const id of ['torque', 'bandwidth']) input(id).addEventListener('input', setUp);
  for (const id of ['band', 'limit', 'guard']) input(id).addEventListener('input', showVerdicts);
  for (const id of ['guess-dip', 'guess-time']) input(id).addEventListener('input', () => showFigures(currentRun()));
  document.querySelectorAll('input[name=loop]').forEach((radio) => radio.addEventListener('change', showRun));
  document.querySelectorAll('input[name=slow]').forEach((radio) => radio.addEventListener('change', () => { playback.slowdown = Number(chosen('slow')); }));
  bindCharts();
  const layout = new ResizeObserver(() => { bench?.resize(); drawCharts(currentRun()); });
  layout.observe(element('stage'));
  layout.observe(element('plots'));
}

bind();
setUp();
