import * as THREE from 'three';

const up = new THREE.Vector3(0, 1, 0);
const headLength = 0.42;

export class Arrow {
  readonly group = new THREE.Group();
  private readonly shaft: THREE.Mesh;
  private readonly head: THREE.Mesh;

  constructor(readonly material: THREE.MeshStandardMaterial, thickness: number) {
    this.shaft = new THREE.Mesh(new THREE.CylinderGeometry(thickness, thickness, 1, 16), material);
    this.head = new THREE.Mesh(new THREE.ConeGeometry(2.6 * thickness, 1, 20), material);
    this.group.add(this.shaft, this.head);
  }

  point(from: THREE.Vector3, to: THREE.Vector3): void {
    const along = to.clone().sub(from);
    const length = along.length();
    this.group.visible = length > 0.02;
    if (!this.group.visible) return;
    const head = Math.min(headLength, length / 2);
    this.group.position.copy(from);
    this.group.quaternion.setFromUnitVectors(up, along.divideScalar(length));
    this.shaft.scale.y = length - head;
    this.shaft.position.y = (length - head) / 2;
    this.head.scale.y = head;
    this.head.position.y = length - head / 2;
  }
}
