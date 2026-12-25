import * as THREE from 'three';
import { bottom, GlassTube, radius } from './glassTube';
import { Stage } from './stage';

export interface DelayPose {
  readonly position: number; // control periods since the start
  readonly asked: readonly number[]; // V, one per control period
  readonly current: number; // A
}

export type DelayAnchor = 'controller' | 'belt' | 'request';

const slot = 3; // length of the belt that passes in one control period
const gate = 2.5;
const beltY = -0.6;
const unitsPerVolt = 0.12;
const floor = bottom - 0.3;
const tubeX = gate + 1.75;
const box = { width: 2, height: 3.4, depth: 1.8 };
const view = { fieldOfView: 20, target: new THREE.Vector3(0, -0.35, 0), from: new THREE.Vector3(-0.16, 0.34, 1), width: 13.6, height: 10.6 };

const painted = new THREE.MeshStandardMaterial({ color: '#8d949f', roughness: 0.75 });
const dark = new THREE.MeshStandardMaterial({ color: '#2b3038', metalness: 0.4, roughness: 0.5 });
const copper = new THREE.MeshStandardMaterial({ color: '#b06a3c', metalness: 0.6, roughness: 0.4 });

// The voltage of each period rides a belt from the controller to the winding. The belt is as long as the delay.
export class DelayBench {
  private readonly stage: Stage;
  private readonly tube = new GlassTube(tubeX, ['#d3202e']);
  private readonly controller = new THREE.Group();
  private readonly belt = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1.3), dark);
  private readonly bars: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>[];
  private readonly wire = new THREE.Mesh(new THREE.BufferGeometry(), dark);
  private delay = 1;

  constructor(canvas: HTMLCanvasElement, onRender: () => void, private readonly request: number, longestDelay: number) {
    this.stage = new Stage(canvas, view, onRender);
    Object.assign(this.stage.controls, { minAzimuthAngle: -0.8, maxAzimuthAngle: 0.8, minPolarAngle: 0.7, maxPolarAngle: 1.55 });
    const bar = new THREE.BoxGeometry(1, 1, 0.9);
    this.bars = Array.from({ length: longestDelay + 1 }, () => new THREE.Mesh(bar, new THREE.MeshStandardMaterial({ roughness: 0.45 })));
    for (const mesh of [...this.bars, this.belt, this.wire]) mesh.castShadow = mesh.receiveShadow = true;
    this.belt.position.y = beltY;
    this.controller.add(...buildController());
    this.tube.group.add(buildWinding(), buildRequestRing(request), buildTerminal());
    this.stage.scene.add(this.controller, this.belt, ...this.bars, this.wire, this.tube.group, buildTable());
  }

  setDelay(periods: number): void {
    this.delay = periods;
    const start = this.beltStart;
    this.controller.position.x = start - box.width / 2;
    this.belt.visible = periods > 0;
    this.belt.scale.x = Math.max(gate - start, 0.01);
    this.belt.position.x = (gate + start) / 2;
    this.wire.geometry.dispose();
    this.wire.geometry = buildWire(this.controller.position.x);
    this.stage.render();
  }

  show({ position, asked, current }: DelayPose): void {
    const newest = Math.floor(position);
    this.bars.forEach((bar, i) => {
      const index = newest - i;
      const front = gate + (position - index - this.delay) * slot;
      const [left, right] = [Math.max(front - slot, this.beltStart), Math.min(front, gate)];
      bar.visible = index >= 0 && right - left > 0.02;
      if (bar.visible) placeBar(bar, left, right, asked[index]!);
    });
    this.tube.fill([current]);
    this.stage.render();
  }

  resize(): void {
    this.stage.resize();
  }

  locate(anchor: DelayAnchor): { x: number; y: number } {
    const points: Record<DelayAnchor, THREE.Vector3> = {
      controller: new THREE.Vector3(this.controller.position.x, beltY - box.height * 0.22, box.depth / 2),
      belt: new THREE.Vector3((this.beltStart + gate) / 2, beltY - 0.75, 0.6),
      request: new THREE.Vector3(tubeX + radius + 0.3, bottom + this.request, 0),
    };
    return this.stage.locate(points[anchor]);
  }

  private get beltStart(): number {
    return gate - this.delay * slot;
  }
}

function placeBar(bar: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>, left: number, right: number, volts: number): void {
  const height = Math.max(Math.abs(volts) * unitsPerVolt, 0.04);
  const seam = 0.04;
  bar.scale.set(right - left - Math.min(seam, (right - left) / 2), height, 1);
  bar.position.set((left + right) / 2, beltY + Math.sign(volts) * (height / 2 + 0.06), 0);
  bar.material.color.set(volts >= 0 ? '#d07f1e' : '#2f7fd6');
}

function buildController(): THREE.Object3D[] {
  const body = new THREE.Mesh(new THREE.BoxGeometry(box.width, box.height, box.depth), painted);
  const face = new THREE.Mesh(new THREE.BoxGeometry(box.width * 0.72, box.height * 0.42, 0.08), dark);
  face.position.set(0, box.height * 0.18, box.depth / 2);
  const height = beltY - box.height / 2 - floor;
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.7, height, 0.7), painted);
  leg.position.y = -(box.height + height) / 2;
  const parts = [body, face, leg];
  for (const part of parts) {
    part.position.y += beltY;
    part.castShadow = part.receiveShadow = true;
  }
  return parts;
}

// The tube is the winding, and its liquid the current
function buildWinding(): THREE.Mesh {
  const [turns, steps, height] = [7, 240, 7.6];
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / steps) * turns * 2 * Math.PI;
    return new THREE.Vector3((radius + 0.17) * Math.cos(angle), bottom + 0.3 + (i / steps) * height, (radius + 0.17) * Math.sin(angle));
  });
  const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 480, 0.055, 8), copper);
  wire.castShadow = true;
  return wire;
}

// Joins the end of the belt to the winding
function buildTerminal(): THREE.Mesh {
  const length = tubeX - radius - gate;
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(length, 0.3, 0.9), copper);
  terminal.position.set(-radius - length / 2, beltY, 0);
  terminal.castShadow = true;
  return terminal;
}

function buildRequestRing(request: number): THREE.Mesh {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.24, 0.05, 12, 64), new THREE.MeshBasicMaterial({ color: '#2f9a55' }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = bottom + request;
  return ring;
}

// Carries the measurement from the top of the tube back to the controller
function buildWire(controllerX: number): THREE.TubeGeometry {
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(tubeX, 4.2, 0),
    new THREE.Vector3(tubeX - 0.6, 4.75, -0.2),
    new THREE.Vector3((tubeX + controllerX) / 2, 4.1, -0.4),
    new THREE.Vector3(controllerX + 0.3, 2.6, -0.2),
    new THREE.Vector3(controllerX, beltY + box.height / 2, 0),
  ]);
  return new THREE.TubeGeometry(path, 80, 0.06, 10);
}

function buildTable(): THREE.Mesh {
  const table = new THREE.Mesh(new THREE.BoxGeometry(13, 0.4, 6), painted);
  table.position.set(0, floor - 0.2, 0);
  table.receiveShadow = true;
  return table;
}
