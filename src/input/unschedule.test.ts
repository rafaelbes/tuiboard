/**
 * `u` clears a task's date and time block, writes it to the file, can be
 * undone, and keeps the cursor on the task as it sinks to the undated end.
 *
 * Keys go through the real `handleKey` (needs OpenTUI's Solid preload, see
 * bunfig.toml).
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { isTask } from "~/parser/markdown";
import { createTuiStore, isoToday } from "~/store/index";
import { handleKey } from "./handleKey";

type Store = ReturnType<typeof createTuiStore>;

let dir: string;
let path: string;
const stores: Store[] = [];
const today = isoToday();

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tb-unschedule-"));
  path = join(dir, "board.md");
  writeFileSync(
    path,
    `## Todo\n\n- [ ] Alpha ⏳ ${today} ⌚ 09:00-10:00\n- [ ] Beta ⏳ ${today}\n- [ ] Gamma\n- [ ] Delta ⌚ 14:00-15:00\n`,
  );
});

afterEach(() => {
  for (const s of stores.splice(0)) s.dispose();
  rmSync(dir, { recursive: true, force: true });
});

function build(zoomed = false): Store {
  const store = createTuiStore({
    config: {
      root: process.cwd(),
      loaded: false,
      boards: [{ path }],
      assignees: [],
      doneColumn: "Done",
      archiveColumn: "Archive",
      resumeTerminal: "auto",
      resumeShell: "auto",
      statusIndicators: "symbols",
      copyResumeCommand: 'cd "{cwd}" && claude --resume {sessionId}',
      zones: { planner: "on", agenda: "off", agents: "off" },
    } as any,
  });
  stores.push(store);
  store.applyResponsiveFits({ planner: true, timeline: false, agents: false }, { narrow: false });
  if (zoomed) store.setZoomed(true);
  return store;
}

function press(store: Store, name: string, mods: { ctrl?: boolean } = {}): void {
  handleKey(store, { name, sequence: name, ctrl: !!mods.ctrl, shift: false, meta: false } as any, 0);
}

function shown(store: Store): string[] {
  const col = store.state.boards[0]!.board.columns[0]!;
  return store.applyBoardFilter(col.children.filter(isTask).filter((t) => !t.done)).map((t) => t.displayTitle);
}

function lineOf(title: string): string {
  return readFileSync(path, "utf8").split("\n").find((l) => l.includes(title))!;
}

for (const zoomed of [false, true]) {
  describe(`u unschedules (${zoomed ? "zoomed" : "side by side"})`, () => {
    it("clears date and time block, saves, and the cursor follows the task", () => {
      const store = build(zoomed);
      // Undated: a task with a time block sorts before one without.
      expect(shown(store)).toEqual(["Alpha", "Beta", "Delta", "Gamma"]);
      store.setCursor(0, 0); // Alpha
      press(store, "u");
      expect(lineOf("Alpha")).toBe("- [ ] Alpha");
      expect(shown(store)).toEqual(["Beta", "Delta", "Alpha", "Gamma"]);
      expect(store.state.ui.row).toBe(2);
      expect(shown(store)[store.state.ui.row]).toBe("Alpha");
    });

    it("clears a time block on a task that has no date", () => {
      const store = build(zoomed);
      store.setCursor(0, shown(store).indexOf("Delta"));
      press(store, "u");
      expect(lineOf("Delta")).toBe("- [ ] Delta");
    });

    it("can be undone", () => {
      const store = build(zoomed);
      store.setCursor(0, 0);
      press(store, "u");
      press(store, "z", { ctrl: true });
      expect(lineOf("Alpha")).toContain(`⏳ ${today}`);
      expect(lineOf("Alpha")).toContain("09:00-10:00");
    });
  });
}
