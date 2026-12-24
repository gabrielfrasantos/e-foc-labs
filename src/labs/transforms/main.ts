import '@fontsource-variable/literata';
import type { SpaceAnchor, ViewName } from '../../scene/currentSpace';
import { CurrentSpace } from '../../scene/currentSpace';
import type { TurnSample } from '../../sim/steadyTurn';
import { drawChart } from '../../ui/chart';
import { createScene, element, input } from '../../ui/dom';
import { Playback } from '../../ui/playback';
import { bindScrub } from '../../ui/scrub';
import { Tween } from '../../ui/tween';
import type { CheckName, ReaderName } from './experiment';
import { checkNames, checks, currentsAt, meterAngle, motor, readTurn, readerNames, readers, recordCurrents, view } from './experiment';

const axis = { start: 0, end: 360, ticks: [0, 90, 180, 270, 360], unit: '°' };
const leftoverSwings = motor.polePairs - 1;
const readerLabels: Record<ReaderName, string> = { correct: 'Correct', mechanical: 'Forgot the pole pairs', swapped: 'Wires b and c swapped', offset: 'Angle off by 90°' };

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const amperes = (value: number) => (Math.abs(value) < 0.005 ? 0 : value).toFixed(2).replace('-', '−');

let current = input('current').valueAsNumber;
let turn: readonly TurnSample[] = recordCurrents(current);
let samples = everyDegree();
let factor = 0; // moves smoothly between the steps of the slider
const playback = new Playback({ start: axis.start, end: axis.end, perSecond: 30 }, refresh);
const unwinding = new Tween();
const tags = [...document.querySelectorAll<HTMLElement>('.tag')];
const space = createSpace();

function everyDegree(): TurnSample[] {
  return Array.from({ length: axis.end + 1 }, (_, degree) => currentsAt(turn, radians(degree)));
}

function createSpace(): CurrentSpace | undefined {
  return createScene(element('stage'), () => {
    const created: CurrentSpace = new CurrentSpace(element<HTMLCanvasElement>('scene'), () => placeTags(created));
    return created;
  });
}

function placeTags(shown: CurrentSpace): void {
  for (const tag of tags) {
    const { x, y } = shown.locate(tag.dataset['anchor'] as SpaceAnchor);
    tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  }
}

const axisNames = () => (input('factor').valueAsNumber === 0 ? ['α', 'β'] : ['d', 'q']) as [string, string];

function setCurrent(): void {
  current = input('current').valueAsNumber;
  turn = recordCurrents(current);
  samples = everyDegree();
  element('current-out').textContent = `${current.toFixed(1)} A`;
  const { currents } = currentsAt(turn, meterAngle);
  element('meters').innerHTML = (['a', 'b', 'c'] as const).map((phase) => `<tr><th>Phase ${phase}</th><td>${amperes(currents[phase])} A</td></tr>`).join('');
  for (const id of ['d-check', 'q-check', 'swings-check']) element(id).textContent = '';
  showView();
  showVerdicts();
}

function setFactor(): void {
  const [from, to] = [factor, input('factor').valueAsNumber];
  describeFactor(to);
  unwinding.start(900, (progress) => {
    factor = from + (to - from) * progress;
    showView();
  });
}

function describeFactor(chosen: number): void {
  const [first, second] = axisNames();
  const notes: Record<number, string> = {
    0: 'The view stands still, like the coils. Both shadows are sine waves, and the one on the wall is phase a itself.',
    1: `The view turns with the rotor itself. ${leftoverSwings} turns are left over.`,
    [motor.polePairs]: 'The view turns with the electrical angle. The thread is straight and N stands still.',
  };
  element('factor-out').textContent = String(chosen);
  element('factor-note').textContent = notes[chosen] ?? `${Math.abs(motor.polePairs - chosen)} turns are left over${chosen > motor.polePairs ? ', the other way round' : ''}.`.replace(/^1 turns are/, '1 turn is');
  element('first-wall').textContent = `Wall: i${first}`;
  element('second-wall').textContent = `Floor: i${second}`;
  element('first-name').innerHTML = `<i>i</i><sub>${first}</sub>, up in the view, A`;
  element('second-name').innerHTML = `<i>i</i><sub>${second}</sub>, towards you, A`;
}

function showView(): void {
  space?.setThread(samples.map((sample) => view(sample, factor)));
  fillTable();
  refresh();
}

function refresh(): void {
  const angle = radians(playback.position);
  const now = currentsAt(turn, angle);
  const vector = view(now, factor);
  element('play').textContent = playback.buttonLabel;
  input('angle').value = String(playback.position);
  element('clock').textContent = `${playback.position.toFixed(0)}°`;
  element('first').textContent = amperes(vector.d);
  element('second').textContent = amperes(vector.q);
  element('size').textContent = amperes(Math.hypot(vector.d, vector.q));
  space?.show({ rotorAngle: angle, northAngle: (motor.polePairs - factor) * angle, phaseAngle: -factor * angle, currents: now.currents, vector });
  drawCharts();
}

function drawCharts(): void {
  const [first, second] = axisNames();
  const shared = { unit: 'A', axis, playhead: playback.position, digits: 0, range: [-1.15 * current, 1.15 * current] as const };
  const points = (read: (sample: TurnSample) => number) => samples.map((sample, x) => ({ x, value: read(sample) }));
  drawChart(element<SVGSVGElement>('phase-chart'), {
    ...shared, title: 'Phase currents', height: 190, showAxis: false,
    traces: (['a', 'b', 'c'] as const).map((phase) => ({ colour: `--phase-${phase}`, label: `i${phase}`, points: points(({ currents }) => currents[phase]) })),
  });
  drawChart(element<SVGSVGElement>('view-chart'), {
    ...shared, title: 'In your view', height: 190, showAxis: true,
    traces: [
      { colour: '--current', label: `i${first}`, points: points((sample) => view(sample, factor).d) },
      { colour: '--speed', label: `i${second}`, points: points((sample) => view(sample, factor).q) },
    ],
  });
}

function fillTable(): void {
  element('rows').innerHTML = samples.filter((_, degree) => degree % 10 === 0).map((sample, i) => {
    const { d, q } = view(sample, factor);
    const { a, b, c } = sample.currents;
    return `<tr><td>${i * 10}</td>${[a, b, c, d, q].map((value) => `<td>${amperes(value)}</td>`).join('')}</tr>`;
  }).join('');
}

function checkGuesses(): void {
  const { currents } = currentsAt(turn, meterAngle);
  const { d, q } = readers.correct(currents, meterAngle);
  const compare = (guessId: string, checkId: string, measured: number, tolerance: number, answer: string) => {
    const guess = input(guessId).valueAsNumber;
    const verdict = Math.abs(guess - measured) <= tolerance ? 'Right.' : 'Not quite.';
    element(checkId).textContent = Number.isNaN(guess) ? 'Write down a guess first.' : `${verdict} ${answer}`;
  };
  compare('guess-d', 'd-check', d, 0.1, `Measured ${amperes(d)} A.`);
  compare('guess-q', 'q-check', q, 0.1, `Measured ${amperes(q)} A.`);
  compare('guess-swings', 'swings-check', leftoverSwings, 0.1, `${leftoverSwings} times: 4 turns of current less 1 turn of the view.`);
}

function showVerdicts(): void {
  const chosen = checkNames.filter((name) => document.querySelector<HTMLInputElement>(`[data-check=${name}]`)!.checked);
  const results = readerNames.map((reader) => {
    const readings = readTurn(turn, reader);
    const outcome = new Map(chosen.map((name) => [name, checks[name](readings, current)]));
    return { reader, outcome, passed: [...outcome.values()].every(Boolean) };
  });
  element('verdicts').innerHTML = results.map(({ reader, outcome, passed }) => {
    const marks = checkNames.map((name) => `<td>${mark(outcome.get(name))}</td>`).join('');
    return `<tr><td>${readerLabels[reader]}</td>${marks}<td class="call ${passed ? 'pass">✓ Pass' : 'fail">✗ Fail'}</td></tr>`;
  }).join('');
  element('conclusion').textContent = conclude(chosen, results.filter(({ reader, passed }) => reader !== 'correct' && passed).length);
}

const mark = (passed: boolean | undefined) => (passed === undefined ? '<span class="soft">off</span>' : passed ? '<span class="pass">✓</span>' : '<span class="fail">✗</span>');

function conclude(chosen: readonly CheckName[], missed: number): string {
  if (chosen.length === 0) return 'No check is on, so every version passes.';
  if (missed > 0) return `${missed === 1 ? 'One wrong version still passes' : `${['', '', 'Two', 'All three'][missed]} wrong versions pass`}.`;
  if (chosen.includes('length')) return 'Only the correct code passes. Now switch the length check off: does it matter?';
  return 'Only the correct code passes. Each of these two checks misses a mistake that the other one catches.';
}

function readAt(degree: number): string | undefined {
  if (degree > playback.position) return undefined;
  const sample = samples[degree]!;
  const { a, b, c } = sample.currents;
  const { d, q } = view(sample, factor);
  const [first, second] = axisNames();
  return `${degree}°: a ${amperes(a)}, b ${amperes(b)}, c ${amperes(c)}, ${first} ${amperes(d)}, ${second} ${amperes(q)} A`;
}

function bind(): void {
  element('play').addEventListener('click', () => playback.toggle());
  input('angle').addEventListener('input', () => playback.seek(input('angle').valueAsNumber));
  input('factor').addEventListener('input', setFactor);
  input('current').addEventListener('input', setCurrent);
  element('check').addEventListener('click', checkGuesses);
  document.querySelectorAll('[data-check]').forEach((box) => box.addEventListener('change', showVerdicts));
  document.querySelectorAll<HTMLElement>('[data-view]').forEach((button) => button.addEventListener('click', () => space?.look(button.dataset['view'] as ViewName)));
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refresh);
  bindScrub({ plots: element('plots'), chart: element<SVGSVGElement>('phase-chart'), tip: element('tip'), axis, seek: (degree) => playback.seek(degree), read: readAt });
  const layout = new ResizeObserver(() => { space?.resize(); drawCharts(); });
  layout.observe(element('stage'));
  layout.observe(element('plots'));
}

playback.position = axis.end;
space?.frame();
bind();
describeFactor(0);
setCurrent();
