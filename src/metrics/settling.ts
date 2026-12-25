export interface SettledTest {
  readonly stillPerMs: number; // rad, the largest movement in one millisecond that still counts as standing still
  readonly windowMs: number; // for how long
}

// The index of the sample at which the test calls the rotor settled. One sample per millisecond.
export function findSettled(angles: readonly number[], { stillPerMs, windowMs }: SettledTest): number | undefined {
  let still = 0;
  for (let i = 1; i < angles.length; i += 1) {
    still = Math.abs(angles[i]! - angles[i - 1]!) < stillPerMs ? still + 1 : 0;
    if (still >= windowMs) return i;
  }
  return undefined;
}

export interface Swing {
  readonly frequency: number | undefined; // Hz, undefined without a full swing
  readonly remaining: number; // rad, the largest distance from rest in the last tenth of the run
}

const visibleSwing = 0.001; // rad

export function measureSwing(angles: readonly number[], rest: number): Swing {
  const errors = angles.map((angle) => angle - rest);
  const crossings: number[] = [];
  let peak = 0;
  for (let i = 1; i < errors.length; i += 1) {
    const [before, now] = [errors[i - 1]!, errors[i]!];
    peak = Math.max(peak, Math.abs(before));
    if (before > 0 === now > 0 || peak < visibleSwing) continue;
    crossings.push(i - 1 + before / (before - now));
    peak = 0;
  }
  const span = crossings.length < 3 ? undefined : crossings.at(-1)! - crossings[0]!;
  return {
    frequency: span === undefined ? undefined : (1000 * (crossings.length - 1)) / 2 / span,
    remaining: Math.max(...errors.slice(-Math.ceil(errors.length / 10)).map(Math.abs)),
  };
}
