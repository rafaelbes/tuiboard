/**
 * Board columns are shown sorted by date, then priority, so `p` can move the
 * cursor's task to another row. The cursor has to go with it.
 *
 * Keys go through the real `handleKey` (needs OpenTUI's Solid preload, see
 * bunfig.toml), and the row is checked against the same list the column draws.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { isTask } from "~/parser/markdown";
import { createTuiStore, isoToday } from "~/store/index";
import { handleKey } from "./handleKey";

type Store = ReturnType<typeof createTuiStore>;

let dir: string;
let path: string;
const stores: Store[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tb-prio-cursor-"));
  path = join(dir, "board.md");
  const today = isoToday();
  writeFileSync(
    path,
    `## Todo\n\n- [ ] Alpha 🔼 ⏳ ${today}\n- [ ] Beta ⏳ ${today}\n- [ ] Gamma 🔼 ⏳ ${today}\n`,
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

function press(store: Store, name: string): void {
  handleKey(store, { name, sequence: name, ctrl: false, shift: false, meta: false } as any, 0);
}

/** Titles of the open tasks in the first column, in the order the board draws them. */
function shown(store: Store): string[] {
  const col = store.state.boards[0]!.board.columns[0]!;
  return store.applyBoardFilter(col.children.filter(isTask).filter((t) => !t.done)).map((t) => t.displayTitle);
}

/** Title of the task the cursor is on. */
function cursorTitle(store: Store): string | undefined {
  return shown(store)[store.state.ui.row];
}

for (const zoomed of [false, true]) {
  describe(`p keeps the cursor on its task (${zoomed ? "zoomed" : "side by side"})`, () => {
    it("follows a task that moves up", () => {
      const store = build(zoomed);
      expect(shown(store)).toEqual(["Alpha", "Gamma", "Beta"]);
      store.setCursor(0, 2); // Beta, no priority
      press(store, "p"); // none → highest: Beta jumps to the top
      expect(shown(store)).toEqual(["Beta", "Alpha", "Gamma"]);
      expect(store.state.ui.row).toBe(0);
      expect(cursorTitle(store)).toBe("Beta");
    });

    it("follows a task that moves down", () => {
      const store = build(zoomed);
      store.setCursor(0, 0); // Alpha, medium
      press(store, "p"); // medium → low: Alpha drops below Gamma (medium)
      expect(shown(store)).toEqual(["Gamma", "Alpha", "Beta"]);
      expect(store.state.ui.row).toBe(1);
      expect(cursorTitle(store)).toBe("Alpha");
    });

    it("stays put when the order does not change", () => {
      const store = build(zoomed);
      store.setCursor(0, 1); // Gamma, medium
      press(store, "p"); // medium → low: still between Alpha and Beta
      expect(shown(store)).toEqual(["Alpha", "Gamma", "Beta"]);
      expect(store.state.ui.row).toBe(1);
      expect(cursorTitle(store)).toBe("Gamma");
    });
  });
}
