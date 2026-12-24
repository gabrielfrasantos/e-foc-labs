import type { MotorParameters } from './motor';
import { torqueConstant } from './motor';
import type { ThreePhase } from './transforms';
import { clarke, inverseClarke, inversePark, park } from './transforms';

// One averaged step per PWM period, as in e-foc's plant: it cannot show switching ripple.
export class Plant {
  currents: ThreePhase = { a: 0, b: 0, c: 0 };
  angle = 0; // mechanical, not wrapped
  speed = 0; // mechanical, rad/s
  loadTorque = 0; // N·m, positive opposes positive rotation
  motorTorque = 0; // N·m

  constructor(private readonly motor: MotorParameters) {}

  get electricalAngle(): number {
    return this.angle * this.motor.polePairs;
  }

  step(voltages: ThreePhase, dt: number): void {
    const currentQ = this.stepWindings(voltages, dt);
    this.motorTorque = torqueConstant(this.motor) * currentQ;
    this.stepRotor(dt);
  }

  // Returns iq at the start of the step, the value that makes the torque of the step
  private stepWindings(voltages: ThreePhase, dt: number): number {
    const { resistance, inductance, fluxLinkage, polePairs } = this.motor;
    const omega = this.speed * polePairs;
    const v = park(clarke(voltages), this.electricalAngle + (omega * dt) / 2);
    const i = park(clarke(this.currents), this.electricalAngle);

    const d = i.d + ((v.d - resistance * i.d + omega * inductance * i.q) / inductance) * dt;
    const q = i.q + ((v.q - resistance * i.q - omega * (inductance * i.d + fluxLinkage)) / inductance) * dt;

    this.currents = inverseClarke(inversePark({ d, q }, this.electricalAngle + omega * dt));
    return i.q;
  }

  private stepRotor(dt: number): void {
    const friction = this.motor.viscousFriction * this.speed;
    this.speed += ((this.motorTorque - friction - this.loadTorque) / this.motor.inertia) * dt;
    this.angle += this.speed * dt;
  }
}
