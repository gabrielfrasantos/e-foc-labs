import * as THREE from 'three';
import type { ThreePhase } from '../sim/transforms';
import { Arrow } from './arrow';
import { buildCoils, buildFrame, buildNeedle, buildRotor, buildStatorCore, front } from './motorParts';
import { Stage } from './stage';
import { buildWheel, solid } from './wheel';

export interface PushPose {
  readonly angle: number; // rad
  readonly freeAngle: number; // rad, where the wheel would be without the push
  readonly push: number; // N·m, against positive rotation
  readonly motorTorque: number; // N·m
  readonly currents: ThreePhase; // A
}

export type PushAnchor = 'push' | 'motor';

const floor = -5.2;
const wheel = { inner: 3.7, outer: 4.5, thickness: 1 }; // cm: 160 g of steel
const wheelDepth = front + 1.4;
const knobRadius = (wheel.inner + wheel.outer) / 2;
const arrowDepth = wheelDepth + 1.5;
const longestArrow = 4.2;
const view = { fieldOfView: 20, target: new THREE.Vector3(0, -0.3, 0), from: new THREE.Vector3(-0.3, 0.2, 1), width: 14.8, height: 12.6 };

const painted = new THREE.MeshStandardMaterial({ color: '#8d949f', roughness: 0.75 });

// A wheel with a knob on its rim. One arrow is the push on the knob, the other the force of the motor there.
export class PushBench {
  private readonly stage: Stage;
  private readonly rotor = new THREE.Group();
  private readonly free: THREE.Mesh;
  private readonly gap: THREE.Mesh<THREE.CircleGeometry, THREE.Material>;
  private readonly coils = buildCoils();
  private readonly push = new Arrow(new THREE.MeshStandardMaterial({ color: '#2f9a55', roughness: 0.5 }), 0.16);
  private readonly motor = new Arrow(new THREE.MeshStandardMaterial({ color: '#d3202e', roughness: 0.5 }), 0.16);

  constructor(canvas: HTMLCanvasElement, onRender: () => void, private readonly fullTorque: number, private readonly fullCurrent: number) {
    this.stage = new Stage(canvas, view, onRender);
    Object.assign(this.stage.controls, { minAzimuthAngle: -0.9, maxAzimuthAngle: 0.9, minPolarAngle: 0.8, maxPolarAngle: 1.6 });
    const faceDepth = wheelDepth + wheel.thickness / 2;
    this.free = buildNeedle(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), wheel.outer);
    this.free.position.z = faceDepth + 0.1;
    this.gap = new THREE.Mesh(new THREE.CircleGeometry(), new THREE.MeshBasicMaterial({ color: '#ffb000', transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    this.gap.position.z = faceDepth + 0.06;
    this.rotor.add(buildRotor(wheelDepth + 1.2), ...buildWheel(wheel, wheelDepth), buildKnob(faceDepth));
    this.stage.scene.add(buildFrame('#3a414b'), buildStatorCore(), this.coils.group, this.rotor, this.free, this.gap, this.push.group, this.motor.group, ...buildStand());
  }

  show({ angle, freeAngle, push, motorTorque, currents }: PushPose): void {
    this.rotor.rotation.z = angle;
    this.free.rotation.z = freeAngle;
    this.showGap(angle, freeAngle);
    this.pointAlong(this.push, angle, -push);
    this.pointAlong(this.motor, angle, motorTorque);
    [currents.a, currents.b, currents.c].forEach((value, phase) => {
      this.coils.phases[phase]!.emissiveIntensity = 0.8 * Math.min(Math.abs(value) / this.fullCurrent, 1) ** 2;
    });
    this.stage.render();
  }

  resize(): void {
    this.stage.resize();
  }

  locate(anchor: PushAnchor): { x: number; y: number } {
    return this.stage.locate(new THREE.Vector3(anchor === 'push' ? -3.1 : 2.3, floor + 0.35, 2.6));
  }

  // From the knob along the rim, positive in the direction of rotation
  private pointAlong(arrow: Arrow, angle: number, torque: number): void {
    const knob = new THREE.Vector3(knobRadius * Math.cos(angle), knobRadius * Math.sin(angle), arrowDepth);
    const along = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0);
    arrow.point(knob, knob.clone().addScaledVector(along, (torque / this.fullTorque) * longestArrow));
  }

  private showGap(angle: number, freeAngle: number): void {
    const shift = freeAngle - angle;
    this.gap.visible = Math.abs(shift) > 0.005 && Math.abs(shift) < Math.PI;
    if (!this.gap.visible) return;
    this.gap.geometry.dispose();
    this.gap.geometry = new THREE.CircleGeometry(wheel.outer, 32, Math.min(angle, freeAngle), Math.abs(shift));
  }
}

function buildKnob(faceDepth: number): THREE.Mesh {
  const length = arrowDepth - faceDepth;
  const knob = solid(new THREE.CylinderGeometry(0.24, 0.24, length, 32), new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.6 }), knobRadius, 0, faceDepth + length / 2);
  knob.rotation.x = Math.PI / 2;
  return knob;
}

function buildStand(): THREE.Mesh[] {
  return [
    solid(new THREE.BoxGeometry(3.6, -2.85 - floor, 2.4), painted, 0, (floor - 2.85) / 2, -0.4),
    solid(new THREE.BoxGeometry(12, 0.4, 9), painted, 0, floor - 0.2, 1),
  ];
}
