import type { RotatingFrame, ThreePhase, TwoPhase } from './transforms';
import { inverseClarke } from './transforms';

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);

// Voltages here are per unit of Vdc / √3, the largest phase voltage the inverter reaches without distortion.
export function limitToCircle(voltage: RotatingFrame): RotatingFrame {
  const magnitude = Math.hypot(voltage.d, voltage.q);
  return magnitude <= 1 ? voltage : { d: voltage.d / magnitude, q: voltage.q / magnitude };
}

export function spaceVectorDuties(voltage: TwoPhase): ThreePhase {
  const phases = inverseClarke(voltage);
  const highest = Math.max(phases.a, phases.b, phases.c);
  const lowest = Math.min(phases.a, phases.b, phases.c);
  const common = -(highest + lowest) / 2;
  const duty = (phase: number) => clamp01((phase + common) / Math.sqrt(3) + 0.5);
  return { a: duty(phases.a), b: duty(phases.b), c: duty(phases.c) };
}

export function legVoltages(duties: ThreePhase, busVoltage: number): ThreePhase {
  const leg = (duty: number) => (duty - 0.5) * busVoltage;
  return { a: leg(duties.a), b: leg(duties.b), c: leg(duties.c) };
}
