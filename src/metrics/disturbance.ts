export interface DisturbanceMetrics {
  readonly maxDeviation: number;
  readonly leftBand: boolean;
  readonly recoveryMs: number | undefined; // undefined: still outside the band at the end of the window
}

// The recovery ends at the first sample after the last one outside the band, as in e-foc.
export function measureDisturbance(response: readonly number[], reference: number, band: number, sampleMs = 1): DisturbanceMetrics {
  const deviations = response.map((value) => Math.abs(value - reference));
  const lastOutside = deviations.findLastIndex((deviation) => deviation > band);
  const recovered = lastOutside < response.length - 1;
  return {
    maxDeviation: Math.max(...deviations),
    leftBand: lastOutside >= 0,
    recoveryMs: recovered ? (lastOutside + 1) * sampleMs : undefined,
  };
}

export interface RecoveryTest {
  readonly band: number;
  readonly limitMs: number;
  readonly rejectIfNeverLeft: boolean;
}

export type Verdict = 'pass' | 'too-slow' | 'never-recovered' | 'never-left';

export function judge({ limitMs, rejectIfNeverLeft }: RecoveryTest, metrics: DisturbanceMetrics): Verdict {
  if (!metrics.leftBand) return rejectIfNeverLeft ? 'never-left' : 'pass';
  if (metrics.recoveryMs === undefined) return 'never-recovered';
  return metrics.recoveryMs <= limitMs ? 'pass' : 'too-slow';
}
