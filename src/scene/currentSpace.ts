import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { RotatingFrame, ThreePhase } from '../sim/transforms';
import { Tween } from '../ui/tween';
import { Arrow } from './arrow';
import { buildCoils, buildFrame, buildNeedle, buildRotor, buildStatorCore, front } from './motorParts';
import type { Size } from './stage';
import { Stage } from './stage';

export interface SpacePose {
  readonly rotorAngle: number; // rad, mechanical
  readonly northAngle: number; // rad, the north pole's electrical angle as the view shows it
  readonly phaseAngle: number; // rad, angle of phase a as the view shows it
  readonly currents: ThreePhase; // A
  readonly vector: RotatingFrame; // A, in the view
}

export type ViewName = 'corner' | 'end' | 'side';
export type SpaceAnchor = 'a' | 'b' | 'c' | 'north' | 'first' | 'second' | 'firstWall' | 'secondWall';

const fullTurn = 2 * Math.PI;
const length = 11; // of one turn
const wall = 3.2;
const unitsPerAmpere = 0.35;
const spoke = 3;
const phaseColours = ['#d07f1e', '#1d9a72', '#9a5fe0'];
const firstColour = '#d8323f';
const secondColour = '#2f7fd6';

const view = { fieldOfView: 9, target: new THREE.Vector3(3.3, -0.5, 0), from: new THREE.Vector3(0.62, 0.42, 1), width: 18.4, height: 10.6 };
const narrow = { from: new THREE.Vector3(1.25, 0.5, 1), width: 15.4, height: 9.9 };
const narrowCentre = 4.2;

// The first component points up, the second towards the viewer, and the turn runs to the right.
const place = (x: number, first: number, second: number) => new THREE.Vector3(x, first, second);
const onCircle = (x: number, radius: number, angle: number) => place(x, radius * Math.cos(angle), radius * Math.sin(angle));

export class CurrentSpace {
  private readonly stage: Stage;
  private readonly cameraMove = new Tween();
  private readonly rotor = new THREE.Group();
  private readonly coils = buildCoils();
  private readonly plane = new THREE.Group();
  private readonly thread = createLine('#808080', 4);
  private readonly firstShadow = createLine(firstColour, 3);
  private readonly secondShadow = createLine(secondColour, 3);
  private readonly drops = createLine('#808080', 1.5);
  private readonly vector = createArrow('#808080', 0.12);
  private readonly north = createArrow(firstColour, 0.05);
  private readonly phases = phaseColours.map((colour) => createArrow(colour, 0.07));
  private readonly spokes = phaseColours.map((colour) => createLine(colour, 1.5));
  private points = 0;
  private pose: SpacePose | undefined;

  constructor(canvas: HTMLCanvasElement, onRender: () => void) {
    this.stage = new Stage(canvas, view, onRender);
    const lines = [this.thread, this.firstShadow, this.secondShadow, this.drops, ...this.spokes];
    const arrows = [this.vector, this.north, ...this.phases];
    this.stage.scene.add(this.buildMotor(), ...buildWalls(), this.buildPlane(), ...lines, ...arrows.map(({ group }) => group));
  }

  // The whole turn as the view shows it, evenly spaced in rotor angle
  setThread(vectors: readonly RotatingFrame[]): void {
    this.points = vectors.length;
    const at = (i: number) => (i / (vectors.length - 1)) * length;
    const scaled = vectors.map(({ d, q }) => ({ first: d * unitsPerAmpere, second: q * unitsPerAmpere }));
    setLine(this.thread, scaled.map(({ first, second }, i) => place(at(i), first, second)));
    setLine(this.firstShadow, scaled.map(({ first }, i) => place(at(i), first, -wall + 0.02)));
    setLine(this.secondShadow, scaled.map(({ second }, i) => place(at(i), -wall + 0.02, second)));
  }

  show(pose: SpacePose): void {
    this.pose = pose;
    const x = (pose.rotorAngle / fullTurn) * length;
    this.rotor.rotation.z = pose.rotorAngle;
    this.plane.position.x = x;
    this.showVectors(pose, x);
    this.showCoils(pose.currents);
    const drawn = Math.round((pose.rotorAngle / fullTurn) * (this.points - 1));
    for (const line of [this.thread, this.firstShadow, this.secondShadow]) {
      line.visible = drawn > 0;
      line.geometry.instanceCount = drawn;
    }
    this.useTextColour();
    this.stage.render();
  }

  look(name: ViewName): void {
    const { from, size } = this.viewpoint(name);
    const start = this.stage.direction.normalize();
    this.cameraMove.start(700, (progress) => this.stage.lookFrom(start.clone().lerp(from.clone().normalize(), progress), size));
  }

  resize(): void {
    this.stage.resize();
  }

  // Sets the first viewpoint, which depends on the shape of the canvas
  frame(): void {
    this.stage.resize();
    if (this.isNarrow) this.stage.controls.target.x = narrowCentre;
    const { from, size } = this.viewpoint('corner');
    this.stage.lookFrom(from, size);
  }

  locate(anchor: SpaceAnchor): { x: number; y: number } {
    return this.stage.locate(this.anchorPoint(anchor));
  }

  private get isNarrow(): boolean {
    return this.stage.aspect < 1.2;
  }

  private viewpoint(name: ViewName): { from: THREE.Vector3; size: Size } {
    if (name === 'end') return { from: new THREE.Vector3(1, 0, 0), size: { width: 9, height: 9 } };
    if (name === 'side') return { from: new THREE.Vector3(0, 0, 1), size: { width: 17.8, height: 8.6 } };
    return this.isNarrow ? { from: narrow.from, size: narrow } : { from: view.from, size: view };
  }

  private anchorPoint(anchor: SpaceAnchor): THREE.Vector3 {
    const { rotorAngle = 0, northAngle = 0, phaseAngle = 0 } = this.pose ?? {};
    const x = (rotorAngle / fullTurn) * length;
    const phase = (index: number) => onCircle(x, spoke + 0.3, phaseAngle + (index * fullTurn) / 3);
    switch (anchor) {
      case 'a':
        return phase(0);
      case 'b':
        return phase(1);
      case 'c':
        return phase(2);
      case 'north':
        return onCircle(x, spoke - 0.45, northAngle + 0.17);
      case 'first':
        return place(length + 0.35, wall, -wall);
      case 'second':
        return place(length + 0.35, -wall, wall);
      case 'firstWall':
        return place(length * 0.7, wall - 0.5, -wall);
      case 'secondWall':
        return place(length * 0.7, -wall, wall - 0.5);
    }
  }

  private showVectors({ northAngle, phaseAngle, currents, vector }: SpacePose, x: number): void {
    const centre = place(x, 0, 0);
    const tip = place(x, vector.d * unitsPerAmpere, vector.q * unitsPerAmpere);
    this.vector.point(centre, tip);
    this.north.point(centre, onCircle(x, spoke - 0.15, northAngle));
    setLine(this.drops, [place(x, tip.y, -wall), tip, place(x, -wall, tip.z)]);

    let start = centre;
    [currents.a, currents.b, currents.c].forEach((current, i) => {
      const angle = phaseAngle + (i * fullTurn) / 3;
      const end = start.clone().add(onCircle(0, (2 / 3) * current * unitsPerAmpere, angle));
      this.phases[i]!.point(start, end);
      setLine(this.spokes[i]!, [centre, onCircle(x, spoke, angle)]);
      start = end;
    });
  }

  private showCoils({ a, b, c }: ThreePhase): void {
    const largest = Math.hypot(a, b, c) * Math.sqrt(2 / 3);
    [a, b, c].forEach((current, phase) => {
      this.coils.phases[phase]!.emissiveIntensity = 0.7 * (current / Math.max(largest, 0.01)) ** 2;
    });
  }

  private useTextColour(): void {
    const { color } = getComputedStyle(this.stage.canvas);
    this.vector.material.color.set(color);
    for (const line of [this.thread, this.drops]) line.material.color.set(color);
  }

  private buildMotor(): THREE.Group {
    this.coils.phases.forEach((material, i) => {
      material.color.set(phaseColours[i]!);
      material.emissive.set(phaseColours[i]!);
      material.metalness = 0.2;
    });
    const needle = buildNeedle(new THREE.MeshStandardMaterial({ color: firstColour, roughness: 0.5 }), 2.62);
    needle.position.z = front + 0.62;
    this.rotor.add(buildRotor(front + 1.5), needle);
    const motor = new THREE.Group();
    motor.add(buildFrame('#808995'), buildStatorCore(), this.coils.group, this.rotor);
    motor.scale.setScalar(0.85);
    motor.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(place(0, 1, 0), place(0, 0, 1), place(1, 0, 0)));
    motor.position.x = -3.2;
    return motor;
  }

  private buildPlane(): THREE.Group {
    const material = new THREE.MeshBasicMaterial({ color: '#8d949f', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(spoke, 72), material);
    disc.rotation.y = Math.PI / 2;
    this.plane.add(disc);
    return this.plane;
  }
}

const createArrow = (colour: string, thickness: number) => new Arrow(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.55 }), thickness);

const createLine = (colour: string, width: number) => new Line2(new LineGeometry(), new LineMaterial({ color: colour, linewidth: width }));

function setLine(line: Line2, points: readonly THREE.Vector3[]): void {
  line.geometry.dispose();
  line.geometry = new LineGeometry();
  line.geometry.setPositions(points.flatMap(({ x, y, z }) => [x, y, z]));
}

function buildWalls(): THREE.Object3D[] {
  const material = new THREE.MeshBasicMaterial({ color: '#8d949f', transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(length, 2 * wall), material);
  back.position.set(length / 2, 0, -wall);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(length, 2 * wall), material);
  floor.position.set(length / 2, -wall, 0);
  floor.rotation.x = -Math.PI / 2;
  const quarters = [0, 1, 2, 3, 4].map((quarter) => {
    const x = (quarter / 4) * length;
    return rule([place(x, wall, -wall), place(x, -wall, -wall), place(x, -wall, wall)]);
  });
  const zeros = [rule([place(0, 0, -wall), place(length, 0, -wall)]), rule([place(0, -wall, 0), place(length, -wall, 0)])];
  return [back, floor, ...quarters, ...zeros];
}

function rule(points: readonly THREE.Vector3[]): Line2 {
  const line = createLine('#8d949f', 1);
  setLine(line, points);
  return line;
}
