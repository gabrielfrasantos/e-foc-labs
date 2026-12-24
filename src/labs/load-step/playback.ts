import { chartEndMs, chartStartMs } from '../../ui/chart';

export class Playback {
  timeMs = chartStartMs;
  slowdown = 40;
  private frame = 0;
  private previous = 0;

  constructor(private readonly onChange: () => void) {}

  get playing(): boolean {
    return this.frame !== 0;
  }

  get finished(): boolean {
    return this.timeMs >= chartEndMs;
  }

  toggle(): void {
    if (this.playing) return this.pause();
    if (this.finished) this.timeMs = chartStartMs;
    this.previous = performance.now();
    this.frame = requestAnimationFrame(this.advance);
    this.onChange();
  }

  pause(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.onChange();
  }

  seek(timeMs: number): void {
    this.timeMs = timeMs;
    this.pause();
  }

  private readonly advance = (now: number): void => {
    this.timeMs = Math.min(this.timeMs + Math.max(now - this.previous, 0) / this.slowdown, chartEndMs);
    this.previous = now;
    this.frame = this.finished ? 0 : requestAnimationFrame(this.advance);
    this.onChange();
  };
}
