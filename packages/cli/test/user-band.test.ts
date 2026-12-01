import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { visibleWidth } from "@earendil-works/pi-tui";
import { renderUserBand } from "../src/tui/user-band.js";
import { Transcript } from "../src/tui/transcript.js";

const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const TRUE = { COLORTERM: "truecolor" };

describe("renderUserBand", () => {
  it("pads a truecolor dark band to the full width", () => {
    const rows = renderUserBand("hello", 40, TRUE);
    expect(rows).toHaveLength(1);
    expect(strip(rows[0]!)).toBe(" › hello" + " ".repeat(32));
    expect(rows[0]).toContain("\x1b[48;2;42;46;53m");
    expect(visibleWidth(rows[0]!)).toBe(40);
  });

  it("uses the light band when COLORFGBG reports a light background", () => {
    const rows = renderUserBand("hello", 40, { ...TRUE, COLORFGBG: "0;15" });
    expect(rows[0]).toContain("\x1b[48;2;236;238;241m");
  });

  it("uses the 256-color grey on 256-color terminals", () => {
    const rows = renderUserBand("hello", 40, { TERM: "xterm-256color" });
    expect(rows[0]).toContain("\x1b[48;5;236m");
    expect(visibleWidth(rows[0]!)).toBe(40);
  });

  it("never emits a full reset inside the band (it would drop the background)", () => {
    const rows = renderUserBand("hello", 40, TRUE);
    const inner = rows[0]!.slice(0, rows[0]!.lastIndexOf("\x1b[49m"));
    expect(inner).not.toContain("\x1b[0m");
  });

  it("falls back to a plain bar with color off", () => {
    expect(renderUserBand("hello", 40, { NO_COLOR: "1" })).toEqual(["│ hello"]);
  });

  it("falls back to a dim bar on 16-color terminals", () => {
    const rows = renderUserBand("hello", 40, { TERM: "xterm" });
    expect(strip(rows[0]!)).toBe("│ hello");
    expect(rows[0]).not.toContain("\x1b[48");
  });

  it("wraps inside the band with a hanging indent", () => {
    const rows = renderUserBand("the quick brown fox jumps over", 20, TRUE);
    expect(rows.length).toBeGreaterThan(1);
    for (const r of rows) expect(visibleWidth(r)).toBe(20);
    expect(strip(rows[1]!).startsWith("   ")).toBe(true);
  });

  it("keeps wide characters inside the width", () => {
    for (const r of renderUserBand("漢字漢字漢字漢字", 12, TRUE)) {
      expect(visibleWidth(r)).toBeLessThanOrEqual(12);
    }
  });

  it("survives very narrow terminals", () => {
    for (const env of [TRUE, { NO_COLOR: "1" }]) {
      for (const r of renderUserBand("hello world", 6, env)) {
        expect(visibleWidth(r)).toBeLessThanOrEqual(6);
      }
    }
  });

  it("keeps blank lines of multi-line input as band rows", () => {
    const rows = renderUserBand("a\n\nb", 20, TRUE);
    expect(rows.map(strip)).toEqual([" › a".padEnd(20), " ".repeat(20), "   b".padEnd(20)]);
  });
});

describe("Transcript user blocks", () => {
  const orig = process.env["COLORTERM"];
  beforeEach(() => {
    process.env["COLORTERM"] = "truecolor";
  });
  afterEach(() => {
    if (orig === undefined) delete process.env["COLORTERM"];
    else process.env["COLORTERM"] = orig;
  });

  it("separates the band from surrounding blocks with blank lines", () => {
    const t = new Transcript();
    t.appendToAssistant("first reply");
    t.endAssistant();
    t.pushUser("hi");
    t.appendToAssistant("second reply");
    const lines = t.render(30).map(strip);
    const band = lines.findIndex((l) => l.startsWith(" › hi"));
    expect(band).toBeGreaterThan(0);
    expect(lines[band - 1]).toBe("");
    expect(lines[band + 1]).toBe("");
    expect(lines.join("\n")).not.toContain("» ");
  });

  it("does not open with a blank line when the user speaks first", () => {
    const t = new Transcript();
    t.pushUser("hi");
    expect(strip(t.render(30)[0]!)).toMatch(/^ › hi/);
  });
});
