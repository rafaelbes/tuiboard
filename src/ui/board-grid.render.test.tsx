/**
 * The board wraps its columns into rows when they don't fit across, so every
 * column is on screen at once, in board order.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testRender } from "@opentui/solid";

import { createTuiStore } from "~/store/index";
import { BoardView } from "~/ui/BoardView";

const NAMES = ["Inbox", "Next", "Doing", "Waiting", "Later"];

const renders: Array<{ renderer: { destroy: () => void } }> = [];
const stores: Array<{ dispose: () => unknown }> = [];
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tb-grid-"));
});
afterEach(() => {
  for (const r of renders.splice(0)) r.renderer.destroy();
  for (const s of stores.splice(0)) s.dispose();
  rmSync(dir, { recursive: true, force: true });
});

function store() {
  const path = join(dir, "a.md");
  writeFileSync(path, NAMES.map((n) => `## ${n}\n\n- [ ] task in ${n}\n`).join("\n"));
  const s = createTuiStore({
    config: {
      root: dir, loaded: false, boards: [{ path }], assignees: [], doneColumn: "Done", archiveColumn: "Archive",
      resumeTerminal: "auto", resumeShell: "auto", statusIndicators: "symbols", copyResumeCommand: "x",
      zones: { planner: "off", agenda: "off", agents: "off" }, updateCheck: true,
    } as any,
  });
  stores.push(s);
  s.setActiveZone("board");
  return s;
}

async function frame(width: number, height = 24) {
  const s = store();
  const t = await testRender(
    () => <box style={{ width: "100%", height: "100%" }}><BoardView store={s} board={s.state.boards[0]!.board} /></box>,
    { width, height },
  );
  renders.push(t as any);
  // Mount, measure (setTimeout 0), then lay out again at the measured width.
  await t.renderOnce();
  await new Promise((r) => setTimeout(r, 5));
  await t.renderOnce(); await t.renderOnce();
  return t.captureCharFrame().split("\n");
}

/** Screen line each column title sits on, in board order. */
const titleLines = (lines: string[]) => NAMES.map((n) => lines.findIndex((l) => l.includes(`┤ ${n} `)));

describe("board grid on screen", () => {
  it("one row when every column fits, full height, tasks shown", async () => {
    const lines = await frame(5 * 43);
    const at = titleLines(lines);
    expect(at.every((l) => l === at[0] && l >= 0)).toBe(true);
    // The bottom border sits on the last line: the row fills the height.
    expect(lines.filter((l) => l.trim()).at(-1)).toContain("╰");
    expect(lines.findLastIndex((l) => l.includes("╰"))).toBe(23);
    for (const n of NAMES) expect(lines.some((l) => l.includes(`task in ${n}`))).toBe(true);
  });

  it("wraps into rows, in board order, all columns and their tasks visible", async () => {
    const lines = await frame(2 * 43 + 10); // two per row → 3 rows
    const at = titleLines(lines);
    expect(at.every((l) => l >= 0)).toBe(true);
    expect(at[0]).toBe(at[1]!);
    expect(at[2]).toBe(at[3]!);
    expect(at[2]!).toBeGreaterThan(at[0]!);
    expect(at[4]!).toBeGreaterThan(at[2]!);
    for (const n of NAMES) expect(lines.some((l) => l.includes(`task in ${n}`))).toBe(true);
    // Three rows of 8 lines share the 24.
    expect(at[2]! - at[0]!).toBe(8);
    expect(at[4]! - at[2]!).toBe(8);
  });

  it("zoom still shows one column at full size", async () => {
    const s = store();
    s.setCursor(2, 0);
    s.setZoomed(true);
    const t = await testRender(
      () => <box style={{ width: "100%", height: "100%" }}><BoardView store={s} board={s.state.boards[0]!.board} /></box>,
      { width: 2 * 43 + 10, height: 24 },
    );
    renders.push(t as any);
    await t.renderOnce();
    await new Promise((r) => setTimeout(r, 5));
    await t.renderOnce(); await t.renderOnce();
    const lines = t.captureCharFrame().split("\n");
    expect(titleLines(lines).filter((l) => l >= 0)).toHaveLength(0); // other columns gone…
    expect(lines.some((l) => l.includes("⤢ Doing"))).toBe(true);    // …only Doing, zoomed
    expect(lines.some((l) => l.includes("task in Doing"))).toBe(true);
  });

  it("stretches the columns to fill the row", async () => {
    const lines = await frame(2 * 43 + 10);
    const top = lines.find((l) => l.includes("┤ Inbox "))!;
    // Two boxes, each ~47 wide: the second starts well past the minimum 42.
    expect(top.indexOf("╭", 1)).toBeGreaterThan(44);
  });
});
