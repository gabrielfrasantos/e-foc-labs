import * as THREE from 'three';
import type { ThreePhase } from '../sim/transforms';
import { Load } from './load';
import { buildCoils, buildFrame, buildNeedle, buildRotor, buildStatorCore, front, slots } from './motorParts';
import { Stage } from './stage';

export interface BenchPose {
  readonly rotorAngle: number; // rad
  readonly referenceAngle: number; // rad
  readonly woundAngle: number; // rad, since the load arrived
  readonly loaded: boolean;
  readonly currents: ThreePhase; // A
}

export type Anchor = 'needle' | 'reference' | 'coil' | 'load';

const benchTop = -7.7;
const shaftFront = 4;
const cordDepth = 3.4;
const needleDepth = front + 0.62;
const needleLength = 2.62;

const view = { fieldOfView: 26, target: new THREE.Vector3(0, -2.7, 0.6), from: new THREE.Vector3(8, 4.2, 23.4), width: 9.4, height: 13.4 };

export class Bench {
  private readonly stage: Stage;
  private readonly rotor = new THREE.Group();
  private readonly reference: THREE.Mesh;
  private readonly gap: THREE.Mesh<THREE.CircleGeometry, THREE.Material>;
  private readonly coils = buildCoils();
  private readonly load = new Load(benchTop, cordDepth);
  private fullGlowCurrent = 1;
  private pose: BenchPose | undefined;

  constructor(canvas: HTMLCanvasElement, onRender: () => void) {
    this.reference = buildNeedle(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), needleLength);
    this.reference.castShadow = false;
    this.gap = new THREE.Mesh(new THREE.CircleGeometry(), new THREE.MeshBasicMaterial({ color: '#ffb000', transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    this.stage = new Stage(canvas, view, onRender);
    Object.assign(this.stage.controls, { minAzimuthAngle: -0.9, maxAzimuthAngle: 0.9, minPolarAngle: 1, maxPolarAngle: 1.62 });
    this.assemble();
  }

  setLoad(torque: number, fullGlowCurrent: number): void {
    this.load.setTorque(torque);
    this.fullGlowCurrent = fullGlowCurrent;
  }

  show(pose: BenchPose): void {
    this.pose = pose;
    this.rotor.rotation.z = pose.rotorAngle;
    this.reference.rotation.z = pose.referenceAngle;
    this.showGap(pose.rotorAngle, pose.referenceAngle);
    this.showCurrents(pose.currents);
    this.load.show(pose.woundAngle, pose.loaded);
    this.stage.render();
  }

  resize(): void {
    this.stage.resize();
  }

  // The anchor in canvas pixels
  locate(anchor: Anchor): { x: number; y: number } {
    return this.stage.locate(this.anchorPoint(anchor));
  }

  private anchorPoint(anchor: Anchor): THREE.Vector3 {
    const onDial = (angle: number) => new THREE.Vector3(2.2 * Math.cos(angle), 2.2 * Math.sin(angle), needleDepth);
    switch (anchor) {
      case 'needle':
        return onDial(this.pose?.rotorAngle ?? 0);
      case 'reference':
        return onDial(this.pose?.referenceAngle ?? 0);
      case 'coil':
        return new THREE.Vector3(1.9 * Math.cos((10 * 2 * Math.PI) / slots), 1.9 * Math.sin((10 * 2 * Math.PI) / slots), front + 0.4);
      case 'load':
        return this.load.anchor.clone();
    }
  }

  private showGap(rotorAngle: number, referenceAngle: number): void {
    this.gap.geometry.dispose();
    this.gap.geometry = new THREE.CircleGeometry(needleLength, 32, rotorAngle, referenceAngle - rotorAngle);
  }

  private showCurrents({ a, b, c }: ThreePhase): void {
    [a, b, c].forEach((current, phase) => {
      this.coils.phases[phase]!.emissiveIntensity = 0.8 * Math.min(Math.abs(current) / this.fullGlowCurrent, 1) ** 2;
    });
  }

  private assemble(): void {
    const saffron = new THREE.MeshStandardMaterial({ color: '#ff9d00', roughness: 0.5, metalness: 0 });
    const needle = buildNeedle(saffron, needleLength);
    needle.position.z = needleDepth;
    this.rotor.add(buildRotor(shaftFront), needle);
    this.reference.position.z = needleDepth - 0.1;
    this.gap.position.z = needleDepth - 0.02;

    const painted = new THREE.MeshStandardMaterial({ color: '#8d949f', roughness: 0.75 });
    const post = new THREE.Mesh(new THREE.BoxGeometry(3, 2 - benchTop, 0.5), painted);
    post.position.set(0, (2 + benchTop) / 2, -front - 1.4);
    const table = new THREE.Mesh(new THREE.BoxGeometry(11, 0.5, 9), painted);
    table.position.set(0, benchTop - 0.25, 1);
    for (const mesh of [post, table]) mesh.receiveShadow = mesh.castShadow = true;

    this.stage.scene.add(buildFrame(), buildStatorCore(), this.coils.group, this.rotor, this.reference, this.gap, this.load.group, post, table);
  }
}
