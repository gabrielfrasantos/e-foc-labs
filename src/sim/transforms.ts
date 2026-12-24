export interface ThreePhase {
  readonly a: number;
  readonly b: number;
  readonly c: number;
}

export interface TwoPhase {
  readonly alpha: number;
  readonly beta: number;
}

export interface RotatingFrame {
  readonly d: number;
  readonly q: number;
}

const sqrt3 = Math.sqrt(3);

export function clarke({ a, b, c }: ThreePhase): TwoPhase {
  return { alpha: (2 / 3) * (a - (b + c) / 2), beta: (b - c) / sqrt3 };
}

export function inverseClarke({ alpha, beta }: TwoPhase): ThreePhase {
  const betaPart = (sqrt3 / 2) * beta;
  return { a: alpha, b: -alpha / 2 + betaPart, c: -alpha / 2 - betaPart };
}

export function park({ alpha, beta }: TwoPhase, electricalAngle: number): RotatingFrame {
  const cos = Math.cos(electricalAngle);
  const sin = Math.sin(electricalAngle);
  return { d: alpha * cos + beta * sin, q: -alpha * sin + beta * cos };
}

export function inversePark({ d, q }: RotatingFrame, electricalAngle: number): TwoPhase {
  const cos = Math.cos(electricalAngle);
  const sin = Math.sin(electricalAngle);
  return { alpha: d * cos - q * sin, beta: d * sin + q * cos };
}
