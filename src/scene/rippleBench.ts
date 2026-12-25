import * as THREE from 'three';
import type { ThreePhase } from '../sim/transforms';
import { buildCoils, buildFrame, buildNeedle, buildRotor, buildStatorCore, front } from './motorParts';
import { buildRing } from './ring';
import { Stage } from './stage';

export type TrackName = 'log' | 'torque';

export interface RipplePose {
  readonly angle: number; // rad, mechanical
  readonly currents: ThreePhase; // A
}

const mean = 1.45;
const heightPerShare = 11; // a ripple of 5 % is about half a unit high
const base = -1.2;
const ballRadius = 0.3;
const tracks = {
  log: { inner: 4.05, outer: 4.75, low: '#2f6fb3', high: '#cfe0f2' },
  torque: { inner: 5, outer: 5.8, low: '#a51522', high: '#f6d3d3' },
} as const;
const view = { fieldOfView: 20, target: new THREE.Vector3(0, 0, 0), from: new THREE.Vector3(0.35, 0.95, 1), width: 14.4, height: 11.6 };

// The motor lies on its back. Each track draws one quantity over a turn of the rotor, with a ball at the rotor.
export class RippleBench {
  private readonly stage: Stage;
  private readonly bench = new THREE.Group();
  private readonly rotor = new THREE.Group();
  private readonly coils = buildCoils();
  private readonly rings: Record<TrackName, THREE.Mesh>;
  private readonly balls: Record<TrackName, THREE.Mesh>;
  private shares: Record<TrackName, readonly number[]> = { log: [0], torque: [0] };

  constructor(canvas: HTMLCanvasElement, onRender: () => void, private readonly fullCurrent: number) {
    this.stage = new Stage(canvas, view, onRender);
    Object.assign(this.stage.controls, { minPolarAngle: 0.1, maxPolarAngle: 1.35 });
    this.rings = { log: createRing(), torque: createRing() };
    this.balls = { log: createBall(), torque: createBall() };
    const needle = buildNeedle(new THREE.MeshStandardMaterial({ color: '#ff9d00', roughness: 0.5 }), 3.9);
    needle.position.z = front + 0.62;
    this.rotor.add(buildRotor(front + 1.1), needle);
    this.bench.add(buildFrame('#59626e'), buildStatorCore(), this.coils.group, this.rotor, ...Object.values(this.rings), ...Object.values(this.balls));
    this.bench.rotation.x = -Math.PI / 2;
    this.bench.updateMatrixWorld(true);
    this.stage.scene.add(this.bench);
  }

  // Each quantity as a share above or below its mean, evenly spaced over one turn
  setRipple(shares: Record<TrackName, readonly number[]>): void {
    this.shares = shares;
    for (const name of ['log', 'torque'] as const) {
      const { inner, outer, low, high } = tracks[name];
      const [dark, light] = [new THREE.Color(low), new THREE.Color(high)];
      const colour = (angle: number) => dark.clone().lerp(light, Math.min(Math.max(0.5 + 9 * this.shareAt(name, angle), 0), 1));
      this.rings[name].geometry.dispose();
      this.rings[name].geometry = buildRing({ inner, outer, base, height: (angle) => this.height(name, angle), colour });
    }
  }

  show({ angle, currents }: RipplePose): void {
    this.rotor.rotation.z = angle;
    for (const name of ['log', 'torque'] as const) {
      const { inner, outer } = tracks[name];
      this.balls[name].position.copy(this.at(name, angle, (inner + outer) / 2)).add(new THREE.Vector3(0, 0, ballRadius));
    }
    [currents.a, currents.b, currents.c].forEach((current, phase) => {
      this.coils.phases[phase]!.emissiveIntensity = 0.8 * Math.min(Math.abs(current) / this.fullCurrent, 1) ** 2;
    });
    this.stage.render();
  }

  resize(): void {
    this.stage.resize();
  }

  // On the near side of a track, where its label does not hide the motor
  locate(name: TrackName): { x: number; y: number } {
    const angle = name === 'log' ? (-100 * Math.PI) / 180 : (-62 * Math.PI) / 180;
    const { inner, outer } = tracks[name];
    const point = name === 'log' ? this.at(name, angle, (inner + outer) / 2) : new THREE.Vector3(outer * Math.cos(angle), outer * Math.sin(angle), 0);
    return this.stage.locate(this.bench.localToWorld(point));
  }

  private at(name: TrackName, angle: number, radius: number): THREE.Vector3 {
    return new THREE.Vector3(radius * Math.cos(angle), radius * Math.sin(angle), this.height(name, angle));
  }

  private height(name: TrackName, angle: number): number {
    return mean + heightPerShare * this.shareAt(name, angle);
  }

  private shareAt(name: TrackName, angle: number): number {
    const shares = this.shares[name];
    const position = (((angle / (2 * Math.PI)) % 1) + 1) % 1 * shares.length;
    const [before, after] = [shares[Math.floor(position) % shares.length]!, shares[(Math.floor(position) + 1) % shares.length]!];
    return before + (after - before) * (position % 1);
  }
}

function createRing(): THREE.Mesh {
  const ring = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, side: THREE.DoubleSide }));
  ring.receiveShadow = true;
  return ring;
}

function createBall(): THREE.Mesh {
  const ball = new THREE.Mesh(new THREE.SphereGeometry(ballRadius, 40, 24), new THREE.MeshStandardMaterial({ color: '#ff9d00', roughness: 0.35 }));
  ball.castShadow = true;
  return ball;
}
