import * as THREE from 'three';
import { shaftRadius } from './motorParts';

export interface WheelSize {
  readonly inner: number;
  readonly outer: number;
  readonly thickness: number;
}

const steel = new THREE.MeshStandardMaterial({ color: '#a4abb4', metalness: 0.75, roughness: 0.35 });
const saffron = new THREE.MeshStandardMaterial({ color: '#ff9d00', roughness: 0.5 });

export function solid(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// Four spokes, one of them coloured
export function buildWheel(wheel: WheelSize, depth: number): THREE.Object3D[] {
  const outline = new THREE.Shape().absarc(0, 0, wheel.outer, 0, 2 * Math.PI, false);
  outline.holes.push(new THREE.Path().absarc(0, 0, wheel.inner, 0, 2 * Math.PI, true));
  const rim = solid(new THREE.ExtrudeGeometry(outline, { depth: wheel.thickness, bevelEnabled: false, curveSegments: 64 }), steel, 0, 0, depth - wheel.thickness / 2);
  const hub = solid(new THREE.CylinderGeometry(shaftRadius + 0.25, shaftRadius + 0.25, wheel.thickness, 40), steel, 0, 0, depth);
  hub.rotation.x = Math.PI / 2;
  const spokes = [0, 1, 2, 3].map((quarter) => {
    const angle = (quarter * Math.PI) / 2;
    const middle = (wheel.inner + shaftRadius) / 2;
    const spoke = solid(new THREE.BoxGeometry(wheel.inner - shaftRadius, 0.26, 0.3), quarter === 0 ? saffron : steel, middle * Math.cos(angle), middle * Math.sin(angle), depth);
    spoke.rotation.z = angle;
    return spoke;
  });
  const mark = solid(new THREE.BoxGeometry(wheel.outer - wheel.inner, 0.3, 0.04), saffron, (wheel.inner + wheel.outer) / 2, 0, depth + wheel.thickness / 2);
  return [rim, hub, ...spokes, mark];
}
