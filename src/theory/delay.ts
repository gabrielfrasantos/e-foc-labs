import { period } from '../sim/delayedLoop';

// s. A voltage held for one period acts on average half a period after it starts.
export const totalDelay = (delayPeriods: number) => (delayPeriods + 0.5) * period;

// rad, for a PI that cancels the winding
export const phaseMargin = (bandwidth: number, delayPeriods: number) => Math.PI / 2 - bandwidth * totalDelay(delayPeriods);

// rad/s, where the margin is used up
export const fastestLoop = (delayPeriods: number) => Math.PI / 2 / totalDelay(delayPeriods);
