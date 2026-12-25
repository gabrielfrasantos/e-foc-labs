import * as THREE from 'three';
import type { ThreePhase } from '../sim/transforms';
import { buildClamp } from './clamp';
import { GlassTube } from './glassTube';
import { buildCoils, buildFrame, buildNeedle, buildRotor, buildStatorCore, front } from './motorParts';
import { Stage } from './stage';

export interface StepPose {
  readonly angle: number; // rad, mechanical
  readonly currents: ThreePhase; // A
  readonly volts: readonly [resistance: number, inductance: number, rotor: number];
}

const floor = -4.4;
const motorX = -2.6;
const tubeX = 3.4;
const view = { fieldOfView: 20, target: new THREE.Vector3(0.6, -0.1, 0), from: new THREE.Vector3(0.42, 0.3, 1), width: 13.2, height: 10.6 };

export class StepBench {
  private readonly stage: Stage;
  private readonly rotor = new THREE.Group();
  private readonly coils = buildCoils();
  private readonly clamp = buildClamp(front + 1.9, floor);
  private readonly tube = new GlassTube(tubeX, ['#d07f1e', '#1d9a72', '#2f7fd6']);

  constructor(canvas: HTMLCanvasElement, onRender: () => void, private readonly fullCurrent: number) {
    this.stage = new Stage(canvas, view, onRender);
    Object.assign(this.stage.controls, { minAzimuthAngle: -0.9, maxAzimuthAngle: 1, minPolarAngle: 0.8, maxPolarAngle: 1.6 });
    const needle = buildNeedle(new THREE.MeshStandardMaterial({ color: '#ff9d00', roughness: 0.5 }), 2.62);
    needle.position.z = front + 0.62;
    this.rotor.add(buildRotor(front + 2.6), needle);
    const motor = new THREE.Group();
    motor.add(buildFrame(), buildStatorCore(), this.coils.group, this.rotor, this.clamp);
    motor.position.x = motorX;
    this.stage.scene.add(motor, this.tube.group, ...buildTable());
  }

  setClamped(clamped: boolean): void {
    this.clamp.visible = clamped;
    this.stage.render();
  }

  show({ angle, currents, volts }: StepPose): void {
    this.rotor.rotation.z = angle;
    [currents.a, currents.b, currents.c].forEach((current, phase) => {
      this.coils.phases[phase]!.emissiveIntensity = 0.8 * Math.min(Math.abs(current) / this.fullCurrent, 1) ** 2;
    });
    this.tube.fill(volts);
    this.stage.render();
  }

  resize(): void {
    this.stage.resize();
  }

  // Beside one part of the voltage: 0 resistance, 1 inductance, 2 rotor
  locate(part: string): { x: number; y: number } {
    return this.stage.locate(this.tube.middle(Number(part)));
  }
}

function buildTable(): THREE.Mesh[] {
  const painted = new THREE.MeshStandardMaterial({ color: '#8d949f', roughness: 0.75 });
  const table = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.4, 7), painted);
  table.position.set(0.5, floor - 0.2, 0.6);
  const block = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.6, 2.6), painted);
  block.position.set(motorX, floor + 0.78, -0.4);
  for (const mesh of [table, block]) mesh.receiveShadow = mesh.castShadow = true;
  return [table, block];
}
