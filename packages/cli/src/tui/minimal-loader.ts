import { truncateToWidth, type Component } from "@earendil-works/pi-tui";
import { detectColorDepth, type ColorDepth } from "./color.js";

const ESC = "\x1b[";
const DOT = "•";
const CYCLE_MS = 1200;
const FRAME_MS = 60;
// Dim and bright ends of the wave, in slate: #475569 → #e2e8f0.
const FROM = [71, 85, 105] as const;
const TO = [226, 232, 240] as const;

/**
 * Brightness of each of the three dots at `phase` ∈ [0, 1). A raised cosine,
 * offset by a third of a cycle per dot and squared to sharpen the peak, so a
 * soft glow travels left → right through the dots.
 */
export function dotIntensities(phase: number): [number, number, number] {
  const at = (i: number) => {
    const v = 0.5 + 0.5 * Math.cos(2 * Math.PI * (phase - i / 3));
    return v * v;
  };
  return [at(0), at(1), at(2)];
}

function paintDot(intensity: number, depth: ColorDepth): string {
  if (depth === "truecolor") {
    const [r, g, b] = FROM.map((from, i) => Math.round(from + (TO[i]! - from) * intensity));
    return `${ESC}38;2;${r};${g};${b}m${DOT}`;
  }
  if (depth === "256") {
    return `${ESC}38;5;${240 + Math.round(intensity * 13)}m${DOT}`;
  }
  if (intensity < 0.33) return `${ESC}2m${DOT}${ESC}22m`;
  if (intensity < 0.66) return DOT;
  return `${ESC}1m${DOT}${ESC}22m`;
}

export interface LoaderOptions {
  /** Clock, injectable for tests. Defaults to `Date.now`. */
  now?: () => number;
  /** Environment used for color detection. Defaults to `process.env`. */
  env?: NodeJS.ProcessEnv;
}

/**
 * Working indicator: three dots with a soft glow travelling through them,
 * followed by the status message.
 *
 *   •••  Thinking
 *
 * The dots never change shape; only their brightness moves. The frame is
 * computed from elapsed time (not a frame counter), so timer jitter doesn't
 * make the motion stutter. Renders zero lines when idle. With color off it
 * draws a static row and runs no timer.
 */
export class MinimalLoader implements Component {
  private message = "";
  private startedAt = 0;
  private intervalId: NodeJS.Timeout | null = null;
  private readonly now: () => number;
  private readonly env: NodeJS.ProcessEnv | undefined;

  constructor(
    private readonly messageColor: (s: string) => string,
    private readonly onTick: () => void,
    opts: LoaderOptions = {},
  ) {
    this.now = opts.now ?? Date.now;
    this.env = opts.env;
  }

  setMessage(message: string): void {
    const wasIdle = this.message === "";
    this.message = message;
    if (message === "") {
      this.stopAnimation();
    } else if (wasIdle) {
      this.startedAt = this.now();
      if (this.depth() !== "none") this.startAnimation();
    }
    this.onTick();
  }

  stop(): void {
    this.stopAnimation();
    this.message = "";
  }

  invalidate(): void {}

  render(width: number): string[] {
    if (this.message === "") return [];
    const depth = this.depth();
    let dots: string;
    if (depth === "none") {
      this.stopAnimation();
      dots = DOT.repeat(3);
    } else {
      const phase = ((this.now() - this.startedAt) % CYCLE_MS) / CYCLE_MS;
      dots = dotIntensities(phase).map((v) => paintDot(v, depth)).join("") + `${ESC}39m`;
    }
    const text = depth === "none" ? this.message : this.messageColor(this.message);
    return [truncateToWidth(`  ${dots} ${text}`, width)];
  }

  private depth(): ColorDepth {
    return detectColorDepth(this.env ?? process.env);
  }

  private startAnimation(): void {
    this.stopAnimation();
    this.intervalId = setInterval(() => this.onTick(), FRAME_MS);
  }

  private stopAnimation(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}
