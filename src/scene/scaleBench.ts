import * as THREE from 'three';
import type { ThreePhase } from '../sim/transforms';
import { Gauge } from './gauge';
import { buildCoils, buildFrame, buildNeedle, buildRotor, buildStatorCore, front, shaftRadius } from './motorParts';
import { Stage } from './stage';

export interface ScalePose {
  readonly currents: ThreePhase; // A
  readonly seenTorque: number; // N·m
  readonly trueTorque: number; // N·m
}

export type ScaleAnchor = 'scale' | 'controller' | 'believed';

const floor = -4.4;
const armDepth = front + 1.7;
const armLength = 5; // 5 cm, from the shaft to the scale
const controllerX = 5.1;
const gaugeY = -2.2;
const needleLength = 2.62;
const view = { fieldOfView: 20, target: new THREE.Vector3(0, -0.9, 0), from: new THREE.Vector3(0.04, 0.24, 1), width: 16.6, height: 9 };

const painted = new THREE.MeshStandardMaterial({ color: '#8d949f', roughness: 0.75 });
const steel = new THREE.MeshStandardMaterial({ color: '#7b8592', metalness: 0.7, roughness: 0.4 });

// An arm on the shaft presses on a scale. The controller shows the torque it believes in on an equal gauge.
export class ScaleBench {
  private readonly stage: Stage;
  private readonly coils = buildCoils();
  private readonly scale: Gauge;
  private readonly controller: Gauge;
  private readonly believed = new THREE.Group();
  private readonly gap: THREE.Mesh<THREE.CircleGeometry, THREE.Material>;

  constructor(canvas: HTMLCanvasElement, onRender: () => void, fullTorque: number, private readonly fullCurrent: number) {
    this.stage = new Stage(canvas, view, onRender);
    Object.assign(this.stage.controls, { minAzimuthAngle: -0.8, maxAzimuthAngle: 0.8, minPolarAngle: 0.8, maxPolarAngle: 1.6 });
    this.scale = new Gauge(fullTorque);
    this.scale.group.position.set(-armLength, gaugeY, armDepth + 0.95);
    this.controller = new Gauge(fullTorque);
    this.controller.group.position.set(controllerX, gaugeY, armDepth + 0.95);
    this.gap = new THREE.Mesh(new THREE.CircleGeometry(), new THREE.MeshBasicMaterial({ color: '#ffb000', transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    this.gap.position.z = front + 0.58;
    this.stage.scene.add(...this.buildMotor(), this.scale.group, this.controller.group, ...buildScale(), ...buildBench());
  }

  // Where the controller believes the north pole is, as an angle of the rotor
  setBelief(angle: number): void {
    this.believed.rotation.z = angle;
    this.gap.geometry.dispose();
    this.gap.geometry = new THREE.CircleGeometry(needleLength, 32, 0, angle);
    this.gap.visible = angle > 0;
    this.stage.render();
  }

  show({ currents, seenTorque, trueTorque }: ScalePose): void {
    [currents.a, currents.b, currents.c].forEach((current, phase) => {
      this.coils.phases[phase]!.emissiveIntensity = 0.8 * Math.min(Math.abs(current) / this.fullCurrent, 1) ** 2;
    });
    this.scale.show(trueTorque);
    this.controller.show(seenTorque);
    this.stage.render();
  }

  resize(): void {
    this.stage.resize();
  }

  locate(anchor: ScaleAnchor): { x: number; y: number } {
    if (anchor === 'believed') {
      const angle = this.believed.rotation.z;
      return this.stage.locate(new THREE.Vector3(3.3 * Math.cos(angle), 3.3 * Math.sin(angle), front + 0.6));
    }
    return this.stage.locate(new THREE.Vector3(anchor === 'scale' ? -armLength : controllerX, gaugeY - 2, armDepth + 0.95));
  }

  private buildMotor(): THREE.Object3D[] {
    const needle = buildNeedle(new THREE.MeshStandardMaterial({ color: '#ff9d00', roughness: 0.5 }), needleLength);
    needle.position.z = front + 0.62;
    const belief = buildNeedle(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), needleLength);
    belief.castShadow = false;
    belief.position.z = front + 0.52;
    this.believed.add(belief);
    return [buildFrame(), buildStatorCore(), this.coils.group, buildRotor(armDepth + 0.5), needle, this.believed, this.gap, ...buildArm()];
  }
}

function solid(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function buildArm(): THREE.Mesh[] {
  const hub = solid(new THREE.CylinderGeometry(shaftRadius + 0.3, shaftRadius + 0.3, 0.5, 40), steel, 0, 0, armDepth);
  hub.rotation.x = Math.PI / 2;
  return [
    hub,
    solid(new THREE.BoxGeometry(armLength, 0.36, 0.3), steel, -armLength / 2, 0, armDepth),
    solid(new THREE.BoxGeometry(0.24, 0.62, 0.24), steel, -armLength, -0.2, armDepth),
  ];
}

function buildScale(): THREE.Mesh[] {
  const top = -0.5;
  return [
    solid(new THREE.CylinderGeometry(1.15, 1.15, 0.14, 48), steel, -armLength, top - 0.07, armDepth),
    solid(new THREE.BoxGeometry(3.5, top - 0.14 - floor, 1.7), painted, -armLength, (top - 0.14 + floor) / 2, armDepth),
  ];
}

function buildBench(): THREE.Mesh[] {
  const tableDepth = 8.5;
  return [
    solid(new THREE.BoxGeometry(14.4, 0.4, tableDepth), painted, 0, floor - 0.2, 1.2),
    solid(new THREE.BoxGeometry(4.4, 1.6, 2.6), painted, 0, floor + 0.78, -0.4),
    solid(new THREE.BoxGeometry(3.5, 3.76, 1.7), painted, controllerX, floor + 1.88, armDepth),
  ];
}
