import * as THREE from 'three';
import { solid } from './wheel';

// Phase a is the leg on the left, with its two switches and the shunt one below the other
export const legX = -2.5;
export const row = { supply: -3.3, upper: -2.2, node: -0.7, lower: 0.8, shuntTop: 1.85, shunt: 2.5, ground: 3.35 };
export const terminalX = -5.9;
export const supplyX = 5.7;
const otherLegs = [1.9, 4.3];

const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
const metal = (color: string) => new THREE.MeshStandardMaterial({ color, metalness: 0.7, roughness: 0.4 });
const laminate = matte('#17513f');
const copper = metal('#c98b4a');
const plastic = matte('#262a31');
const tin = metal('#c3c8ce');
const terminal = matte('#2f7d4f');
const can = metal('#7d8794');

const block = (material: THREE.Material, [width, height, depth]: readonly [number, number, number], x: number, z: number) =>
  solid(new THREE.BoxGeometry(width, height, depth), material, x, height / 2, z);

function strip(from: readonly [number, number], to: readonly [number, number], width = 0.55): THREE.Mesh {
  const [dx, dz] = [Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])];
  return block(copper, [dx + width, 0.04, dz + width], (from[0] + to[0]) / 2, (from[1] + to[1]) / 2);
}

function buildSwitch(x: number, z: number, light: THREE.Material): THREE.Object3D[] {
  return [block(tin, [1.3, 0.1, 1.5], x, z), block(plastic, [1.15, 0.36, 1.05], x, z), block(light, [0.7, 0.4, 0.5], x, z)];
}

function buildLeg(x: number, upper: THREE.Material, lower: THREE.Material): THREE.Object3D[] {
  return [
    strip([x, row.supply], [x, row.ground]),
    ...buildSwitch(x, row.upper, upper), ...buildSwitch(x, row.lower, lower),
    block(tin, [0.9, 0.14, 0.75], x, row.shunt), block(plastic, [0.9, 0.18, 0.42], x, row.shunt),
  ];
}

function buildCapacitor(x: number, z: number): THREE.Mesh {
  return solid(new THREE.CylinderGeometry(0.5, 0.5, 1.3, 32), can, x, 0.65, z);
}

export interface CircuitBoard {
  readonly group: THREE.Group;
  readonly upper: THREE.MeshStandardMaterial; // glows while the switch conducts
  readonly lower: THREE.MeshStandardMaterial;
}

export function buildCircuitBoard(): CircuitBoard {
  const light = () => new THREE.MeshStandardMaterial({ color: '#4a505a', emissive: '#ffb000', emissiveIntensity: 0, roughness: 0.6 });
  const [upper, lower, idle] = [light(), light(), light()];
  const group = new THREE.Group();
  group.add(
    solid(new THREE.BoxGeometry(12.6, 0.2, 8), laminate, 0, -0.1, 0),
    strip([supplyX, row.supply], [legX, row.supply]), strip([supplyX, row.ground], [legX, row.ground]),
    strip([legX, row.node], [terminalX, row.node]),
    ...buildLeg(legX, upper, lower), ...otherLegs.flatMap((x) => buildLeg(x, idle, idle)),
    block(plastic, [1.1, 0.3, 1.9], 0, row.node), // gate driver
    strip([-0.5, row.upper], [legX, row.upper], 0.12), strip([-0.5, row.lower], [legX, row.lower], 0.12),
    block(plastic, [0.8, 0.26, 0.7], -3.9, row.shunt), strip([legX, row.shuntTop], [-3.9, row.shuntTop], 0.12), strip([-3.9, row.shunt], [-5, row.shunt], 0.12), // amplifier
    ...[-1, 0, 1].map((i) => block(terminal, [0.9, 0.9, 0.9], terminalX, row.node + i)),
    ...[row.supply + 0.2, row.supply + 1.2].map((z) => block(terminal, [0.9, 0.9, 0.9], supplyX, z)),
    buildCapacitor(0.2, -2.7), buildCapacitor(3.1, -2.7),
  );
  return { group, upper, lower };
}
