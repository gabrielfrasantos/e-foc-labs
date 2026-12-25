import { describe, expect, test } from 'vitest';
import type { Move, Plan } from '../src/labs/position/experiment';
import { judge, motor, moves, runMove, tryMove } from '../src/labs/position/experiment';
import { planMove } from '../src/sim/profile';
import { brakingDistance, highestSafeGain, strongestBraking, topSpeed } from '../src/theory/move';

const gains = Array.from({ length: 27 }, (_, i) => 4 + i);
const past = (gain: number, move: Move = 540) => judge(runMove(move, gain, undefined), move).past;
const passing = (gain: number, plan: Plan) => moves.filter((move) => tryMove(move, gain, plan).passed);

describe('a jump of one and a half turns', () => {
  test('reaches half a turn per second for each unit of gain', () => {
    expect(judge(runMove(540, 8, undefined), 540).topSpeed).toBeCloseTo(topSpeed(8), 1);
  });

  test('runs past the target above the gain that braking allows', () => {
    expect(strongestBraking(motor)).toBeCloseTo(65, 0);
    expect(highestSafeGain(motor)).toBeCloseTo(16.1, 1);
    expect(past(15)).toBeLessThan(0.1);
    expect(past(17)).toBeGreaterThan(10);
  });

  test('goes past by about the braking distance that is missing', () => {
    const reached = judge(runMove(540, 20, undefined), 540);
    expect(reached.past).toBeCloseTo(87, 0);
    const missing = 360 * (brakingDistance(motor, reached.topSpeed) - 0.5);
    expect(Math.abs(reached.past - missing)).toBeLessThan(15);
  });
});

test('no gain of the slider runs past on a short move', () => {
  for (const move of [10, 90] as const) for (const gain of [4, 16, 30]) expect(past(gain, move)).toBeLessThan(0.1);
});

test('no gain passes all three moves when the request jumps', () => {
  for (const gain of gains) expect(passing(gain, undefined).length).toBeLessThan(3);
  expect(passing(20, undefined)).toEqual([10, 90]);
});

test('a plan within the reach of the motor passes at every gain, and one beyond it does not', () => {
  for (const gain of [4, 8, 20, 30]) expect(passing(gain, 30)).toEqual([10, 90, 540]);
  for (const plan of [5, 70, 90]) expect(passing(20, plan).length).toBeLessThan(3);
});

test('a plan starts and ends at rest and never exceeds its limits', () => {
  for (const distance of [0.2, 9]) {
    const plan = planMove(distance, { speed: 20, acceleration: 200 });
    const samples = Array.from({ length: 201 }, (_, i) => plan.at((i / 200) * plan.duration));
    expect(samples[0]!.angle).toBeCloseTo(0, 6);
    expect(samples.at(-1)!.angle).toBeCloseTo(distance, 6);
    expect(samples.at(-1)!.speed).toBeCloseTo(0, 6);
    expect(Math.max(...samples.map(({ speed }) => speed))).toBeLessThan(20.001);
    const travelled = samples.slice(1).reduce((sum, { speed }, i) => sum + ((speed + samples[i]!.speed) / 2) * (plan.duration / 200), 0);
    expect(travelled).toBeCloseTo(distance, 2);
  }
});
