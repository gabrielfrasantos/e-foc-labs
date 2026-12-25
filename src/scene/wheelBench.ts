import * as THREE from 'three';
import type { ThreePhase } from '../sim/transforms';
import { bottom, buildLevelRing, GlassTube, radius } from './glassTube';
import { buildCoils, buildFrame, buildNeedle, buildRotor, buildStatorCore, front } from './motorParts';
import { Stage } from './stage';
import { buildWheel, solid } from './wheel';

export interface WheelPose {
  readonly angle: number; // rad
  readonly requestedAngle: number; // rad, where the wheel would be at the requested speed
  readonly held: boolean;
  readonly asked: number; // A
  readonly current: number; // A
  readonly currents: ThreePhase; // A
}

export type WheelAnchor = 'wheel' | 'limit' | 'asked';

const floor = bottom - 0.3;
const motorX = -2.3;
const tubeX = 4;
const wheel = { inner: 2.3, outer: 2.9, thickness: 0.9 }; // cm: 69 g of steel
const wheelDepth = front + 1.4;
const releasedGap = 0.6;
const unitsPerAmpere = 0.45;
const view = { fieldOfView: 20, target: new THREE.Vector3(-0.2, -0.7, 0), from: new THREE.Vector3(-0.32, 0.24, 1), width: 14.6, height: 11 };

const painted = new THREE.MeshStandardMaterial({ color: '#8d949f', roughness: 0.75 });

// A brake holds the wheel of a motor and lets go. The tube shows the current that the speed controller asks for.
export class WheelBench {
  private readonly stage: Stage;
  private readonly rotor = new THREE.Group();
  private readonly requested: THREE.Mesh;
  private readonly brake = buildBrake();
  private readonly coils = buildCoils();
  private readonly tube = new GlassTube(tubeX, ['#d3202e', '#f0a83c']);
  private level = 0;

  constructor(canvas: HTMLCanvasElement, onRender: () => void, private readonly limit: number) {
    this.stage = new Stage(canvas, view, onRender);
    Object.assign(this.stage.controls, { minAzimuthAngle: -0.9, maxAzimuthAngle: 0.9, minPolarAngle: 0.8, maxPolarAngle: 1.6 });
    this.requested = buildNeedle(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 3.3);
    this.requested.position.z = wheelDepth + wheel.thickness / 2 + 0.1;
    this.rotor.add(buildRotor(wheelDepth + 1), ...buildWheel(wheel, wheelDepth));
    const motor = new THREE.Group();
    motor.position.x = motorX;
    motor.add(buildFrame('#3a414b'), buildStatorCore(), this.coils.group, this.rotor, this.requested, this.brake, buildBlock());
    this.tube.group.add(buildLevelRing(limit * unitsPerAmpere));
    this.stage.scene.add(motor, this.tube.group, buildTable());
  }

  show({ angle, requestedAngle, held, asked, current, currents }: WheelPose): void {
    this.rotor.rotation.z = angle;
    this.requested.rotation.z = requestedAngle;
    this.brake.position.x = held ? 0 : -releasedGap;
    const delivered = Math.max(current, 0);
    this.level = Math.max(asked, delivered) * unitsPerAmpere;
    this.tube.fill([delivered * unitsPerAmpere, Math.max(asked - delivered, 0) * unitsPerAmpere]);
    [currents.a, currents.b, currents.c].forEach((value, phase) => {
      this.coils.phases[phase]!.emissiveIntensity = 0.8 * Math.min(Math.abs(value) / this.limit, 1) ** 2;
    });
    this.stage.render();
  }

  resize(): void {
    this.stage.resize();
  }

  locate(anchor: WheelAnchor): { x: number; y: number } {
    const points: Record<WheelAnchor, THREE.Vector3> = {
      wheel: new THREE.Vector3(motorX, -wheel.outer - 0.6, wheelDepth + 0.5),
      limit: new THREE.Vector3(tubeX - radius - 0.35, bottom + this.limit * unitsPerAmpere, 0.4),
      asked: new THREE.Vector3(tubeX, Math.max(bottom + this.level + 0.45, bottom + this.limit * unitsPerAmpere + 0.7), radius),
    };
    return this.stage.locate(points[anchor]);
  }
}

function buildBrake(): THREE.Group {
  const brake = new THREE.Group();
  const x = -wheel.outer - 0.3;
  const pad = new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.8 });
  brake.add(
    solid(new THREE.BoxGeometry(0.5, 1.5, 0.9), pad, x, 0, wheelDepth),
    solid(new THREE.BoxGeometry(0.4, 0.7 - floor, 0.6), painted, x - 0.42, (0.7 + floor) / 2, wheelDepth),
  );
  return brake;
}

function buildBlock(): THREE.Mesh {
  return solid(new THREE.BoxGeometry(4.4, -2.85 - floor, 2.6), painted, 0, (floor - 2.85) / 2, -0.4);
}

function buildTable(): THREE.Mesh {
  return solid(new THREE.BoxGeometry(13.4, 0.4, 8), painted, -0.5, floor - 0.2, 1);
}
