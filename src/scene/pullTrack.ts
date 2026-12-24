import * as THREE from 'three';

const inner = 4.15;
const outer = 5.15;
const middle = (inner + outer) / 2;
const base = -1.2;
const mean = 1.75;
const steps = 360;
const ballRadius = 0.36;
const heightPerAmpere = 0.42;

const low = new THREE.Color('#5f7f9c');
const high = new THREE.Color('#dfe5ea');

// A track around the motor whose height is the magnetic energy of the rotor at that angle, with a ball at the rotor.
export class PullTrack {
  readonly group = new THREE.Group();
  private readonly track: THREE.Mesh;
  private readonly ball: THREE.Mesh;
  private polePairs = 1;
  private depth = 0;

  constructor() {
    this.track = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, side: THREE.DoubleSide }));
    this.track.receiveShadow = true;
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(ballRadius, 40, 24), new THREE.MeshStandardMaterial({ color: '#ff9d00', roughness: 0.35 }));
    this.ball.castShadow = true;
    this.group.add(this.track, this.ball);
  }

  setPull(current: number, polePairs: number): void {
    this.depth = heightPerAmpere * current;
    this.polePairs = polePairs;
    this.track.geometry.dispose();
    this.track.geometry = this.buildGeometry();
  }

  showBall(angle: number): void {
    this.ball.position.copy(this.at(angle, middle)).add(new THREE.Vector3(0, 0, ballRadius));
  }

  at(angle: number, radius: number = outer): THREE.Vector3 {
    return new THREE.Vector3(radius * Math.cos(angle), radius * Math.sin(angle), this.height(angle));
  }

  private height(angle: number): number {
    return mean - this.depth * Math.cos(this.polePairs * angle);
  }

  // Three strips of quads: the top, the outer side and the inner side
  private buildGeometry(): THREE.BufferGeometry {
    const positions: number[] = [];
    const colours: number[] = [];
    const index: number[] = [];
    const corners = [[inner, true], [outer, true], [outer, true], [outer, false], [inner, false], [inner, true]] as const;
    for (let i = 0; i <= steps; i += 1) {
      const angle = (i / steps) * 2 * Math.PI;
      const shade = low.clone().lerp(high, (1 - Math.cos(this.polePairs * angle)) / 2);
      for (const [radius, top] of corners) {
        positions.push(radius * Math.cos(angle), radius * Math.sin(angle), top ? this.height(angle) : base);
        colours.push(shade.r, shade.g, shade.b);
      }
      if (i === steps) continue;
      const row = i * corners.length;
      for (const [from, to] of [[0, 1], [2, 3], [4, 5]] as const) {
        const next = row + corners.length;
        index.push(row + from, row + to, next + from, next + from, row + to, next + to);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }
}
