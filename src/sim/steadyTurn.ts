import { Drive, controlFrequency } from './drive';
import type { MotorParameters } from './motor';
import { torqueConstant } from './motor';
import type { ThreePhase } from './transforms';

export interface TurnSample {
  readonly angle: number; // rad, mechanical, 0 to one turn
  readonly currents: ThreePhase; // A
}

const settleSeconds = 0.6;
const fullTurn = 2 * Math.PI;

// Holds a speed against the load that needs `current` on the q axis, then records one mechanical turn.
export function recordTurn(motor: MotorParameters, speed: number, current: number): TurnSample[] {
  const drive = new Drive({ motor, speedBandwidth: 100, currentBandwidth: 2000, integral: true });
  drive.speedReference = speed;
  drive.plant.loadTorque = torqueConstant(motor) * current - motor.viscousFriction * speed;
  for (let tick = 0; tick < settleSeconds * controlFrequency; tick += 1) drive.tick();

  const start = Math.ceil(drive.plant.angle / fullTurn) * fullTurn;
  while (drive.plant.angle < start) drive.tick();
  const samples: TurnSample[] = [];
  while (drive.plant.angle <= start + fullTurn) {
    samples.push({ angle: drive.plant.angle - start, currents: drive.plant.currents });
    drive.tick();
  }
  return samples;
}
