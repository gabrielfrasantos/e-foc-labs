import type { MotorParameters } from './motor';
import type { ThreePhase } from './transforms';

export type Wiring = 'pair' | 'joined'; // wire a against b, or against b and c together

export interface WindingSample {
  readonly timeMs: number;
  readonly currents: ThreePhase; // A, positive from the terminal to the star point
  readonly charges: ThreePhase; // C, what has passed each winding
  readonly between: number; // V, wire a against wire b
  readonly single: number; // V, winding a alone, from the star point
}

const none: ThreePhase = { a: 0, b: 0, c: 0 };
const substeps = 50;

const eachPhase = (read: (phase: keyof ThreePhase) => number): ThreePhase => ({ a: read('a'), b: read('b'), c: read('c') });

// A supply on a motor with a held shaft. The star point settles where the currents of the connected windings add up to zero.
export function recordSupplyStep(motor: MotorParameters, wiring: Wiring, volts: number, durationMs: number, samples: number): WindingSample[] {
  const connected = wiring === 'pair' ? 2 : 3;
  const star = volts / connected;
  const across: ThreePhase = { a: volts - star, b: -star, c: wiring === 'pair' ? 0 : -star };
  const dt = durationMs / 1000 / samples / substeps;
  let [currents, charges] = [none, none];
  const record: WindingSample[] = [{ timeMs: 0, currents, charges, between: volts, single: across.a }];
  for (let i = 1; i <= samples; i += 1) {
    for (let step = 0; step < substeps; step += 1) {
      const [before, passed] = [currents, charges];
      charges = eachPhase((phase) => passed[phase] + before[phase] * dt);
      currents = eachPhase((phase) => before[phase] + ((across[phase] - motor.resistance * before[phase]) / motor.inductance) * dt);
    }
    record.push({ timeMs: (i * durationMs) / samples, currents, charges, between: volts, single: across.a });
  }
  return record;
}

// Open wires on a shaft that another machine turns: only the magnets make a voltage.
export function recordTurnedShaft(motor: MotorParameters, speed: number, durationMs: number, samples: number): WindingSample[] {
  const omega = motor.polePairs * speed;
  const voltage = (angle: number) => -omega * motor.fluxLinkage * Math.sin(angle);
  return Array.from({ length: samples + 1 }, (_, i) => {
    const timeMs = (i * durationMs) / samples;
    const angle = (omega * timeMs) / 1000;
    const single = voltage(angle);
    return { timeMs, currents: none, charges: none, between: single - voltage(angle - (2 * Math.PI) / 3), single };
  });
}
