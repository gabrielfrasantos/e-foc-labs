import type { LoopSetup } from '../sim/delayedLoop';
import { DelayedLoop, period } from '../sim/delayedLoop';

const smallCurrent = 0.5; // A, far below the voltage limit

// A loop settles when its error keeps shrinking after a small step. At the voltage limit an oscillation stops growing, but it does not shrink.
export function settles(setup: LoopSetup): boolean {
  const loop = new DelayedLoop(setup);
  const errors = Array.from({ length: 400 }, () => Math.abs(smallCurrent - loop.step(smallCurrent).current));
  const [earlier, later] = [Math.max(...errors.slice(100, 200)), Math.max(...errors.slice(300, 400))];
  return later < 1e-6 || later < earlier / 2;
}

// How many times the gain can grow before the loop no longer settles
export function measureGainLeft(setup: LoopSetup): number {
  return bisect(0.05, 40, (factor) => settles({ ...setup, bandwidth: setup.bandwidth * factor }));
}

// rad. Puts a sine on the reference and finds the frequency where the current is as large as the error.
export function measurePhaseMargin(setup: LoopSetup): number {
  const highest = Math.min(3 * setup.bandwidth, (0.9 * Math.PI) / period);
  const crossover = bisect(setup.bandwidth / 3, highest, (frequency) => measureLoop(setup, frequency).gain > 1);
  return Math.PI + measureLoop(setup, crossover).phase;
}

// Compares the current with the error at one frequency, after the start has died out
function measureLoop(setup: LoopSetup, frequency: number): { gain: number; phase: number } {
  const loop = new DelayedLoop(setup);
  const settling = 400;
  const perTurn = (2 * Math.PI) / (frequency * period);
  const counted = Math.round(Math.round(600 / perTurn) * perTurn);
  const sums = { errorCos: 0, errorSin: 0, currentCos: 0, currentSin: 0 };
  for (let i = 0; i < settling + counted; i += 1) {
    const angle = frequency * period * i;
    const reference = smallCurrent * Math.sin(angle);
    const { current } = loop.step(reference);
    if (i < settling) continue;
    sums.errorCos += (reference - current) * Math.cos(angle);
    sums.errorSin += (reference - current) * Math.sin(angle);
    sums.currentCos += current * Math.cos(angle);
    sums.currentSin += current * Math.sin(angle);
  }
  const difference = Math.atan2(sums.currentCos, sums.currentSin) - Math.atan2(sums.errorCos, sums.errorSin);
  const turn = 2 * Math.PI;
  return {
    gain: Math.hypot(sums.currentCos, sums.currentSin) / Math.hypot(sums.errorCos, sums.errorSin),
    phase: difference > 0 ? difference - turn : difference,
  };
}

// The largest value that still holds, when everything below it holds and everything above it does not
function bisect(low: number, high: number, holds: (value: number) => boolean): number {
  let [inside, outside] = [low, high];
  for (let i = 0; i < 14; i += 1) {
    const middle = Math.sqrt(inside * outside);
    if (holds(middle)) inside = middle;
    else outside = middle;
  }
  return inside;
}
