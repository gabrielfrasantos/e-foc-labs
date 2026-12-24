import { speedGains } from '../sim/controllers';
import type { MotorParameters } from '../sim/motor';
import { torqueConstant } from '../sim/motor';

export interface LoadStepPrediction {
  readonly slowPole: number; // rad/s, positive
  readonly fastPole: number; // rad/s, positive
  readonly peakMs: number;
  readonly maxDeviation: number; // rad/s
  readonly lostAngle: number; // rad
  errorAt(timeMs: number): number; // rad/s, positive while the speed is below the reference
}

// J·s² + (Kt·Kp + B)·s + Kt·Ki, with an ideal current loop and no sampling delay. The PI must have its integral.
export function predictLoadStep(motor: MotorParameters, bandwidth: number, loadTorque: number): LoadStepPrediction {
  const { kp, integralZero } = speedGains(motor, bandwidth, true);
  const stiffness = torqueConstant(motor) * kp;
  const halfSum = (stiffness + motor.viscousFriction) / (2 * motor.inertia);
  const product = (stiffness * integralZero) / motor.inertia;
  const halfGap = Math.sqrt(halfSum * halfSum - product);
  const slowPole = halfSum - halfGap;
  const fastPole = halfSum + halfGap;

  const amplitude = loadTorque / (motor.inertia * (fastPole - slowPole));
  const errorAt = (timeMs: number) => amplitude * (Math.exp((-slowPole * timeMs) / 1000) - Math.exp((-fastPole * timeMs) / 1000));
  const peakMs = (1000 * Math.log(fastPole / slowPole)) / (fastPole - slowPole);

  return { slowPole, fastPole, peakMs, maxDeviation: Math.abs(errorAt(peakMs)), lostAngle: loadTorque / (stiffness * integralZero), errorAt };
}

export function predictRecoveryMs(prediction: LoadStepPrediction, band: number): number {
  if (prediction.maxDeviation <= band) return 0;
  let inside = prediction.peakMs + 1;
  while (Math.abs(prediction.errorAt(inside)) > band) inside *= 2;
  let outside = prediction.peakMs;
  while (inside - outside > 0.01) {
    const middle = (inside + outside) / 2;
    if (Math.abs(prediction.errorAt(middle)) > band) outside = middle;
    else inside = middle;
  }
  return inside;
}
