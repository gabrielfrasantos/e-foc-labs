import { CurrentController } from './controllers';
import { controlFrequency } from './drive';
import { legVoltages, spaceVectorDuties } from './modulation';
import type { MotorParameters } from './motor';
import { Plant } from './plant';
import type { ThreePhase } from './transforms';
import { clarke, inversePark, park } from './transforms';

export type StepAxis = 'd' | 'q';

export interface CurrentStepSetup {
  readonly motor: MotorParameters;
  readonly assumed: MotorParameters; // the motor the controller was designed for
  readonly bandwidth: number; // rad/s
  readonly axis: StepAxis;
  readonly current: number; // A
  readonly clamped: boolean;
}

export interface StepSample {
  readonly timeMs: number;
  readonly current: number; // A, on the axis of the step
  readonly speed: number; // rad/s, mechanical
  readonly angle: number; // rad, mechanical
  readonly currents: ThreePhase; // A
}

const dt = 1 / controlFrequency;
export const tickMs = 1000 * dt;

// Asks the current loop for a step at time 0. One sample per control period, 0 included.
export function recordStep(setup: CurrentStepSetup, durationMs: number): StepSample[] {
  const { motor, axis, clamped } = setup;
  const plant = new Plant(motor);
  const controller = new CurrentController(setup.assumed, setup.bandwidth, dt);
  const reference = { d: 0, q: 0, [axis]: setup.current };
  const capture = (tick: number): StepSample => {
    const { currents, speed, angle, electricalAngle } = plant;
    return { timeMs: tick * tickMs, current: park(clarke(currents), electricalAngle)[axis], speed, angle, currents };
  };

  const samples = [capture(0)];
  for (let tick = 1; tick <= Math.round(durationMs / tickMs); tick += 1) {
    const command = controller.compute(reference, park(clarke(plant.currents), plant.electricalAngle));
    const middle = plant.electricalAngle + (plant.speed * motor.polePairs * dt) / 2;
    plant.step(legVoltages(spaceVectorDuties(inversePark(command, middle)), motor.supplyVoltage), dt);
    if (clamped) plant.speed = plant.angle = 0;
    samples.push(capture(tick));
  }
  return samples;
}
