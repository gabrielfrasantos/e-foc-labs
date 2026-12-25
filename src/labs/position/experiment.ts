import { teknicM2310 } from '../../sim/motor';
import type { MoveSample } from '../../sim/positionMove';
import { recordMove } from '../../sim/positionMove';

export const fullTurn = 2 * Math.PI;
const armInertia = 2.75e-4; // kg·m²
export const motor = { ...teknicM2310, inertia: teknicM2310.inertia + armInertia, maxCurrent: 3 };
export const speedBandwidth = 100; // rad/s
const planSpeed = 5; // turns/s
const durationMs = 2000;
const closeEnough = 1; // °

export const moves = [10, 90, 540] as const; // °
export type Move = (typeof moves)[number];

// The planned acceleration in turns/s², or nothing if the request jumps to the target
export type Plan = number | undefined;

export const degrees = (radians: number) => (360 * radians) / fullTurn;

export function runMove(move: Move, gain: number, plan: Plan): MoveSample[] {
  const profile = plan === undefined ? undefined : { speed: planSpeed * fullTurn, acceleration: plan * fullTurn };
  return recordMove({ motor, distance: (move * fullTurn) / 360, gain, speedBandwidth, durationMs, ...(profile && { profile }) });
}

export interface MoveResult {
  readonly arrivalMs: number; // from here on, the arm stays within 1° of the target
  readonly past: number; // °
  readonly topSpeed: number; // turns/s
}

export function judge(samples: readonly MoveSample[], move: Move): MoveResult {
  const lastAway = samples.findLastIndex(({ angle }) => Math.abs(degrees(angle) - move) > closeEnough);
  return {
    arrivalMs: lastAway + 1,
    past: Math.max(...samples.map(({ angle }) => degrees(angle) - move), 0),
    topSpeed: Math.max(...samples.map(({ speed }) => speed)) / fullTurn,
  };
}

export const timeLimits: Readonly<Record<Move, number>> = { 10: 150, 90: 350, 540: 600 }; // ms

export interface MoveVerdict extends MoveResult {
  readonly passed: boolean;
}

export function tryMove(move: Move, gain: number, plan: Plan): MoveVerdict {
  const result = judge(runMove(move, gain, plan), move);
  return { ...result, passed: result.arrivalMs <= timeLimits[move] && result.past <= closeEnough };
}
