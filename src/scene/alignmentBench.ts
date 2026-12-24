import * as THREE from 'three';
import type { ThreePhase } from '../sim/transforms';
import { buildCoils, buildFrame, buildNeedle, buildRotor, buildStatorCore, front } from './motorParts';
import { PullTrack } from './pullTrack';
import { Stage } from './stage';

export interface AlignmentPose {
  readonly angle: number; // rad, mechanical
  readonly currents: ThreePhase; // A
}

const view = { fieldOfView: 20, target: new THREE.Vector3(0, 0.1, 0), from: new THREE.Vector3(0.35, 0.95, 1), width: 13.2, height: 10.6 };
const tagRadius = 5.75;

// The motor lies on its back, so that the track around it can use up and down for energy.
export class AlignmentBench {
  private readonly stage: Stage;
  private readonly bench = new THREE.Group();
  private readonly rotor = new THREE.Group();
  private readonly coils = buildCoils();
  private readonly track = new PullTrack();
  private current = 1;

  constructor(canvas: HTMLCanvasElement, onRender: () => void) {
    this.stage = new Stage(canvas, view, onRender);
    Object.assign(this.stage.controls, { minPolarAngle: 0.1, maxPolarAngle: 1.35 });
    const needle = buildNeedle(new THREE.MeshStandardMaterial({ color: '#ff9d00', roughness: 0.5 }), 4.05);
    needle.position.z = front + 0.62;
    this.rotor.add(buildRotor(front + 1.1), needle);
    this.bench.add(buildFrame('#59626e'), buildStatorCore(), this.coils.group, this.rotor, this.track.group);
    this.bench.rotation.x = -Math.PI / 2;
    this.bench.updateMatrixWorld(true);
    this.stage.scene.add(this.bench);
  }

  setPull(current: number, polePairs: number): void {
    this.current = current;
    this.track.setPull(current, polePairs);
  }

  show({ angle, currents }: AlignmentPose): void {
    this.rotor.rotation.z = angle;
    this.track.showBall(angle);
    [currents.a, currents.b, currents.c].forEach((current, phase) => {
      this.coils.phases[phase]!.emissiveIntensity = 0.8 * Math.min(Math.abs(current) / this.current, 1) ** 2;
    });
    this.stage.render();
  }

  resize(): void {
    this.stage.resize();
  }

  // A point outside the track, level with it, at a rotor angle in degrees
  locate(degrees: string): { x: number; y: number } {
    return this.stage.locate(this.bench.localToWorld(this.track.at((Number(degrees) * Math.PI) / 180, tagRadius)));
  }
}
