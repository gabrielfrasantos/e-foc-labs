import type { MotorParameters } from '../sim/motor';
import { torqueConstant } from '../sim/motor';

// Hz, for a small swing with a constant field current and no friction
export const swingFrequency = (motor: MotorParameters, current: number) =>
  Math.sqrt((motor.polePairs * torqueConstant(motor) * current) / motor.inertia) / (2 * Math.PI);

// N·m·s/rad, the drag of a winding that a voltage source short-circuits for the back-EMF
export const windingBrake = (motor: MotorParameters) =>
  (torqueConstant(motor) * motor.polePairs * motor.fluxLinkage) / motor.resistance;

// 1 is the least damping that does not overshoot
export const dampingWithVoltage = (motor: MotorParameters, current: number) =>
  (windingBrake(motor) + motor.viscousFriction) / (2 * Math.sqrt(motor.polePairs * torqueConstant(motor) * current * motor.inertia));

// rad, mechanical: the nearest of the rest positions, one per pole pair
export const restPosition = (motor: MotorParameters, startAngle: number) => {
  const spacing = (2 * Math.PI) / motor.polePairs;
  return Math.round(startAngle / spacing) * spacing;
};
