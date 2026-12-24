export interface TimedValue {
  readonly timeMs: number;
  readonly value: number;
}

export interface StepMetrics {
  readonly riseMs: number | undefined; // from 10 to 90 % of the request, undefined when it does not get there
  readonly overshoot: number; // share of the request
  readonly finalError: number; // share of the request, positive when the value stays below it
}

const finalWindowMs = 1;

export function measureStep(trace: readonly TimedValue[], request: number): StepMetrics {
  const [low, high] = [crossing(trace, 0.1 * request), crossing(trace, 0.9 * request)];
  const end = trace.at(-1)!.timeMs;
  const last = trace.filter(({ timeMs }) => timeMs >= end - finalWindowMs);
  const mean = last.reduce((sum, { value }) => sum + value, 0) / last.length;
  return {
    riseMs: low === undefined || high === undefined ? undefined : high - low,
    overshoot: Math.max(...trace.map(({ value }) => value)) / request - 1,
    finalError: 1 - mean / request,
  };
}

// The first time the trace reaches the level, on a straight line between two samples
function crossing(trace: readonly TimedValue[], level: number): number | undefined {
  const i = trace.findIndex(({ value }) => value >= level);
  if (i <= 0) return undefined;
  const [before, after] = [trace[i - 1]!, trace[i]!];
  return before.timeMs + ((level - before.value) / (after.value - before.value)) * (after.timeMs - before.timeMs);
}
