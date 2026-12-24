import * as THREE from 'three';

const jaw = { width: 0.4, height: 1.05, depth: 0.6 };
const shaftGap = 0.3;
const barHeight = 0.35;

// Two jaws on a post that hold the shaft, with the post standing on the floor
export function buildClamp(z: number, floor: number): THREE.Group {
  const steel = new THREE.MeshStandardMaterial({ color: '#7b8592', metalness: 0.7, roughness: 0.4 });
  const jaws = [-1, 1].map((side) => {
    const part = new THREE.Mesh(new THREE.BoxGeometry(jaw.width, jaw.height, jaw.depth), steel);
    part.position.x = side * (shaftGap + jaw.width / 2);
    return part;
  });
  const barY = -(jaw.height + barHeight) / 2;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2 * (shaftGap + jaw.width), barHeight, jaw.depth), steel);
  bar.position.y = barY;
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, barY - floor, 0.4), steel);
  post.position.y = (floor + barY) / 2;

  const group = new THREE.Group();
  group.add(...jaws, bar, post);
  group.traverse((part) => { part.castShadow = part.receiveShadow = true; });
  group.position.z = z;
  return group;
}
