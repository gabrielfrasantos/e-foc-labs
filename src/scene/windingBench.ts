import * as THREE from 'three';
import type { ThreePhase } from '../sim/transforms';
import { buildClamp } from './clamp';
import { Gauge } from './gauge';
import { buildCoils, buildFrame, buildNeedle, buildRotor, buildStatorCore, front } from './motorParts';
import { Stage } from './stage';

export interface WindingPose {
  readonly angle: number; // rad, mechanical
  readonly currents: ThreePhase; // A
  readonly charges: ThreePhase; // C
  readonly reading: number; // A or V, on the meter
}

export interface WindingSetup {
  readonly clamped: boolean;
  readonly joined: boolean; // wires b and c on the same clip
  readonly fullScale: number; // A or V
}

export type WindingAnchor = 'a' | 'b' | 'c' | 'meter';

const floor = -4.4;
const motorX = -3.7;
const star = new THREE.Vector3(3, 1.1, 0);
const armLength = 2.4;
const coilStart = 0.35;
const coilRadius = 0.27;
const dotsPerCoil = 6;
const coilsPerCoulomb = 400;
const gaugeCentre = new THREE.Vector3(3, -2.55, 0.9);
const colours = ['#d07f1e', '#1d9a72', '#9a5fe0'];
const directions = [0, 1, 2].map((phase) => {
  const angle = Math.PI / 2 + (phase * 2 * Math.PI) / 3;
  return new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0);
});
const tips = directions.map((direction) => star.clone().addScaledVector(direction, armLength));
const view = { fieldOfView: 18, target: new THREE.Vector3(0, -0.3, 0), from: new THREE.Vector3(0.14, 0.26, 1), width: 15.4, height: 10.6 };

const painted = new THREE.MeshStandardMaterial({ color: '#8d949f', roughness: 0.75 });
const wireRed = new THREE.MeshStandardMaterial({ color: '#c1121f', roughness: 0.6 });
const wireDark = new THREE.MeshStandardMaterial({ color: '#59626e', roughness: 0.6 });

// The motor on the left, and its three windings pulled out into a star on the right, wired to a meter
export class WindingBench {
  private readonly stage: Stage;
  private readonly rotor = new THREE.Group();
  private readonly coils = buildCoils();
  private readonly clamp = buildClamp(front + 1.9, floor);
  private readonly gauge = new Gauge(1);
  private readonly joint = buildWire([tips[1]!, new THREE.Vector3(star.x, tips[1]!.y - 0.75, 0.2), tips[2]!], wireDark);
  private readonly helices = directions.map((direction) => new Helix(direction));
  private readonly dots: THREE.Mesh[][];
  private fullScale = 1;

  constructor(canvas: HTMLCanvasElement, onRender: () => void, private readonly fullCurrent: number) {
    this.stage = new Stage(canvas, view, onRender);
    Object.assign(this.stage.controls, { minAzimuthAngle: -0.8, maxAzimuthAngle: 0.8, minPolarAngle: 0.8, maxPolarAngle: 1.6 });
    const ball = new THREE.SphereGeometry(0.13, 20, 14);
    const light = new THREE.MeshBasicMaterial({ color: '#ffd23f' });
    this.dots = this.helices.map(() => Array.from({ length: dotsPerCoil }, () => new THREE.Mesh(ball, light)));
    this.gauge.group.position.copy(gaugeCentre);
    this.stage.scene.add(this.buildMotor(), ...this.buildStar(), ...this.dots.flat(), this.gauge.group, this.joint, ...buildLeads(), ...buildBench());
  }

  setUp({ clamped, joined, fullScale }: WindingSetup): void {
    this.clamp.visible = clamped;
    this.joint.visible = joined;
    this.fullScale = fullScale;
  }

  show({ angle, currents, charges, reading }: WindingPose): void {
    this.rotor.rotation.z = angle;
    this.gauge.show(reading / this.fullScale);
    const [flowing, passed] = [[currents.a, currents.b, currents.c], [charges.a, charges.b, charges.c]];
    flowing.forEach((current, phase) => {
      this.coils.phases[phase]!.emissiveIntensity = 0.8 * Math.min(Math.abs(current) / this.fullCurrent, 1) ** 2;
      this.dots[phase]!.forEach((dot, i) => {
        dot.visible = Math.abs(current) > 0.01 * this.fullCurrent;
        // A positive current runs from the terminal to the star point
        const share = i / dotsPerCoil - passed[phase]! * coilsPerCoulomb / dotsPerCoil;
        dot.position.copy(this.helices[phase]!.getPoint(((share % 1) + 1) % 1));
      });
    });
    this.stage.render();
  }

  resize(): void {
    this.stage.resize();
  }

  locate(anchor: WindingAnchor): { x: number; y: number } {
    if (anchor === 'meter') return this.stage.locate(gaugeCentre.clone().add(new THREE.Vector3(0, -1.15, 0.3)));
    const phase = ['a', 'b', 'c'].indexOf(anchor);
    return this.stage.locate(star.clone().addScaledVector(directions[phase]!, armLength + (phase === 0 ? 0.45 : 0.7)));
  }

  private buildMotor(): THREE.Group {
    this.coils.phases.forEach((material, i) => material.color.set(colours[i]!));
    const needle = buildNeedle(new THREE.MeshStandardMaterial({ color: '#ff9d00', roughness: 0.5 }), 2.62);
    needle.position.z = front + 0.62;
    this.rotor.add(buildRotor(front + 2.6), needle);
    const motor = new THREE.Group();
    motor.position.x = motorX;
    motor.add(buildFrame(), buildStatorCore(), this.coils.group, this.rotor, this.clamp);
    return motor;
  }

  private buildStar(): THREE.Mesh[] {
    const copper = new THREE.MeshStandardMaterial({ color: '#b06a3c', metalness: 0.5, roughness: 0.4 });
    const knot = (centre: THREE.Vector3, size: number) => solid(new THREE.SphereGeometry(size, 28, 18), copper, centre);
    const wound = this.helices.map((helix, i) => {
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(helix, 260, 0.06, 10), new THREE.MeshStandardMaterial({ color: colours[i]!, roughness: 0.45 }));
      mesh.castShadow = true;
      return mesh;
    });
    return [...wound, knot(star, 0.2), ...tips.map((tip) => knot(tip, 0.15))];
  }
}

// From the star point outwards, with straight ends
class Helix extends THREE.Curve<THREE.Vector3> {
  private readonly side: THREE.Vector3;

  constructor(private readonly direction: THREE.Vector3) {
    super();
    this.side = new THREE.Vector3(-direction.y, direction.x, 0);
  }

  override getPoint(share: number, target = new THREE.Vector3()): THREE.Vector3 {
    const turns = 7;
    const wound = Math.min(Math.max((share * armLength - coilStart) / (armLength - 2 * coilStart), 0), 1);
    const angle = wound * turns * 2 * Math.PI;
    const reach = coilRadius * Math.min(10 * wound, 10 * (1 - wound), 1);
    return target.copy(star)
      .addScaledVector(this.direction, share * armLength)
      .addScaledVector(this.side, reach * Math.cos(angle))
      .add(new THREE.Vector3(0, 0, reach * Math.sin(angle)));
  }
}

function solid(geometry: THREE.BufferGeometry, material: THREE.Material, { x, y, z }: THREE.Vector3): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function buildWire(points: readonly THREE.Vector3[], material: THREE.Material): THREE.Mesh {
  const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...points]), 60, 0.055, 10), material);
  wire.castShadow = true;
  return wire;
}

// Wire a goes to the red clip and wire b to the dark one
function buildLeads(): THREE.Mesh[] {
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const [right, left] = [gaugeCentre.x + 1.6, gaugeCentre.x - 1.6];
  return [
    buildWire([tips[0]!, at(5, 3.6, 0), at(6.2, 2, 0.1), at(6.1, -1, 0.2), at(right + 0.5, gaugeCentre.y, 0.4), at(right, gaugeCentre.y, 0.4)], wireRed),
    buildWire([tips[1]!, at(0.4, -0.7, 0.1), at(left - 0.5, gaugeCentre.y + 0.5, 0.4), at(left, gaugeCentre.y, 0.4)], wireDark),
  ];
}

function buildBench(): THREE.Mesh[] {
  const [top, bottom] = [gaugeCentre.y + 1.75, floor];
  return [
    solid(new THREE.BoxGeometry(3.4, top - bottom, 1.4), painted, new THREE.Vector3(gaugeCentre.x, (top + bottom) / 2, gaugeCentre.z - 0.75)),
    solid(new THREE.BoxGeometry(4.4, -2.85 - floor, 2.6), painted, new THREE.Vector3(motorX, (floor - 2.85) / 2, -0.4)),
    solid(new THREE.BoxGeometry(14, 0.4, 7.5), painted, new THREE.Vector3(-0.1, floor - 0.2, 0.8)),
  ];
}
