import '@fontsource-variable/literata';
import type { TrackName } from '../../scene/rippleBench';
import { RippleBench } from '../../scene/rippleBench';
import type { TurningSample } from '../../sim/turningMotor';
import type { FaultName } from '../../theory/ripple';
import { bumpsPerTurn, rippleFrequency } from '../../theory/ripple';
import { drawBars } from '../../ui/bars';
import { drawChart } from '../../ui/chart';
import { createScene, element, input } from '../../ui/dom';
import { Playback } from '../../ui/playback';
import { bindScrub } from '../../ui/scrub';
import { placeTags } from '../../ui/tags';
import type { Outcome, Signal } from './experiment';
import { faultNames, highestOrder, judgeMotor, motor, request, rippleOf, rippleSize, runTurn, spectrumOf, usualBandwidth } from './experiment';

const axis = { start: 0, end: 360, ticks: [0, 90, 180, 270, 360], unit: '°' };
const motorLabels: Record<FaultName, string> = { offset: 'Sensor offset', gain: 'Sensor gain', deadTime: 'Dead time' };

const checked = (name: string) => document.querySelector<HTMLInputElement>(`input[name=${name}]:checked`)!.value;
const faultOf = () => checked('fault') as FaultName;
const speedOf = () => input('speed').valueAsNumber;
const percent = (share: number, digits = 1) => (100 * share).toFixed(digits).replace(/^-(0\.?0*)$/, '$1').replace('-', '−');

let run: readonly TurningSample[] = [];
let ripple: Record<TrackName, readonly number[]> = { log: [], torque: [] };
let spectrum: Record<TrackName, readonly number[]> = { log: [], torque: [] };
const playback = new Playback({ start: axis.start, end: axis.end, perSecond: 45 }, refresh);
const bench = createScene(element('stage'), () => {
  const created: RippleBench = new RippleBench(element<HTMLCanvasElement>('scene'), () => placeTags((anchor) => created.locate(anchor as TrackName)), request);
  return created;
});

function setUp(): void {
  run = runTurn(faultOf(), speedOf(), usualBandwidth);
  ripple = { log: rippleOf(run, 'seenCurrent'), torque: rippleOf(run, 'trueCurrent') };
  spectrum = { log: spectrumOf(run, 'seenCurrent'), torque: spectrumOf(run, 'trueCurrent') };
  element('speed-out').textContent = `${speedOf()} rpm`;
  bench?.setRipple(ripple);
  fillTable();
  refresh();
}

// The turn closes, so 360° is the first sample again
const indexAt = (degrees: number) => Math.round((degrees / 360) * run.length) % run.length;

function refresh(): void {
  element('play').textContent = playback.buttonLabel;
  input('time').value = String(Math.round(playback.position));
  element('clock').textContent = `${playback.position.toFixed(0)}°`;
  bench?.show({ angle: (playback.position * Math.PI) / 180, currents: run[indexAt(playback.position)]!.currents });
  showFigures();
  drawCharts();
}

function showFigures(): void {
  const strongest = (spectrum.torque.indexOf(Math.max(...spectrum.torque)) + 1) * motor.polePairs * (speedOf() / 60);
  const shown = (text: string) => (playback.finished ? text : '–');
  element('torque-ripple').textContent = shown(`± ${percent(rippleSize(run, 'trueCurrent'))} %`);
  element('log-ripple').textContent = shown(`± ${percent(rippleSize(run, 'seenCurrent'))} %`);
  element('strongest').textContent = shown(`${strongest.toFixed(0)} Hz`);
  compare('guess-bumps', 'bumps-check', bumpsPerTurn(faultOf(), motor.polePairs), 'bumps');
  compare('guess-frequency', 'frequency-check', rippleFrequency(faultOf(), motor.polePairs, speedOf()), 'Hz');
}

function compare(guessId: string, checkId: string, expected: number, unit: string): void {
  const guess = input(guessId).valueAsNumber;
  const close = Math.abs(guess - expected) <= 0.03 * expected;
  element(checkId).textContent = !playback.finished || Number.isNaN(guess) ? '' : `${close ? 'Right:' : 'Not quite. It is'} ${expected.toFixed(0)} ${unit}.`;
}

function drawCharts(): void {
  const points = (name: TrackName) => [...run.map(({ angle }, i) => ({ x: (angle * 180) / Math.PI, value: 100 * ripple[name][i]! })), { x: 360, value: 100 * ripple[name][0]! }];
  const reach = 115 * Math.max(...ripple.torque.map(Math.abs), ...ripple.log.map(Math.abs));
  drawChart(element<SVGSVGElement>('ripple-chart'), {
    title: 'Ripple over one turn', unit: '%', height: 220, axis, playhead: playback.position, digits: 0, showAxis: true, keyWidth: 72,
    range: [-reach, reach],
    traces: [{ colour: '--speed', label: 'log', points: points('log') }, { colour: '--current', label: 'torque', points: points('torque') }],
  });
  const hidden = playback.finished ? 100 : 0;
  drawBars(element<SVGSVGElement>('spectrum'), {
    title: 'Size at each multiple of the electrical frequency', unit: '%', height: 200, top: 6, keyWidth: 72,
    names: Array.from({ length: highestOrder }, (_, i) => `${i + 1} ×`),
    series: [
      { colour: '--speed', label: 'log', values: spectrum.log.map((share) => hidden * share) },
      { colour: '--current', label: 'torque', values: spectrum.torque.map((share) => hidden * share) },
    ],
  });
}

function fillTable(): void {
  element('rows').innerHTML = Array.from({ length: 73 }, (_, i) => {
    const index = indexAt(5 * i);
    return `<tr><td>${5 * i}</td><td>${percent(ripple.torque[index]!, 2)}</td><td>${percent(ripple.log[index]!, 2)}</td></tr>`;
  }).join('');
}

function showVerdicts(): void {
  const bandwidth = input('bandwidth').valueAsNumber;
  element('bandwidth-out').textContent = `${bandwidth} rad/s`;
  const judge = element<HTMLSelectElement>('judge').value as Signal;
  const cured = [...document.querySelectorAll<HTMLInputElement>('input[name=cure]:checked')].map(({ value }) => value as FaultName);
  const results = faultNames.map((fault) => ({ fault, ...judgeMotor(fault, { bandwidth, cured, judge }) }));
  element('verdicts').innerHTML = results.map(({ fault, log, torque, calledQuiet, isQuiet }) =>
    `<li><strong>${motorLabels[fault]}: ${calledQuiet ? 'looks quiet' : 'hums'}</strong><span class="why number soft">log ± ${percent(log)} %, torque ± ${percent(torque)} %</span><span class="call ${isQuiet ? 'pass">✓ Quiet' : 'fail">✗ Hums'}</span></li>`).join('');
  element('conclusion').textContent = conclude(results);
}

function conclude(outcomes: readonly Outcome[]): string {
  const fooled = outcomes.filter(({ calledQuiet, isQuiet }) => calledQuiet && !isQuiet).length;
  const humming = outcomes.filter(({ isQuiet }) => !isQuiet).length;
  if (fooled > 0) return `The log calls ${fooled === 1 ? 'one motor' : `${fooled} motors`} quiet that still ${fooled === 1 ? 'hums' : 'hum'}.`;
  if (humming > 0) return `${humming === 1 ? 'One motor still hums' : `${humming} motors still hum`}, and you know it.`;
  return 'All three motors are quiet, in the log and on the shaft.';
}

function readAt(degrees: number): string | undefined {
  if (degrees > playback.position) return undefined;
  const index = indexAt(degrees);
  return `${degrees}°: torque ${percent(ripple.torque[index]!)} %, log ${percent(ripple.log[index]!)} %`;
}

function bind(): void {
  element('play').addEventListener('click', () => playback.toggle());
  input('time').addEventListener('input', () => playback.seek(input('time').valueAsNumber));
  input('speed').addEventListener('input', setUp);
  document.querySelectorAll('input[name=fault]').forEach((radio) => radio.addEventListener('change', setUp));
  for (const id of ['guess-bumps', 'guess-frequency']) input(id).addEventListener('input', showFigures);
  for (const id of ['bandwidth', 'judge']) element(id).addEventListener('input', showVerdicts);
  document.querySelectorAll('input[name=cure]').forEach((box) => box.addEventListener('change', showVerdicts));
  bindScrub({ plots: element('plots'), chart: element<SVGSVGElement>('ripple-chart'), tip: element('tip'), axis, seek: (angle) => playback.seek(angle), read: readAt });
  const layout = new ResizeObserver(() => { bench?.resize(); drawCharts(); });
  layout.observe(element('stage'));
  layout.observe(element('plots'));
}

bind();
setUp();
showVerdicts();
