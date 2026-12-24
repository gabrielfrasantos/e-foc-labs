const smooth = (t: number) => t * t * (3 - 2 * t);

// Calls `step` with 0 to 1. A new start cancels the one before.
export class Tween {
  private frame = 0;

  start(durationMs: number, step: (progress: number) => void): void {
    cancelAnimationFrame(this.frame);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return step(1);
    const begin = performance.now();
    const advance = (now: number) => {
      const progress = Math.min(Math.max(now - begin, 0) / durationMs, 1);
      step(smooth(progress));
      if (progress < 1) this.frame = requestAnimationFrame(advance);
    };
    this.frame = requestAnimationFrame(advance);
  }
}
