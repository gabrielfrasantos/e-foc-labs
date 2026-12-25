import '@fontsource-variable/literata';
import type { PointName } from '../../scene/boardBench';
import { BoardBench } from '../../scene/boardBench';
import type { BoardSample } from '../../sim/switchedBoard';
import { periodUs } from '../../sim/switchedBoard';
import { drawChart } from '../../ui/chart';
import { createScene, element, input } from '../../ui/dom';
import { Playback } from '../../ui/playback';
import { bindScrub } from '../../ui/scrub';
import { placeTags } from '../../ui/tags';
import type { ClipName, SpeedName } from './experiment';
import { averagePhaseVoltage, clipWays, readCurrent, runBoard, sampleAt, sampleCurrent, speedNames, speeds, tests } from './experiment';

interface Signal {
  readonly label: string;
  readonly unit: string;
  readonly digits: number;
  readonly range: readonly [number, number];
  readonly read: (sample: BoardSample) => number;
}

const signals: Readonly<Record<PointName, Signal>> = {
  gateHigh: { label: 'Upper gate', unit: 'V', digits: 0, range: [-5, 62], read: ({ gateHigh }) => gateHigh },
  phase: { label: 'Phase', unit: 'V', digits: 0, range: [-5, 45], read: ({ phase }) => phase },
  gateLow: { label: 'Lower gate', unit: 'V', digits: 0, range: [-2, 17], read: ({ gateLow }) => gateLow },
  shunt: { label: 'Shunt', unit: 'mV', digits: 0, range: [-75, 10], read: ({ shunt }) => 1000 * shunt },
  amplifier: { label: 'Amplifier', unit: 'V', digits: 1, range: [1.5, 2.4], read: ({ amplifier }) => amplifier },
  wire: { label: 'Motor wire', unit: 'A', digits: 0, range: [-0.3, 4], read: ({ wire }) => wire },
};
const colours = ['--phase-a', '--speed'] as const;
const axis = { start: 0, end: 2 * periodUs, ticks: [0, 25, 50, 75, 100], unit: ' µs' };
const trialAxis = { start: -25, end: 25, ticks: [-25, -15, -5, 5, 15, 25], unit: ' µs' };
const testLabels: Record<SpeedName, string> = { still: 'Standing still', medium: `${speeds.medium} rpm`, fast: `${speeds.fast} rpm` };

const fixed = (value: number, digits: number) => value.toFixed(digits).replace(/^-(0\.?0*)$/, '$1').replace('-', '−');
const checked = (name: string) => document.querySelector<HTMLInputElement>(`input[name=${name}]:checked`)!.value;
const channelSelect = (channel: number) => document.querySelector<HTMLSelectElement>(`select[data-channel="${channel}"]`)!;

const probed: [PointName, PointName] = ['phase', 'amplifier'];
let run = runBoard(0, 1);
const playback = new Playback({ start: axis.start, end: axis.end, perSecond: 1e6 / 20_000 }, refresh);
const bench = createScene(element('stage'), () => {
  const created: BoardBench = new BoardBench(element<HTMLCanvasElement>('scene'), () => placeTags((anchor) => created.locate(anchor as PointName)), ['#ff9d00', '#3b8eea'], (name) => probe(Number(checked('channel')), name));
  return created;
});

function setUp(): void {
  const [rpm, amperes] = [input('rpm').valueAsNumber, input('amperes').valueAsNumber];
  run = runBoard(rpm, amperes);
  element('rpm-out').textContent = `${rpm} rpm`;
  element('amperes-out').textContent = `${amperes.toFixed(1)} A`;
  element('duty').textContent = `${(100 * run.duty).toFixed(0)} %`;
  fillTable();
  refresh();
}

function probe(channel: number, name: PointName): void {
  probed[channel] = name;
  channelSelect(channel).value = name;
  bench?.place(channel, name);
  refresh();
}

function refresh(): void {
  const now = sampleAt(run, playback.position);
  const [upperOn, lowerOn, fromSupply] = [now.gateHigh > now.phase, now.gateLow > 0, now.phase > 1];
  element('play').textContent = playback.buttonLabel;
  input('time').value = String(playback.position);
  element('clock').textContent = `${playback.position.toFixed(1)} µs`;
  element('path').innerHTML = pathText(upperOn, lowerOn);
  bench?.show({ progress: playback.position / axis.end, upperOn, lowerOn, fromSupply });
  showFigures();
  drawCharts();
}

function pathText(upperOn: boolean, lowerOn: boolean): string {
  if (upperOn) return '<b>Upper switch on.</b> The current comes from the supply. The shunt sees nothing.';
  if (lowerOn) return '<b>Lower switch on.</b> The current comes up from ground, through the shunt.';
  return '<b>Both switches off.</b> The current takes the diode of the lower switch, through the shunt.';
}

function showFigures(): void {
  const average = averagePhaseVoltage(run);
  const { amplifier } = sampleAt(run, periodUs);
  const wire = run.samples.map((sample) => sample.wire);
  const shown = (text: string) => (playback.finished ? text : '–');
  element('average').textContent = shown(fixed(average, 1));
  element('amplifier').textContent = shown(fixed(amplifier, 2));
  element('ripple').textContent = shown(fixed(Math.max(...wire) - Math.min(...wire), 2));
  compare('guess-average', 'average-check', average, 0.5, `It is ${fixed(average, 1)} V.`);
  compare('guess-amplifier', 'amplifier-check', amplifier, 0.015, `It is ${fixed(amplifier, 2)} V.`);
}

function compare(guessId: string, checkId: string, expected: number, tolerance: number, text: string): void {
  const guess = input(guessId).valueAsNumber;
  const verdict = Math.abs(guess - expected) <= tolerance ? 'Right.' : 'Not quite.';
  element(checkId).textContent = !playback.finished || Number.isNaN(guess) ? '' : `${verdict} ${text}`;
}

function drawCharts(): void {
  ['first-chart', 'second-chart'].forEach((id, channel) => {
    const { label, unit, digits, range, read } = signals[probed[channel]!];
    drawChart(element<SVGSVGElement>(id), {
      title: `Probe ${channel + 1}: ${label.toLowerCase()}`, unit, digits, range, height: 190, axis, playhead: playback.position, showAxis: channel === 1,
      marks: [{ x: periodUs, label: '', row: 0 }],
      traces: [{ colour: colours[channel]!, points: run.samples.map((sample) => ({ x: sample.timeUs, value: read(sample) })) }],
    });
  });
}

function fillTable(): void {
  const columns: readonly [PointName, number][] = [['gateHigh', 1], ['phase', 1], ['gateLow', 0], ['shunt', 1], ['amplifier', 2], ['wire', 2]];
  element('rows').innerHTML = Array.from({ length: 51 }, (_, i) => sampleAt(run, 2 * i)).map((sample) =>
    `<tr><td>${sample.timeUs.toFixed(0)}</td>${columns.map(([name, digits]) => `<td>${fixed(signals[name].read(sample), digits)}</td>`).join('')}</tr>`).join('');
}

function momentText(delay: number): string {
  if (Math.abs(delay) < 0.25) return 'in the middle';
  return `${Math.abs(delay).toFixed(1)} µs ${delay > 0 ? 'late' : 'early'}`;
}

function showTrial(): void {
  const delay = input('moment').valueAsNumber;
  element('moment-out').textContent = momentText(delay);
  const results = speedNames.map((name) => ({ name, ...sampleCurrent(name, delay) }));
  element('verdicts').innerHTML = results.map(({ name, measured, passed }) =>
    `<li><strong>${testLabels[name]}</strong><span class="why number soft">reads ${fixed(measured, 2)} A</span><span class="call ${passed ? 'pass">✓ Right' : 'fail">✗ Wrong'}</span></li>`).join('');
  const failing = results.filter(({ passed }) => !passed).length;
  element('conclusion').textContent = failing === 0 ? 'The reading is right at every speed.' : `The reading is wrong in ${failing} of 3 tests.`;
  drawTrial(delay);
}

function drawTrial(delay: number): void {
  const onePeriod = tests.medium.samples.filter(({ timeUs }) => timeUs >= periodUs / 2 && timeUs <= 1.5 * periodUs);
  const trace = (read: (sample: BoardSample) => number) => onePeriod.map((sample) => ({ x: sample.timeUs - periodUs, value: read(sample) }));
  drawChart(element<SVGSVGElement>('trial-chart'), {
    title: 'Current', unit: 'A', digits: 1, range: [-0.2, 2.7], height: 260, axis: trialAxis, playhead: trialAxis.end, showAxis: true, keyWidth: 98,
    marks: [{ x: delay, label: '', row: 0 }],
    traces: [{ colour: '--soft', label: 'motor wire', points: trace(({ wire }) => wire) }, { colour: '--speed', label: 'amplifier', points: trace(({ amplifier }) => readCurrent(amplifier)) }],
  });
}

const clipTexts: Readonly<Record<ClipName, (volts: number) => readonly [verdict: string, why: string]>> = {
  phase: () => ['✗ You have built a short circuit.', 'The clip ties the phase to earth. When the upper switch turns on, the supply drives its full current through the switch, the clip and the scope. The switch, the probe or the scope breaks, and it can hurt you.'],
  ground: (volts) => [`✗ Safe, but it does not answer the question. The scope shows ${volts.toFixed(0)} V.`, 'Most of that is the phase. A gate that gets only 8 V would still show 48 V and look healthy.'],
  two: (volts) => [`✓ The difference is ${volts.toFixed(0)} V. That is the real gate voltage.`, 'Both clips stay on ground, so nothing is shorted. A differential probe does the same with one instrument, and better at the fast edges.'],
};

function showClip(): void {
  const name = checked('clip') as ClipName;
  const [verdict, why] = clipTexts[name](clipWays[name]);
  element('clip-verdict').textContent = verdict;
  element('clip-why').textContent = why;
}

function readAt(timeUs: number): string | undefined {
  if (timeUs > playback.position) return undefined;
  const sample = sampleAt(run, timeUs);
  return `${timeUs} µs: ${probed.map((name) => `${signals[name].label.toLowerCase()} ${fixed(signals[name].read(sample), name === 'amplifier' || name === 'wire' ? 2 : 0)} ${signals[name].unit}`).join(', ')}`;
}

function bind(): void {
  element('play').addEventListener('click', () => playback.toggle());
  input('time').addEventListener('input', () => playback.seek(input('time').valueAsNumber));
  for (const id of ['rpm', 'amperes']) input(id).addEventListener('input', setUp);
  for (const id of ['guess-average', 'guess-amplifier']) input(id).addEventListener('input', showFigures);
  input('moment').addEventListener('input', showTrial);
  document.querySelectorAll('input[name=clip]').forEach((radio) => radio.addEventListener('change', showClip));
  probed.forEach((_, channel) => {
    channelSelect(channel).innerHTML = Object.entries(signals).map(([name, { label }]) => `<option value="${name}">${label}</option>`).join('');
    channelSelect(channel).addEventListener('change', () => probe(channel, channelSelect(channel).value as PointName));
  });
  bindScrub({ plots: element('plots'), chart: element<SVGSVGElement>('first-chart'), tip: element('tip'), axis, seek: (timeUs) => playback.seek(timeUs), read: readAt });
  const layout = new ResizeObserver(() => { bench?.resize(); drawCharts(); showTrial(); });
  for (const id of ['stage', 'plots', 'trial-plots']) layout.observe(element(id));
}

bind();
setUp();
probed.forEach((name, channel) => probe(channel, name));
showTrial();
showClip();
