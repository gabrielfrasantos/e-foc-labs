import type { StallSample } from '../../sim/stall';
import { recordStall } from '../../sim/stall';
import type { MotorParameters } from '../../sim/motor';
import { teknicM2310, torqueConstant } from '../../sim/motor';
import { clarke } from '../../sim/transforms';

export const motor = teknicM2310;
export const request = 5; // A
export const requestedTorque = torqueConstant(motor) * request;
export const rampMs = 50;
export const durationMs = 100;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export const runStall = (errorDegrees: number, sensorGain: number, actual: MotorParameters = motor): StallSample[] =>
  recordStall({ motor: actual, assumed: motor, angleError: radians(errorDegrees), sensorGain }, request, rampMs, durationMs);

export type DriveName = 'healthy' | 'angle' | 'sensors' | 'magnets';
export const driveNames: readonly DriveName[] = ['healthy', 'angle', 'sensors', 'magnets'];

const runDrive: Readonly<Record<DriveName, () => StallSample[]>> = {
  healthy: () => runStall(0, 1),
  angle: () => runStall(25, 1),
  sensors: () => runStall(0, 1.2),
  magnets: () => runStall(0, 1, { ...motor, fluxLinkage: 0.85 * motor.fluxLinkage }),
};

const finals = Object.fromEntries(driveNames.map((name) => [name, runDrive[name]().at(-1)!])) as Record<DriveName, StallSample>;

export type InstrumentName = 'log' | 'clamp' | 'scale';

interface Instrument {
  readonly unit: string;
  readonly digits: number;
  readonly expected: number;
  readonly read: (sample: StallSample) => number;
}

const scaleGain = 0.985; // an ordinary scale, 1.5 % low

const magnitude = ({ currents }: StallSample) => {
  const { alpha, beta } = clarke(currents);
  return Math.hypot(alpha, beta);
};

export const instruments: Readonly<Record<InstrumentName, Instrument>> = {
  log: { unit: 'A', digits: 2, expected: request, read: ({ seenCurrent }) => seenCurrent },
  clamp: { unit: 'A', digits: 2, expected: request, read: magnitude },
  scale: { unit: 'N·m', digits: 3, expected: requestedTorque, read: ({ trueTorque }) => scaleGain * trueTorque },
};

export interface Outcome {
  readonly reading: number;
  readonly deviation: number; // share of the expected value
  readonly passed: boolean;
  readonly correct: boolean; // only the healthy drive should pass
}

export function testDrive(name: DriveName, instrument: InstrumentName, tolerance: number): Outcome {
  const { expected, read } = instruments[instrument];
  const reading = read(finals[name]);
  const deviation = reading / expected - 1;
  const passed = Math.abs(deviation) <= tolerance;
  return { reading, deviation, passed, correct: passed === (name === 'healthy') };
}
