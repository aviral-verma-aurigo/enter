import { truncateToWidth, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { detectColorDepth, isLightBackground } from "./color.js";

const ESC = "\x1b[";
const FG_RESET = `${ESC}39m`;
const BG_RESET = `${ESC}49m`;
const DIM = `${ESC}2m`;
const DIM_RESET = `${ESC}22m`;

const FIRST_PREFIX = " › ";
const NEXT_PREFIX = "   ";
const BAR_PREFIX = "│ ";

interface BandColors {
  bg: string;
  accent: string;
}

/**
 * Background + accent escapes for the band, or null when the terminal can't
 * draw a soft grey (16 colors) or styling is off. Dark band ≈ #2a2e35, light
 * band ≈ #eceef1; the accent is slate, darkened on light backgrounds.
 */
function bandColors(env: NodeJS.ProcessEnv): BandColors | null {
  const depth = detectColorDepth(env);
  const light = isLightBackground(env);
  if (depth === "truecolor") {
    return light
      ? { bg: `${ESC}48;2;236;238;241m`, accent: `${ESC}38;2;100;116;139m` }
      : { bg: `${ESC}48;2;42;46;53m`, accent: `${ESC}38;2;148;163;184m` };
  }
  if (depth === "256") {
    return light
      ? { bg: `${ESC}48;5;254m`, accent: `${ESC}38;5;67m` }
      : { bg: `${ESC}48;5;236m`, accent: `${ESC}38;5;110m` };
  }
  return null;
}

/** Word-wrap plain user text to `width` columns, keeping blank lines. */
function wrapPlain(text: string, width: number): string[] {
  const rows: string[] = [];
  for (const line of text.split("\n")) {
    if (line.trim() === "") {
      rows.push("");
      continue;
    }
    rows.push(...wrapTextWithAnsi(line, Math.max(1, width)));
  }
  return rows.length > 0 ? rows : [""];
}

/**
 * Render a user message as a full-width background band:
 *
 *    › how does the delegate find the API key?        ← every row padded to width
 *      continuation rows hang under the text
 *
 * Falls back to a `│ ` bar (dim on 16-color terminals, plain with color off).
 * Every returned row is at most `width` visible columns — the TUI throws on
 * anything wider. Only raw fg/bg resets are used inside the band: a full
 * reset (`ESC[0m`) would drop the background mid-row.
 */
export function renderUserBand(text: string, width: number, env: NodeJS.ProcessEnv = process.env): string[] {
  const colors = bandColors(env);

  if (!colors) {
    const dim = detectColorDepth(env) === "16";
    return wrapPlain(text, width - BAR_PREFIX.length).map((seg) => {
      const row = truncateToWidth(BAR_PREFIX + seg, width, "");
      return dim ? `${DIM}${row}${DIM_RESET}` : row;
    });
  }

  return wrapPlain(text, width - FIRST_PREFIX.length).map((seg, i) => {
    const prefix = i === 0 ? `${colors.accent}${FIRST_PREFIX}${FG_RESET}` : NEXT_PREFIX;
    let row = truncateToWidth(prefix + seg, width, "");
    const pad = width - visibleWidth(row);
    if (pad > 0) row += " ".repeat(pad);
    return `${colors.bg}${row}${BG_RESET}`;
  });
}
