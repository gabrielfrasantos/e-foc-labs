import type { MotorParameters } from '../sim/motor';
import { torqueConstant } from '../sim/motor';

const fullTurn = 2 * Math.PI;

// turns/s, what a long move reaches: the position error counts for half a turn at most
export const topSpeed = (gain: number) => gain / 2;

// turns/s², with all the current the drive may use
export const strongestBraking = (motor: MotorParameters) => (motor.maxCurrent * torqueConstant(motor)) / motor.inertia / fullTurn;

// turns that the motor needs to stop
export const brakingDistance = (motor: MotorParameters, speed: number) => speed ** 2 / (2 * strongestBraking(motor));

// The controller starts to brake half a turn before the target. Above this gain that is too late.
export const highestSafeGain = (motor: MotorParameters) => 2 * Math.sqrt(strongestBraking(motor));
