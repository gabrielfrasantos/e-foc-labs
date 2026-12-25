import * as THREE from 'three';

export interface Ring {
  readonly inner: number;
  readonly outer: number;
  readonly base: number;
  readonly height: (angle: number) => number;
  readonly colour: (angle: number) => THREE.Color;
}

const steps = 720;

// A ring whose top follows a height. Three strips of quads: the top, the outer side and the inner side
export function buildRing({ inner, outer, base, height, colour }: Ring): THREE.BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const corners = [[inner, true], [outer, true], [outer, true], [outer, false], [inner, false], [inner, true]] as const;
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * 2 * Math.PI;
    const shade = colour(angle);
    for (const [radius, top] of corners) {
      positions.push(radius * Math.cos(angle), radius * Math.sin(angle), top ? height(angle) : base);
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
