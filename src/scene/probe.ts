import * as THREE from 'three';

const leaning = new THREE.Vector3(0.45, 1, -0.3).normalize();
const bodyLength = 1.9;

// A scope probe with its tip on a point of the board, and a cable to the back
export class Probe {
  readonly group = new THREE.Group();
  private readonly cable: THREE.Mesh;
  private readonly body = new THREE.Group();

  constructor(material: THREE.Material, private readonly cableEnd: THREE.Vector3) {
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 20), new THREE.MeshStandardMaterial({ color: '#d7dbe0', metalness: 0.8, roughness: 0.3 }));
    tip.rotation.x = Math.PI;
    tip.position.y = 0.25;
    const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, bodyLength - 0.7, 8, 20), material);
    handle.position.y = 0.4 + bodyLength / 2;
    this.body.add(tip, handle);
    this.body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), leaning);
    this.cable = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.group.add(this.body, this.cable);
    this.group.traverse((part) => { part.castShadow = true; });
  }

  touch(point: THREE.Vector3): void {
    this.body.position.copy(point);
    const top = point.clone().addScaledVector(leaning, bodyLength + 0.35);
    const middle = top.clone().lerp(this.cableEnd, 0.5).add(new THREE.Vector3(0, 1.1, 0));
    this.cable.geometry.dispose();
    this.cable.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([top, top.clone().addScaledVector(leaning, 0.4), middle, this.cableEnd]), 48, 0.06, 10);
  }
}
