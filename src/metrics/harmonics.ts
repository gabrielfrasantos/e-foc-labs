export interface AnglePoint {
  readonly angle: number; // rad, electrical, evenly spaced over whole turns
  readonly value: number;
}

// The amplitude of each multiple of the electrical frequency, from the first to `highest`
export function measureHarmonics(points: readonly AnglePoint[], highest: number): number[] {
  return Array.from({ length: highest }, (_, i) => {
    const order = i + 1;
    let [cos, sin] = [0, 0];
    for (const { angle, value } of points) {
      cos += value * Math.cos(order * angle);
      sin += value * Math.sin(order * angle);
    }
    return (2 * Math.hypot(cos, sin)) / points.length;
  });
}
