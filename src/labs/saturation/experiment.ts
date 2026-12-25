import type { WheelSample } from '../../sim/heldWheel';
import { recordHeldWheel } from '../../sim/heldWheel';
import { teknicM2310 } from '../../sim/motor';

const wheelInertia = 5e-5; // kg·m²
export const motor = { ...teknicM2310, inertia: teknicM2310.inertia + wheelInertia, maxCurrent: 3 };
export const bandwidth = 25; // rad/s
export const usualTurns = 5; // turns per second
export const durationMs = 2000;
export const fullTurn = 2 * Math.PI;

export type ControllerName = 'stops' | 'never' | 'late';
export const controllerNames: readonly ControllerName[] = ['stops', 'never', 'late'];
export const lateLimit = 9; // A

const integralLimits: Readonly<Record<ControllerName, number | undefined>> = { stops: undefined, never: Infinity, late: lateLimit };

export const runWheel = (name: ControllerName, turnsPerSecond: number, heldMs: number): WheelSample[] =>
  recordHeldWheel({ motor, request: turnsPerSecond * fullTurn, bandwidth, integralLimit: integralLimits[name], heldMs, durationMs });

export const turnsBehind = ({ timeMs, angle }: WheelSample, turnsPerSecond: number) => (turnsPerSecond * timeMs) / 1000 - angle / fullTurn;

export const highestAsked = (run: readonly WheelSample[]) => Math.max(...run.map(({ asked }) => asked));

// Turns per second
export const topSpeed = (run: readonly WheelSample[]) => Math.max(...run.map(({ speed }) => speed)) / fullTurn;

export interface WheelTest {
  readonly turnsPerSecond: number;
  readonly heldMs: number;
  readonly allowedExcess: number; // share of the request
}

export interface Outcome {
  readonly asked: number; // A
  readonly top: number; // turns per second
  readonly passed: boolean;
  readonly correct: boolean;
}

export function testController(name: ControllerName, { turnsPerSecond, heldMs, allowedExcess }: WheelTest): Outcome {
  const run = runWheel(name, turnsPerSecond, heldMs);
  const top = topSpeed(run);
  const passed = top <= (1 + allowedExcess) * turnsPerSecond;
  return { asked: highestAsked(run), top, passed, correct: passed === (name === 'stops') };
}
