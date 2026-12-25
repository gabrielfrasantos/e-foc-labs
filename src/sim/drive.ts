import type { SpeedLaw } from './controllers';
import { CurrentController, SpeedController, speedGains } from './controllers';
import { legVoltages, spaceVectorDuties } from './modulation';
import type { MotorParameters } from './motor';
import { Plant } from './plant';
import type { ThreePhase } from './transforms';
import { clarke, inversePark, park } from './transforms';

export const controlFrequency = 20_000; // Hz
export const ticksPerMillisecond = controlFrequency / 1000;
const controlPeriod = 1 / controlFrequency;
const outerPeriod = 0.001; // s
const delayPeriods = 0.5; // the voltage is centred half a period after the angle was read

export interface DriveSetup {
  readonly motor: MotorParameters;
  readonly speedBandwidth: number; // rad/s
  readonly currentBandwidth: number; // rad/s
  readonly integral: boolean;
  readonly speedLaw?: SpeedLaw; // replaces e-foc's speed controller
}

// The 20 kHz current loop inside the 1 kHz speed loop, in the order e-foc runs them.
export class Drive {
  readonly plant: Plant;
  speedReference = 0; // rad/s
  currentReference = 0; // A, q axis
  directCurrentReference = 0; // A

  private readonly currentLoop: CurrentController;
  private readonly speedLoop: SpeedLaw;
  private duties: ThreePhase = { a: 0.5, b: 0.5, c: 0.5 };
  private ticks = 0;
  private measuredSpeed = 0;
  private windowAngle: number | undefined;

  constructor(private readonly setup: DriveSetup) {
    const { motor } = setup;
    this.plant = new Plant(motor);
    this.currentLoop = new CurrentController(motor, setup.currentBandwidth, controlPeriod);
    this.speedLoop = setup.speedLaw ?? new SpeedController(speedGains(motor, setup.speedBandwidth, setup.integral), motor.maxCurrent, outerPeriod);
  }

  get currentQ(): number {
    return park(clarke(this.plant.currents), this.plant.electricalAngle).q;
  }

  tick(): void {
    this.plant.step(legVoltages(this.duties, this.setup.motor.supplyVoltage), controlPeriod);
    this.runCurrentLoop();
    this.ticks += 1;
    if (this.ticks % ticksPerMillisecond === 0) this.runSpeedLoop();
  }

  private runCurrentLoop(): void {
    const angle = this.plant.electricalAngle;
    const measured = park(clarke(this.plant.currents), angle);
    const voltage = this.currentLoop.compute({ d: this.directCurrentReference, q: this.currentReference }, measured);
    const advance = this.measuredSpeed * this.setup.motor.polePairs * delayPeriods * controlPeriod;
    this.duties = spaceVectorDuties(inversePark(voltage, angle + advance));
  }

  private runSpeedLoop(): void {
    const angle = this.plant.angle;
    this.measuredSpeed = this.windowAngle === undefined ? 0 : (angle - this.windowAngle) / outerPeriod;
    this.windowAngle = angle;
    this.currentReference = this.speedLoop.compute(this.speedReference, this.measuredSpeed);
  }
}
