import * as THREE from 'three';

// One scene unit is 1 cm. The frame is NEMA 23; 12 slots and 8 magnets suit a motor with four pole pairs.
export const slots = 12;
const magnets = 8;
export const stackDepth = 3;
export const front = stackDepth / 2;
export const frameSize = 5.7;
export const shaftRadius = 0.3;
const boreRadius = 1.5;
const yokeRadius = 2.2;
const frameBore = 2.6;

const steel = new THREE.MeshStandardMaterial({ color: '#aeb4bb', metalness: 0.85, roughness: 0.38 });
const lamination = new THREE.MeshStandardMaterial({ color: '#8d949d', metalness: 0.7, roughness: 0.5 });
const north = new THREE.MeshStandardMaterial({ color: '#c1121f', metalness: 0.15, roughness: 0.4 });
const south = new THREE.MeshStandardMaterial({ color: '#1260ad', metalness: 0.15, roughness: 0.4 });
const tickMark = new THREE.MeshBasicMaterial({ color: '#e6e8eb' });

function extrude(shape: THREE.Shape, depth: number, material: THREE.Material, bevel = 0): THREE.Mesh {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 48 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function sector(inner: number, outer: number, centre: number, span: number): THREE.Shape {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outer, centre - span / 2, centre + span / 2, false);
  shape.absarc(0, 0, inner, centre + span / 2, centre - span / 2, true);
  shape.closePath();
  return shape;
}

function roundedRectangle<T extends THREE.Path>(path: T, width: number, height: number, radius: number): T {
  const [x, y] = [width / 2, height / 2];
  path.moveTo(-x + radius, -y);
  path.lineTo(x - radius, -y);
  path.absarc(x - radius, -y + radius, radius, -Math.PI / 2, 0, false);
  path.lineTo(x, y - radius);
  path.absarc(x - radius, y - radius, radius, 0, Math.PI / 2, false);
  path.lineTo(-x + radius, y);
  path.absarc(-x + radius, y - radius, radius, Math.PI / 2, Math.PI, false);
  path.lineTo(-x, -y + radius);
  path.absarc(-x + radius, -y + radius, radius, Math.PI, 1.5 * Math.PI, false);
  return path;
}

function ringWithHole(shape: THREE.Shape, holeRadius: number): THREE.Shape {
  const hole = new THREE.Path();
  hole.absarc(0, 0, holeRadius, 0, 2 * Math.PI, true);
  shape.holes.push(hole);
  return shape;
}

export function buildFrame(colour = '#23272e'): THREE.Group {
  const frame = new THREE.MeshStandardMaterial({ color: colour, metalness: 0.5, roughness: 0.42 });
  const group = new THREE.Group();
  const shell = extrude(ringWithHole(roundedRectangle(new THREE.Shape(), frameSize, frameSize, 0.7), frameBore), stackDepth + 0.6, frame, 0.05);
  shell.position.z = -front - 0.65;
  const back = extrude(roundedRectangle(new THREE.Shape(), frameSize, frameSize, 0.7), 0.4, frame, 0.05);
  back.position.z = -front - 1.05;
  group.add(shell, back, buildDial());
  return group;
}

function buildDial(): THREE.Group {
  const dial = new THREE.Group();
  for (let i = 0; i < 72; i += 1) {
    const long = i % 6 === 0;
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(long ? 0.17 : 0.09, long ? 0.035 : 0.02), tickMark);
    const angle = (i / 72) * 2 * Math.PI;
    tick.position.set(2.72 * Math.cos(angle), 2.72 * Math.sin(angle), front + 0.02);
    tick.rotation.z = angle;
    dial.add(tick);
  }
  return dial;
}

export function buildStatorCore(): THREE.Group {
  const group = new THREE.Group();
  const outline = new THREE.Shape();
  outline.absarc(0, 0, frameBore, 0, 2 * Math.PI, false);
  group.add(extrude(ringWithHole(outline, yokeRadius), stackDepth, lamination));
  for (let slot = 0; slot < slots; slot += 1) {
    const angle = (slot / slots) * 2 * Math.PI;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(yokeRadius - boreRadius, 0.36, stackDepth), lamination);
    tooth.position.set(((yokeRadius + boreRadius + 0.1) / 2) * Math.cos(angle), ((yokeRadius + boreRadius + 0.1) / 2) * Math.sin(angle), front);
    tooth.rotation.z = angle;
    group.add(tooth, extrude(sector(boreRadius, boreRadius + 0.12, angle, 0.42), stackDepth, lamination));
  }
  group.position.z = -front;
  return group;
}

// Slot k carries phase k mod 3: with four pole pairs, 30° between slots is 120° electrical.
export function buildCoils(): { group: THREE.Group; phases: THREE.MeshStandardMaterial[] } {
  const group = new THREE.Group();
  const phases = [0, 1, 2].map(() => new THREE.MeshStandardMaterial({ color: '#9c5a34', metalness: 0.55, roughness: 0.42, emissive: '#ff5a14', emissiveIntensity: 0 }));
  const shape = roundedRectangle(new THREE.Shape(), 0.86, stackDepth + 0.8, 0.3);
  shape.holes.push(roundedRectangle(new THREE.Path(), 0.4, stackDepth + 0.1, 0.05));
  for (let slot = 0; slot < slots; slot += 1) {
    const coil = extrude(shape, 0.42, phases[slot % 3]!, 0.05);
    coil.position.x = boreRadius + 0.18;
    coil.rotation.set(Math.PI / 2, Math.PI / 2, 0);
    const holder = new THREE.Group();
    holder.rotation.z = (slot / slots) * 2 * Math.PI;
    holder.add(coil);
    group.add(holder);
  }
  return { group, phases };
}

export function buildRotor(shaftFront: number): THREE.Group {
  const group = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, stackDepth, 64), lamination);
  core.rotation.x = Math.PI / 2;
  const shaftBack = -front - 0.5;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(shaftRadius, shaftRadius, shaftFront - shaftBack, 40), steel);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = (shaftFront + shaftBack) / 2;
  shaft.castShadow = true;
  group.add(core, shaft);
  for (let i = 0; i < magnets; i += 1) {
    const magnet = extrude(sector(1.13, 1.42, (i / magnets) * 2 * Math.PI, 0.7), stackDepth, i % 2 === 0 ? north : south);
    magnet.position.z = -front;
    group.add(magnet);
  }
  return group;
}

export function buildNeedle(material: THREE.Material, length: number): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.5, 0.16, 2 * Math.PI - 0.16, false);
  shape.lineTo(length, 0);
  shape.closePath();
  return extrude(ringWithHole(shape, shaftRadius), 0.07, material);
}
