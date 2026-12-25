import * as THREE from 'three';

export const radius = 0.85;
export const bottom = -4.1;
const glassHeight = 8.4;

// A glass tube filled with coloured layers, stacked in the order given. One unit of a value is one unit high.
export class GlassTube {
  readonly group = new THREE.Group();
  private readonly parts: THREE.Mesh[];
  private readonly middles: THREE.Vector3[];

  constructor(x: number, colours: readonly string[]) {
    this.group.position.x = x;
    this.middles = colours.map(() => new THREE.Vector3());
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

  fill(values: readonly number[]): void {
    let level = bottom;
    this.parts.forEach((part, i) => {
      const height = Math.min(Math.max(values[i]!, 0), bottom + glassHeight - level);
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

// A green ring around the tube at one level
export function buildLevelRing(level: number): THREE.Mesh {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.24, 0.05, 12, 64), new THREE.MeshBasicMaterial({ color: '#2f9a55' }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = bottom + level;
  return ring;
}
