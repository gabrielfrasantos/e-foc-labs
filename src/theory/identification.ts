import type { MotorParameters } from '../sim/motor';
import type { Wiring } from '../sim/winding';

// How many windings in series have the same resistance and inductance as the motor between the clips
export const seriesWindings: Readonly<Record<Wiring, number>> = { pair: 2, joined: 1.5 };

export const timeConstantMs = ({ inductance, resistance }: Pick<MotorParameters, 'inductance' | 'resistance'>) => (1000 * inductance) / resistance;

// V, the highest voltage between two open wires
export const voltageBetweenWires = ({ polePairs, fluxLinkage }: Pick<MotorParameters, 'polePairs' | 'fluxLinkage'>, speed: number) =>
  Math.sqrt(3) * polePairs * speed * fluxLinkage;
