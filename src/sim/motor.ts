export interface MotorParameters {
  readonly name: string;
  readonly resistance: number; // Ω per phase
  readonly inductance: number; // H per phase
  readonly fluxLinkage: number; // Wb
  readonly polePairs: number;
  readonly inertia: number; // kg·m²
  readonly viscousFriction: number; // N·m·s/rad
  readonly maxCurrent: number; // A
  readonly supplyVoltage: number; // V
}

// e-foc's nominal plant. The sources of each value are in e-foc's documentation/theory/foc-plant-models.md.
export const teknicM2310: MotorParameters = {
  name: 'Teknic M-2310P-LN-04K',
  resistance: 0.36,
  inductance: 0.0002,
  fluxLinkage: 0.0064,
  polePairs: 4,
  inertia: 7.06e-6,
  viscousFriction: 1.5e-5,
  maxCurrent: 20,
  supplyVoltage: 40,
};

// N·m per ampere of iq
export const torqueConstant = (motor: MotorParameters) => 1.5 * motor.polePairs * motor.fluxLinkage;
