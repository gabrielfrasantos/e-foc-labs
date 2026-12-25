import * as THREE from 'three';
import { buildCircuitBoard, legX, row, supplyX, terminalX } from './circuitBoard';
import { buildCoils, buildFrame, buildRotor, buildStatorCore } from './motorParts';
import { Probe } from './probe';
import { Stage } from './stage';

export type PointName = 'gateHigh' | 'phase' | 'gateLow' | 'shunt' | 'amplifier' | 'wire';

export interface BoardPose {
  readonly progress: number; // 0 to 1, moves the dots of the current
  readonly upperOn: boolean;
  readonly lowerOn: boolean;
  readonly fromSupply: boolean; // else the current of the motor comes up from ground
}

const level = 0.72; // the dots pass above the parts
const at = (x: number, z: number, y = 0.1) => new THREE.Vector3(x, y, z);
const wireAt = at(-7, row.node - 0.35, 0.75);
const points: Readonly<Record<PointName, THREE.Vector3>> = {
  gateHigh: at(-1.15, row.upper), phase: at(-4.2, row.node), gateLow: at(-1.15, row.lower),
  shunt: at(-3.3, row.shuntTop), amplifier: at(-5, row.shunt), wire: wireAt.clone().add(new THREE.Vector3(0, 0.45, 0)),
};
const labelShift: Readonly<Record<PointName, readonly [x: number, z: number]>> = {
  gateHigh: [0.9, 0.55], phase: [0, 0.62], gateLow: [0.9, 0.55], shunt: [0.1, 0.55], amplifier: [-0.3, 0.75], wire: [0, 1.4],
};
const names = Object.keys(points) as PointName[];
const motorPlace = new THREE.Vector3(-6.6, 1.5, -6);
const dots = 26;
const view = { fieldOfView: 22, target: new THREE.Vector3(-1.1, 0, -2.3), from: new THREE.Vector3(0.12, 1, 0.92), width: 16.8, height: 13.6 };

// The power board of a drive. Two probes stand on its test points, and dots show the current of phase a.
export class BoardBench {
  private readonly stage: Stage;
  private readonly board = buildCircuitBoard();
  private readonly probes: readonly Probe[];
  private readonly targets: THREE.Mesh[];
  private readonly flow: THREE.Mesh[];
  private readonly fromSupply = buildPath([at(supplyX, row.supply, level), at(legX, row.supply, level)]);
  private readonly fromGround = buildPath([at(supplyX, row.ground, level), at(legX, row.ground, level)]);

  constructor(canvas: HTMLCanvasElement, onRender: () => void, colours: readonly [string, string], onPick: (name: PointName) => void) {
    this.stage = new Stage(canvas, view, onRender);
    Object.assign(this.stage.controls, { minAzimuthAngle: -0.8, maxAzimuthAngle: 0.8, minPolarAngle: 0.15, maxPolarAngle: 1.25 });
    this.probes = colours.map((color, i) => new Probe(new THREE.MeshStandardMaterial({ color, roughness: 0.45 }), at(1.4 + 1.8 * i, -6, 0)));
    const gold = new THREE.MeshStandardMaterial({ color: '#f2c14e', metalness: 0.6, roughness: 0.3 });
    this.targets = names.map((name) => buildTestPoint(name, gold));
    const glow = new THREE.MeshBasicMaterial({ color: '#ffd23f', toneMapped: false });
    this.flow = Array.from({ length: dots }, () => new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), glow));
    this.stage.scene.add(this.board.group, buildMotor(), ...buildWires(), buildClamp(), ...this.targets, ...this.flow, ...this.probes.map(({ group }) => group));
    this.stage.onClick(this.targets, (target) => onPick(target.name as PointName));
  }

  place(channel: number, name: PointName): void {
    this.probes[channel]!.touch(points[name]);
  }

  show({ progress, upperOn, lowerOn, fromSupply }: BoardPose): void {
    this.board.upper.emissiveIntensity = upperOn ? 1 : 0;
    this.board.lower.emissiveIntensity = lowerOn ? 1 : 0;
    const path = fromSupply ? this.fromSupply : this.fromGround;
    this.flow.forEach((dot, i) => dot.position.copy(path.getPointAt((i / dots + 3 * progress) % 1)));
    this.stage.render();
  }

  resize(): void {
    this.stage.resize();
  }

  locate(name: PointName): { x: number; y: number } {
    const [x, z] = labelShift[name];
    return this.stage.locate(points[name].clone().add(new THREE.Vector3(x, 0, z)));
  }
}

// Along the board to phase a, then through the wire to the motor
function buildPath(start: readonly THREE.Vector3[]): THREE.CurvePath<THREE.Vector3> {
  const corners = [...start, at(legX, row.node, level), at(terminalX, row.node, level)];
  const path = new THREE.CurvePath<THREE.Vector3>();
  corners.slice(1).forEach((corner, i) => path.add(new THREE.LineCurve3(corners[i]!, corner)));
  path.add(wireCurve(0));
  return path;
}

function wireCurve(phase: number): THREE.CatmullRomCurve3 {
  const start = at(terminalX, row.node + (phase === 0 ? 0 : phase === 1 ? -1 : 1), level);
  const reach = 0.35 * phase;
  return new THREE.CatmullRomCurve3([start, phase === 0 ? wireAt : wireAt.clone().add(new THREE.Vector3(phase === 1 ? 0.35 : -0.35, 0, phase === 1 ? -0.9 : 0.6)), at(motorPlace.x - 0.4 + reach, -3.1, 0.4), at(motorPlace.x - 0.4 + reach, motorPlace.z + 1, 0.4)]);
}

function buildWires(): THREE.Mesh[] {
  return ['#d98324', '#2f9a55', '#8d5bc4'].map((color, phase) => {
    const wire = new THREE.Mesh(new THREE.TubeGeometry(wireCurve(phase), 48, 0.09, 12), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
    wire.castShadow = true;
    return wire;
  });
}

function buildClamp(): THREE.Mesh {
  const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.12, 16, 40), new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.6 }));
  clamp.position.copy(wireAt);
  clamp.rotation.y = 0.9;
  clamp.castShadow = true;
  return clamp;
}

function buildMotor(): THREE.Group {
  const motor = new THREE.Group();
  motor.add(buildFrame('#3a414b'), buildStatorCore(), buildCoils().group, buildRotor(2.4));
  motor.position.copy(motorPlace);
  motor.scale.setScalar(0.62);
  return motor;
}

function buildTestPoint(name: PointName, gold: THREE.Material): THREE.Mesh {
  const point = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), gold);
  point.name = name;
  point.position.copy(points[name]);
  return point;
}
