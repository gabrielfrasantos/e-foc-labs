import * as THREE from 'three';

const radius = 0.85;
const bottom = -4.1;
const glassHeight = 8.4;
const unitsPerVolt = 1;
const colours = ['#d07f1e', '#1d9a72', '#2f7fd6'];

// A glass tube filled with the parts of a voltage, stacked in the order given. The height is the sum.
export class VoltageTube {
  readonly group = new THREE.Group();
  private readonly parts: THREE.Mesh[];
  private readonly middles = colours.map(() => new THREE.Vector3());

  constructor(x: number) {
    this.group.position.x = x;
    const liquid = new THREE.CylinderGeometry(radius, radius, 1, 56);
    this.parts = colours.map((color) => new THREE.Mesh(liquid, new THREE.MeshStandardMaterial({ color, roughness: 0.4 })));
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.09, radius + 0.09, glassHeight, 56, 1, true),
      new THREE.MeshStandardMaterial({ color: '#aeb8c4', transparent: true, opacity: 0.25, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }),
    );
    glass.position.y = bottom + glassHeight / 2;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.4, 0.3, 56), new THREE.MeshStandardMaterial({ color: '#59626e', roughness: 0.6 }));
    foot.position.y = bottom - 0.15;
    foot.receiveShadow = true;
    this.group.add(...this.parts, foot, glass);
  }

  fill(volts: readonly number[]): void {
    let level = bottom;
    this.parts.forEach((part, i) => {
      const height = Math.max(volts[i]!, 0) * unitsPerVolt;
      part.visible = height > 0.01;
      part.scale.y = Math.max(height, 0.01);
      part.position.y = level + height / 2;
      this.middles[i]!.set(this.group.position.x + radius + 0.2, part.position.y, 0);
      level += height;
    });
  }

  // The right edge of one part, for its label
  middle(index: number): THREE.Vector3 {
    return this.middles[index]!.clone();
  }
}
