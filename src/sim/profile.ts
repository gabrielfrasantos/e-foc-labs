export interface ProfileLimits {
  readonly speed: number; // rad/s
  readonly acceleration: number; // rad/s², also for braking
}

export interface Reference {
  readonly angle: number; // rad
  readonly speed: number; // rad/s
  readonly acceleration: number; // rad/s²
}

// e-foc's trapezoid of speed, from rest to rest. A short move never reaches the full speed.
export function planMove(distance: number, limits: ProfileLimits): { readonly duration: number; at(seconds: number): Reference } {
  const { acceleration } = limits;
  const peak = Math.min(limits.speed, Math.sqrt(distance * acceleration));
  const ramp = peak / acceleration;
  const cruise = (distance - peak * ramp) / peak;
  const duration = 2 * ramp + cruise;
  const at = (seconds: number): Reference => {
    if (seconds >= duration) return { angle: distance, speed: 0, acceleration: 0 };
    if (seconds < ramp) return { angle: (acceleration * seconds ** 2) / 2, speed: acceleration * seconds, acceleration };
    const left = duration - seconds;
    if (left < ramp) return { angle: distance - (acceleration * left ** 2) / 2, speed: acceleration * left, acceleration: -acceleration };
    return { angle: (peak * ramp) / 2 + peak * (seconds - ramp), speed: peak, acceleration: 0 };
  };
  return { duration, at };
}
