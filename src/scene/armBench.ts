import * as THREE from 'three';
import { Arrow } from './arrow';
import { buildCoils, buildFrame, buildRotor, buildStatorCore, front, shaftRadius } from './motorParts';
import { Stage } from './stage';
import { solid } from './wheel';

export interface ArmPose {
  readonly angle: number; // rad
  readonly target: number; // rad
  readonly push: number; // -1 to 1, the torque as a share of the strongest
}

export type ArmAnchor = 'arm' | 'target';

const reach = 11;
const armDepth = front + 1.5;
const tableDepth = -3.2;
const longestArrow = 4.5;
const scale = 0.7;
const view = { fieldOfView: 22, target: new THREE.Vector3(0, 0, 1.6), from: new THREE.Vector3(0.12, 1, 0.75), width: 19.4, height: 16 };

const painted = new THREE.MeshStandardMaterial({ color: '#8d949f', roughness: 0.75 });
const orange = new THREE.MeshStandardMaterial({ color: '#ff9d00', roughness: 0.5 });
const dark = new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.6 });

// A motor on its back turns an arm over a table. The pale arm is the target.
export class ArmBench {
  private readonly stage: Stage;
  private readonly bench = new THREE.Group();
  private readonly arm = new THREE.Group();
  private readonly target = new THREE.Group();
  private readonly past: THREE.Mesh<THREE.CircleGeometry, THREE.Material>;
  private readonly push = new Arrow(new THREE.MeshStandardMaterial({ color: '#d3202e', roughness: 0.5 }), 0.18);

  constructor(canvas: HTMLCanvasElement, onRender: () => void) {
    this.stage = new Stage(canvas, view, onRender);
    Object.assign(this.stage.controls, { minAzimuthAngle: -0.9, maxAzimuthAngle: 0.9, minPolarAngle: 0.1, maxPolarAngle: 1.3 });
    const ghost = new THREE.MeshStandardMaterial({ color: '#2f9a55', transparent: true, opacity: 0.45, depthWrite: false });
    this.arm.add(buildRotor(armDepth + 0.7), ...buildArm(orange, dark, armDepth));
    this.target.add(...buildArm(ghost, ghost, armDepth - 0.75));
    this.target.traverse((part) => { part.castShadow = false; });
    this.past = new THREE.Mesh(new THREE.CircleGeometry(), new THREE.MeshBasicMaterial({ color: '#d3202e', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    this.past.position.z = armDepth - 0.35;
    this.bench.add(buildFrame('#3a414b'), buildStatorCore(), buildCoils().group, this.arm, this.target, this.past, this.push.group, ...buildTable());
    this.bench.rotation.x = -Math.PI / 2;
    this.bench.scale.setScalar(scale);
    this.stage.scene.add(this.bench);
  }

  show({ angle, target, push }: ArmPose): void {
    this.arm.rotation.z = angle;
    this.target.rotation.z = target;
    this.showPast(target, angle - target);
    const tip = pointAt(angle, reach, armDepth + 0.5);
    const along = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0);
    this.push.point(tip, tip.clone().addScaledVector(along, push * longestArrow));
    this.stage.render();
  }

  resize(): void {
    this.stage.resize();
  }

  locate(anchor: ArmAnchor): { x: number; y: number } {
    const { z } = anchor === 'arm' ? this.arm.rotation : this.target.rotation;
    const point = pointAt(z, anchor === 'arm' ? 0.62 * reach : reach + 0.6, armDepth + (anchor === 'arm' ? 1.3 : 0));
    return this.stage.locate(this.bench.localToWorld(point));
  }

  private showPast(target: number, excess: number): void {
    this.past.visible = excess > 0.01;
    if (!this.past.visible) return;
    this.past.geometry.dispose();
    this.past.geometry = new THREE.CircleGeometry(reach, 64, target, Math.min(excess, 2 * Math.PI));
  }
}

const pointAt = (angle: number, radius: number, depth: number) => new THREE.Vector3(radius * Math.cos(angle), radius * Math.sin(angle), depth);

function buildArm(beam: THREE.Material, tool: THREE.Material, depth: number): THREE.Mesh[] {
  const outline = new THREE.Shape();
  outline.absarc(0, 0, 1.1, 0.5 * Math.PI, 1.5 * Math.PI, false);
  outline.absarc(reach, 0, 0.55, -0.5 * Math.PI, 0.5 * Math.PI, false);
  outline.closePath();
  outline.holes.push(new THREE.Path().absarc(0, 0, shaftRadius, 0, 2 * Math.PI, true));
  const bar = solid(new THREE.ExtrudeGeometry(outline, { depth: 0.35, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, curveSegments: 40 }), beam, 0, 0, depth - 0.17);
  const gripper = solid(new THREE.CylinderGeometry(0.42, 0.3, 1.7, 32), tool, reach, 0, depth - 0.95);
  gripper.rotation.x = Math.PI / 2;
  return [bar, gripper];
}

function buildTable(): THREE.Object3D[] {
  const top = solid(new THREE.CylinderGeometry(12.6, 12.6, 0.5, 96), painted, 0, 0, tableDepth - 0.25);
  top.rotation.x = Math.PI / 2;
  const block = solid(new THREE.BoxGeometry(5, 5, 1.2), dark, 0, 0, tableDepth + 0.6);
  const mark = new THREE.MeshBasicMaterial({ color: '#e6e8eb' });
  const ticks = Array.from({ length: 36 }, (_, i) => {
    const angle = (i / 36) * 2 * Math.PI;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(i % 9 === 0 ? 1.1 : 0.5, 0.09, 0.02), mark);
    tick.position.copy(pointAt(angle, 12.2 - (i % 9 === 0 ? 0.55 : 0.25), tableDepth + 0.02));
    tick.rotation.z = angle;
    return tick;
  });
  return [top, block, ...ticks];
}
