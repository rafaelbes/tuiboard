/**
 * The bottom bar's message line shows the cursor task's full title when its
 * row had to cut it — and nothing when the title fits or a message is up.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testRender } from "@opentui/solid";

import { createTuiStore } from "~/store/index";
import { BoardView } from "~/ui/BoardView";
import { BottomBar } from "~/ui/Chrome";

const LONG = "Call the accountant about the fourth quarter invoice and the missing October receipts";

const renders: Array<{ renderer: { destroy: () => void } }> = [];
const stores: Array<{ dispose: () => unknown }> = [];
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tb-cut-title-"));
});
afterEach(() => {
  for (const r of renders.splice(0)) r.renderer.destroy();
  for (const s of stores.splice(0)) s.dispose();
  rmSync(dir, { recursive: true, force: true });
});

function store() {
  const path = join(dir, "a.md");
  // Three columns, so each gets the narrow 42 cells of a 130-wide screen.
  writeFileSync(path, `## Todo\n\n- [ ] Short one\n- [ ] ${LONG}\n\n## Next\n\n## Later\n`);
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

async function render(s: ReturnType<typeof store>) {
  const t = await testRender(
    () => (
      <box style={{ width: "100%", height: "100%", flexDirection: "column" }}>
        <box style={{ flexGrow: 1 }}><BoardView store={s} board={s.state.boards[0]!.board} /></box>
        <BottomBar store={s} />
      </box>
    ),
    { width: 130, height: 14 },
  );
  renders.push(t as any);
  const frame = async () => { await t.renderOnce(); await t.renderOnce(); return t.captureCharFrame(); };
  return frame;
}

describe("full title of a cut-off cursor task", () => {
  it("shows it on the message line, and clears it on a title that fits", async () => {
    const s = store();
    s.setCursor(0, 1); // the long one
    const frame = await render(s);
    let f = await frame();
    // The row is cut…
    const boardLines = f.split("\n").filter((l) => !l.includes("▸ "));
    expect(boardLines.some((l) => l.includes("Call the accountant") && l.includes("…"))).toBe(true);
    // …and the bar has the whole of it.
    expect(f).toContain(`▸ ${LONG}`);

    s.setCursor(0, 0);
    f = await frame();
    expect(f).not.toContain("▸ ");
  });

  it("gives way to a message", async () => {
    const s = store();
    s.setCursor(0, 1);
    const frame = await render(s);
    s.flashBanner("info", "Unscheduled");
    const f = await frame();
    expect(f).toContain("⚑ Unscheduled");
    expect(f).not.toContain(`▸ ${LONG}`);
  });
});
