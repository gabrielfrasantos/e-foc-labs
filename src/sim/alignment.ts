import { CurrentController } from './controllers';
import { controlFrequency, ticksPerMillisecond } from './drive';
import { legVoltages, spaceVectorDuties } from './modulation';
import type { MotorParameters } from './motor';
import { Plant } from './plant';
import type { ThreePhase } from './transforms';
import { clarke, inverseClarke, inversePark, park } from './transforms';

export type Hold = 'voltage' | 'current';

export interface AlignmentSetup {
  readonly motor: MotorParameters;
  readonly hold: Hold;
  readonly current: number; // A, the current of the field once it is steady
  readonly startAngle: number; // rad, mechanical
}

export interface AlignmentSample {
  readonly timeMs: number;
  readonly angle: number; // rad, mechanical
  readonly currents: ThreePhase; // A
}

const dt = 1 / controlFrequency;
const currentBandwidth = 2000; // rad/s
export const staticFriction = 1e-4; // N·m, holds the rotor until the field first moves it

// A rotor that the stator pulls to a fixed electrical angle, with nothing controlling its position.
export class HeldRotor {
  private readonly plant: Plant;
  private readonly controller: CurrentController;
  private released = false;
  private timeMs = 0;

  constructor(private readonly setup: AlignmentSetup) {
    this.plant = new Plant(setup.motor);
    this.plant.angle = setup.startAngle;
    this.controller = new CurrentController(setup.motor, currentBandwidth, dt);
  }

  // One sample per millisecond, the state at the start included
  pull(fieldAngle: number, durationMs: number): AlignmentSample[] {
    const samples = [this.capture()];
    for (let ms = 1; ms <= durationMs; ms += 1) {
      for (let tick = 0; tick < ticksPerMillisecond; tick += 1) this.step(fieldAngle);
      this.timeMs += 1;
      samples.push(this.capture());
    }
    return samples;
  }

  private step(fieldAngle: number): void {
    const { angle } = this.plant;
    this.plant.step(this.voltages(fieldAngle), dt);
    if (!this.released && Math.abs(this.plant.motorTorque) < staticFriction) {
      this.plant.angle = angle;
      this.plant.speed = 0;
    } else this.released = true;
  }

  private voltages(fieldAngle: number): ThreePhase {
    const { motor, hold, current } = this.setup;
    if (hold === 'voltage') return inverseClarke(inversePark({ d: current * motor.resistance, q: 0 }, fieldAngle));
    const measured = park(clarke(this.plant.currents), fieldAngle);
    const command = this.controller.compute({ d: current, q: 0 }, measured);
    return legVoltages(spaceVectorDuties(inversePark(command, fieldAngle)), motor.supplyVoltage);
  }

  private capture(): AlignmentSample {
    return { timeMs: this.timeMs, angle: this.plant.angle, currents: this.plant.currents };
  }
}
