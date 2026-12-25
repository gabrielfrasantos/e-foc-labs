import { CurrentController } from './controllers';
import { controlFrequency } from './drive';
import { legVoltages, spaceVectorDuties } from './modulation';
import type { MotorParameters } from './motor';
import { Plant } from './plant';
import type { ThreePhase } from './transforms';
import { clarke, inversePark, park } from './transforms';

export interface Faults {
  readonly offset: number; // A, added to the sensor of phase a
  readonly gainError: number; // share, the sensor of phase a reads this much too high
  readonly deadTime: number; // s
}

export interface TurningSetup {
  readonly motor: MotorParameters;
  readonly speed: number; // rad/s, mechanical, held by another machine
  readonly current: number; // A, requested on the q axis
  readonly bandwidth: number; // rad/s
  readonly faults: Faults;
}

export interface TurningSample {
  readonly angle: number; // rad, mechanical, 0 to one turn
  readonly currents: ThreePhase; // A
  readonly seenCurrent: number; // A, iq in the controller's log
  readonly trueCurrent: number; // A, iq that makes the torque
}

const dt = 1 / controlFrequency;
const settleSeconds = 0.15;
const fullTurn = 2 * Math.PI;

// In the dead time both switches of a leg are off, and the direction of the current sets the voltage.
function loseDeadTime(volts: ThreePhase, currents: ThreePhase, loss: number): ThreePhase {
  const leg = (volt: number, current: number) => volt - loss * Math.sign(current);
  return { a: leg(volts.a, currents.a), b: leg(volts.b, currents.b), c: leg(volts.c, currents.c) };
}

// Holds the speed and the requested current, then records one turn of the rotor
export function recordRipple({ motor, speed, current, bandwidth, faults }: TurningSetup): TurningSample[] {
  const plant = new Plant(motor);
  const controller = new CurrentController(motor, bandwidth, dt);
  const loss = motor.supplyVoltage * faults.deadTime * controlFrequency;
  const seen = () => {
    const { a, b, c } = plant.currents;
    return park(clarke({ a: (1 + faults.gainError) * a + faults.offset, b, c }), plant.electricalAngle);
  };
  const tick = () => {
    const command = controller.compute({ d: 0, q: current }, seen());
    const middle = plant.electricalAngle + (speed * motor.polePairs * dt) / 2;
    const volts = legVoltages(spaceVectorDuties(inversePark(command, middle)), motor.supplyVoltage);
    const next = plant.angle + speed * dt;
    plant.step(loseDeadTime(volts, plant.currents, loss), dt);
    plant.speed = speed;
    plant.angle = next;
  };

  plant.speed = speed;
  while (plant.angle < speed * settleSeconds) tick();
  const start = Math.ceil(plant.angle / fullTurn) * fullTurn;
  while (plant.angle < start) tick();
  return Array.from({ length: Math.round(fullTurn / (speed * dt)) }, () => {
    const trueCurrent = park(clarke(plant.currents), plant.electricalAngle).q;
    const sample = { angle: plant.angle - start, currents: plant.currents, seenCurrent: seen().q, trueCurrent };
    tick();
    return sample;
  });
}
