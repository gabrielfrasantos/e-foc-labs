import { spaceVectorDuties } from './modulation';
import type { MotorParameters } from './motor';
import type { ThreePhase, TwoPhase } from './transforms';
import { clarke, inversePark, park } from './transforms';

// The values of e-foc's own board
export const board = {
  deadTime: 0.5, // µs
  diodeDrop: 0.8, // V
  gateVoltage: 15, // V
  shunt: 0.02, // Ω
  middle: 1.65, // V, the amplifier's output without current
  voltsPerAmpere: 0.2,
  settling: 0.2, // µs, time constant of the amplifier
};

export const periodUs = 50;
const stepUs = 0.05;
export const samplesPerUs = Math.round(1 / stepUs);

export interface BoardSetup {
  readonly motor: MotorParameters;
  readonly speed: number; // rad/s
  readonly current: number; // A, the average of phase a, which is at its highest value
}

export interface BoardSample {
  readonly timeUs: number; // from the counter's zero, the middle of the low time
  readonly gateHigh: number; // V, against ground
  readonly gateLow: number;
  readonly phase: number;
  readonly shunt: number;
  readonly amplifier: number;
  readonly wire: number; // A
}

export interface BoardRecord {
  readonly duty: number; // share of the period that phase a is at the supply
  readonly samples: readonly BoardSample[];
}

type Name = keyof ThreePhase;
type Interval = readonly [from: number, to: number]; // µs in a period

interface Leg {
  readonly highGate: Interval;
  readonly lowGate: Interval; // off between these two
  readonly atSupply: Interval;
}

const each = (read: (name: Name) => number): ThreePhase => ({ a: read('a'), b: read('b'), c: read('c') });
const inside = (time: number, [from, to]: Interval) => time >= from && time < to;

// The direction of the average current decides which diode conducts in the dead time. The drive corrects its duty for that.
function buildLeg(duty: number, current: number): Leg {
  const { deadTime } = board;
  const outwards = current >= 0;
  const corrected = duty + (outwards ? 1 : -1) * (deadTime / periodUs);
  const up = ((1 - corrected) * periodUs) / 2;
  const down = periodUs - up;
  return { highGate: [up + deadTime, down], lowGate: [up, down + deadTime], atSupply: outwards ? [up + deadTime, down] : [up, down + deadTime] };
}

// Two periods of the board with the rotor frozen at the angle where phase a carries the most current
export function recordBoard({ motor, speed, current }: BoardSetup): BoardRecord {
  const { resistance, inductance, supplyVoltage: busVoltage } = motor;
  const average = { a: current, b: -current / 2, c: -current / 2 };
  const electricalSpeed = speed * motor.polePairs;
  const angle = -Math.PI / 2;
  const { q } = park(clarke(average), angle);
  const backEmf = electricalSpeed * motor.fluxLinkage;
  const voltage = inversePark({ d: -electricalSpeed * inductance * q, q: resistance * q + backEmf }, angle);
  const duties = dutiesFor(voltage, busVoltage);
  const legs = { a: buildLeg(duties.a, average.a), b: buildLeg(duties.b, average.b), c: buildLeg(duties.c, average.c) };
  const opposing = averageOpposing(duties, average, motor);

  let currents: ThreePhase = average;
  let amplifier = board.middle + board.voltsPerAmpere * current;
  const samples = [capture(0, legs.a, currents.a, amplifier, busVoltage)];
  for (let index = 1; index <= (2 * periodUs) / stepUs; index += 1) {
    const start = (((index - 1) * stepUs) % periodUs);
    const nodes = each((name) => busVoltage * share(legs[name].atSupply, start));
    const star = (nodes.a + nodes.b + nodes.c) / 3;
    currents = each((name) => currents[name] + ((nodes[name] - star - resistance * currents[name] - opposing[name]) * stepUs * 1e-6) / inductance);
    const sample = capture(index * stepUs, legs.a, currents.a, amplifier, busVoltage);
    amplifier += (board.middle - (sample.shunt / board.shunt) * board.voltsPerAmpere - amplifier) * (1 - Math.exp(-stepUs / board.settling));
    samples.push({ ...sample, amplifier });
  }
  return { duty: duties.a, samples };
}

function dutiesFor(voltage: TwoPhase, busVoltage: number): ThreePhase {
  const perUnit = Math.sqrt(3) / busVoltage;
  return spaceVectorDuties({ alpha: voltage.alpha * perUnit, beta: voltage.beta * perUnit });
}

// What the motor holds against the board on average, so the average currents stay where they are
function averageOpposing(duties: ThreePhase, average: ThreePhase, { resistance, supplyVoltage: busVoltage }: MotorParameters): ThreePhase {
  const mean = (duties.a + duties.b + duties.c) / 3;
  return each((name) => (duties[name] - mean) * busVoltage - resistance * average[name]);
}

// How much of a step lies inside the interval
const share = ([from, to]: Interval, start: number) => Math.max(Math.min(to, start + stepUs) - Math.max(from, start), 0) / stepUs;

function capture(timeUs: number, leg: Leg, wire: number, amplifier: number, busVoltage: number): BoardSample {
  const { diodeDrop, gateVoltage, shunt } = board;
  const time = timeUs % periodUs;
  const [high, low, atSupply] = [inside(time, leg.highGate), !inside(time, leg.lowGate), inside(time, leg.atSupply)];
  const dead = !high && !low;
  const phase = atSupply ? busVoltage + (dead ? diodeDrop : 0) : dead ? -diodeDrop : 0;
  return { timeUs, gateHigh: phase + (high ? gateVoltage : 0), gateLow: low ? gateVoltage : 0, phase, shunt: atSupply ? 0 : -wire * shunt, amplifier, wire };
}
