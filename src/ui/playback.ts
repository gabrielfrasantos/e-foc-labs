export interface PlaybackRange {
  readonly start: number;
  readonly end: number;
  readonly perSecond: number; // units of the range per second of playback
}

export class Playback {
  position: number;
  perSecond: number;
  private frame = 0;
  private previous = 0;

  constructor(private readonly range: PlaybackRange, private readonly onChange: () => void) {
    this.position = range.start;
    this.perSecond = range.perSecond;
  }

  get playing(): boolean {
    return this.frame !== 0;
  }

  get finished(): boolean {
    return this.position >= this.range.end;
  }

  get buttonLabel(): string {
    if (this.playing) return 'Pause';
    return this.finished ? 'Replay' : 'Play';
  }

  toggle(): void {
    if (this.playing) return this.pause();
    if (this.finished) this.position = this.range.start;
    this.previous = performance.now();
    this.frame = requestAnimationFrame(this.advance);
    this.onChange();
  }

  pause(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.onChange();
  }

  seek(position: number): void {
    this.position = position;
    this.pause();
  }

  private readonly advance = (now: number): void => {
    const elapsed = Math.max(now - this.previous, 0) / 1000;
    this.position = Math.min(this.position + elapsed * this.perSecond, this.range.end);
    this.previous = now;
    this.frame = this.finished ? 0 : requestAnimationFrame(this.advance);
    this.onChange();
  };
}
