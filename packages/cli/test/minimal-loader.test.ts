import { afterEach, describe, expect, it, vi } from "vitest";
import { visibleWidth } from "@earendil-works/pi-tui";
import { MinimalLoader, dotIntensities } from "../src/tui/minimal-loader.js";

const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const plain = (s: string) => s;

describe("dotIntensities", () => {
  it("stays within [0, 1]", () => {
    for (let p = 0; p < 1; p += 0.05) {
      for (const v of dotIntensities(p)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });

  it("moves the brightness peak left to right over a cycle", () => {
    const peak = (p: number) => {
      const d = dotIntensities(p);
      return d.indexOf(Math.max(...d));
    };
    expect(dotIntensities(0)[0]).toBeCloseTo(1);
    expect(dotIntensities(1 / 3)[1]).toBeCloseTo(1);
    expect(dotIntensities(2 / 3)[2]).toBeCloseTo(1);
    expect([peak(0), peak(1 / 3), peak(2 / 3)]).toEqual([0, 1, 2]);
  });
});

describe("MinimalLoader", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders nothing while idle", () => {
    const loader = new MinimalLoader(plain, () => {}, { env: { COLORTERM: "truecolor" } });
    expect(loader.render(80)).toEqual([]);
  });

  it("keeps the dots' shape while their colors change over time", () => {
    vi.useFakeTimers();
    let t = 0;
    const loader = new MinimalLoader(plain, () => {}, { now: () => t, env: { COLORTERM: "truecolor" } });
    loader.setMessage("Thinking");
    const a = loader.render(80)[0]!;
    t = 400;
    const b = loader.render(80)[0]!;
    expect(strip(a)).toBe("  ••• Thinking");
    expect(strip(b)).toBe("  ••• Thinking");
    expect(a).not.toBe(b);
    expect(a).toContain("\x1b[38;2;");
    loader.stop();
  });

  it("uses the grey ramp on 256-color terminals", () => {
    const loader = new MinimalLoader(plain, () => {}, { now: () => 0, env: { TERM: "xterm-256color" } });
    loader.setMessage("Thinking");
    expect(loader.render(80)[0]).toMatch(/\x1b\[38;5;2(4\d|5[0-5])m/);
    loader.stop();
  });

  it("animates by re-rendering on a timer", () => {
    vi.useFakeTimers();
    const onTick = vi.fn();
    const loader = new MinimalLoader(plain, onTick, { env: { COLORTERM: "truecolor" } });
    loader.setMessage("Thinking");
    onTick.mockClear();
    vi.advanceTimersByTime(600);
    expect(onTick.mock.calls.length).toBeGreaterThanOrEqual(8);
    loader.stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is static with no timer when color is off", () => {
    vi.useFakeTimers();
    const loader = new MinimalLoader(plain, () => {}, { env: { NO_COLOR: "1" } });
    loader.setMessage("Thinking");
    expect(loader.render(80)).toEqual(["  ••• Thinking"]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("truncates long messages to the width", () => {
    const loader = new MinimalLoader(plain, () => {}, { now: () => 0, env: { COLORTERM: "truecolor" } });
    loader.setMessage("Reading packages/core/src/agent-factory.ts and three other files");
    expect(visibleWidth(loader.render(20)[0]!)).toBeLessThanOrEqual(20);
    loader.stop();
  });

  it("stops animating when switched back to idle", () => {
    vi.useFakeTimers();
    const loader = new MinimalLoader(plain, () => {}, { env: { COLORTERM: "truecolor" } });
    loader.setMessage("Thinking");
    loader.setMessage("");
    expect(vi.getTimerCount()).toBe(0);
    expect(loader.render(80)).toEqual([]);
  });
});
