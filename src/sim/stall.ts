import { CurrentController } from './controllers';
import { controlFrequency } from './drive';
import { legVoltages, spaceVectorDuties } from './modulation';
import type { MotorParameters } from './motor';
import { torqueConstant } from './motor';
import { Plant } from './plant';
import type { ThreePhase } from './transforms';
import { clarke, inversePark, park } from './transforms';

export interface StallSetup {
  readonly motor: MotorParameters;
  readonly assumed: MotorParameters; // the motor the controller was told about
  readonly angleError: number; // rad, electrical, how far the controller's angle is ahead of the rotor
  readonly sensorGain: number; // 1.2 reads 20 % high
}

export interface StallSample {
  readonly timeMs: number;
  readonly currents: ThreePhase; // A
  readonly seenCurrent: number; // A, iq as the controller calculates it
  readonly trueCurrent: number; // A, iq in the rotor's own frame
  readonly seenTorque: number; // N·m, from the seen current and the assumed motor
  readonly trueTorque: number; // N·m, on the shaft
}

const dt = 1 / controlFrequency;
const currentBandwidth = 2000; // rad/s
const ticksPerSample = 10;
export const samplePeriodMs = 1000 * dt * ticksPerSample;

const scaled = ({ a, b, c }: ThreePhase, gain: number): ThreePhase => ({ a: gain * a, b: gain * b, c: gain * c });

// Ramps the torque-making current up while a lever holds the rotor. The first sample is at time 0.
export function recordStall(setup: StallSetup, request: number, rampMs: number, durationMs: number): StallSample[] {
  const plant = new Plant(setup.motor);
  const controller = new CurrentController(setup.assumed, currentBandwidth, dt);
  const seen = () => park(clarke(scaled(plant.currents, setup.sensorGain)), setup.angleError);
  const capture = (timeMs: number): StallSample => ({
    timeMs,
    currents: plant.currents,
    seenCurrent: seen().q,
    trueCurrent: park(clarke(plant.currents), 0).q,
    seenTorque: torqueConstant(setup.assumed) * seen().q,
    trueTorque: plant.motorTorque,
  });

  const samples = [capture(0)];
  for (let tick = 1; tick <= Math.round(durationMs / (1000 * dt)); tick += 1) {
    const reference = request * Math.min((tick * 1000 * dt) / rampMs, 1);
    const command = controller.compute({ d: 0, q: reference }, seen());
    plant.step(legVoltages(spaceVectorDuties(inversePark(command, setup.angleError)), setup.motor.supplyVoltage), dt);
    plant.speed = plant.angle = 0;
    if (tick % ticksPerSample === 0) samples.push(capture(tick * 1000 * dt));
  }
  return samples;
}
