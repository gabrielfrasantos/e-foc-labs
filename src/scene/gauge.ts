import * as THREE from 'three';

const radius = 1.45;
const sweep = (2 * Math.PI) / 3; // from the zero at the top to full scale
const marks = 10;

// A round dial with its zero at the top. Positive values turn the pointer clockwise.
export class Gauge {
  readonly group = new THREE.Group();
  private readonly pointer = new THREE.Group();

  constructor(private readonly fullScale: number) {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.14, radius + 0.14, 0.24, 64), new THREE.MeshStandardMaterial({ color: '#2b3038', metalness: 0.4, roughness: 0.5 }));
    const face = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.28, 64), new THREE.MeshStandardMaterial({ color: '#f4f5f6', roughness: 0.8 }));
    for (const disc of [rim, face]) disc.rotation.x = Math.PI / 2;
    const red = new THREE.MeshStandardMaterial({ color: '#c1121f', roughness: 0.5 });
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.45, 0.05), red);
    hand.position.y = 0.45;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 32), red);
    hub.rotation.x = Math.PI / 2;
    this.pointer.add(hand, hub);
    this.pointer.position.z = 0.21;
    this.group.add(rim, face, ...buildMarks(), this.pointer);
  }

  show(value: number): void {
    this.pointer.rotation.z = -sweep * Math.min(Math.max(value / this.fullScale, -1), 1);
  }
}

function buildMarks(): THREE.Mesh[] {
  const ink = new THREE.MeshBasicMaterial({ color: '#23272e' });
  return Array.from({ length: 2 * marks + 1 }, (_, i) => {
    const step = i - marks;
    const long = step % 5 === 0;
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(step === 0 ? 0.09 : 0.05, long ? 0.3 : 0.17), ink);
    const angle = Math.PI / 2 - (step / marks) * sweep;
    mark.position.set((radius - 0.22) * Math.cos(angle), (radius - 0.22) * Math.sin(angle), 0.15);
    mark.rotation.z = angle - Math.PI / 2;
    return mark;
  });
}
