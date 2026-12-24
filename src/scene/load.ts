import * as THREE from 'three';
import { shaftRadius } from './motorParts';

const gravity = 9.81; // m/s²
const steelDensity = 7.85; // g/cm³
const metresPerUnit = 0.01;
const cordStart = -0.25;

export const loadMassGrams = (torque: number) => (1000 * torque) / (gravity * shaftRadius * metresPerUnit);

// A steel weight, to scale, on a cord wound around the shaft. It turns torque into something that hangs.
export class Load {
  readonly group = new THREE.Group();
  readonly anchor = new THREE.Vector3();
  private readonly weight: THREE.Mesh;
  private readonly cord: THREE.Mesh;
  private height = 0;

  constructor(private readonly benchTop: number, private readonly depth: number) {
    const steel = new THREE.MeshStandardMaterial({ color: '#c3a13f', metalness: 0.8, roughness: 0.32 });
    const cotton = new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.9 });
    this.weight = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 56), steel);
    this.weight.castShadow = true;
    this.weight.receiveShadow = true;
    this.cord = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 10), cotton);
    this.cord.castShadow = true;
    this.group.add(this.weight, this.cord, this.buildWinding(cotton));
  }

  setTorque(torque: number): void {
    const volume = loadMassGrams(torque) / steelDensity;
    const radius = Math.cbrt(volume / (1.6 * Math.PI));
    this.height = 1.6 * radius;
    this.weight.scale.set(radius, this.height, radius);
  }

  // `turned` is the angle the shaft has wound up since the weight was hooked on
  show(turned: number, hooked: boolean): void {
    const bottom = this.benchTop + (hooked ? turned * shaftRadius : 0);
    const top = bottom + this.height;
    this.weight.position.set(shaftRadius, bottom + this.height / 2, this.depth);
    const cordLow = hooked ? top : top + 0.9;
    this.cord.scale.y = cordStart - cordLow;
    this.cord.position.set(shaftRadius, (cordStart + cordLow) / 2, this.depth);
    this.anchor.copy(this.weight.position);
  }

  private buildWinding(material: THREE.Material): THREE.Group {
    const winding = new THREE.Group();
    for (let turn = 0; turn < 9; turn += 1) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(shaftRadius + 0.02, 0.035, 8, 32), material);
      loop.position.z = this.depth - 0.28 + turn * 0.07;
      winding.add(loop);
    }
    return winding;
  }
}
