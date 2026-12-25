import { CurrentController } from './controllers';
import { controlFrequency } from './drive';
import { legVoltages, spaceVectorDuties } from './modulation';
import type { MotorParameters } from './motor';
import { Plant } from './plant';
import { clarke, inversePark, park } from './transforms';

export interface LoopSetup {
  readonly motor: MotorParameters;
  readonly assumed: MotorParameters; // the motor the controller was designed for
  readonly bandwidth: number; // rad/s
  readonly delayPeriods: number; // whole periods between the measurement and the start of its voltage
}

export interface LoopSample {
  readonly current: number; // A, at the start of the period
  readonly asked: number; // V, computed from this current
  readonly applied: number; // V, held during this period
}

export const period = 1 / controlFrequency; // s
const still = 0; // the current points along the magnet, so the rotor makes no torque and does not turn

// The current loop on the d axis. Each voltage waits before the inverter applies it, then is held for one period.
export class DelayedLoop {
  private readonly plant: Plant;
  private readonly controller: CurrentController;
  private readonly waiting: number[];
  private readonly fullVoltage: number; // V, for 1 per unit

  constructor(private readonly setup: LoopSetup) {
    this.plant = new Plant(setup.motor);
    this.controller = new CurrentController(setup.assumed, setup.bandwidth, period);
    this.waiting = Array<number>(setup.delayPeriods).fill(0);
    this.fullVoltage = setup.motor.supplyVoltage / Math.sqrt(3);
  }

  step(reference: number): LoopSample {
    const measured = park(clarke(this.plant.currents), still);
    const { d: asked } = this.controller.compute({ d: reference, q: 0 }, measured);
    this.waiting.push(asked);
    const applied = this.waiting.shift()!;
    const duties = spaceVectorDuties(inversePark({ d: applied, q: 0 }, still));
    this.plant.step(legVoltages(duties, this.setup.motor.supplyVoltage), period);
    return { current: measured.d, asked: asked * this.fullVoltage, applied: applied * this.fullVoltage };
  }
}
