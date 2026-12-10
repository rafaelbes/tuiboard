import { describe, expect, it } from "bun:test";

import { isTask, parseBoard } from "~/parser/markdown";
import { sortByScheduled } from "./index";

/** Open tasks of the board's first column, in file order. */
function tasksOf(lines: string[]) {
  const md = ["## Todo", "", ...lines, ""].join("\n");
  const { board } = parseBoard(md, { filepath: "/tmp/sort-test.md" });
  return board.columns[0]!.children.filter(isTask);
}

const titles = (ts: { displayTitle: string }[]) => ts.map((t) => t.displayTitle);

describe("sortByScheduled", () => {
  it("orders by scheduled date, earliest first, undated last", () => {
    const tasks = tasksOf([
      "- [ ] undated",
      "- [ ] later ⏳ 2026-12-05",
      "- [ ] overdue ⏳ 2026-11-01",
      "- [ ] soon ⏳ 2026-11-22",
    ]);
    expect(titles(sortByScheduled(tasks))).toEqual(["overdue", "soon", "later", "undated"]);
  });

  it("orders same-day tasks by priority, highest first, none last", () => {
    const tasks = tasksOf([
      "- [ ] plain ⏳ 2026-11-22",
      "- [ ] low 🔽 ⏳ 2026-11-22",
      "- [ ] highest 🔺 ⏳ 2026-11-22",
      "- [ ] lowest ⏬ ⏳ 2026-11-22",
      "- [ ] medium 🔼 ⏳ 2026-11-22",
      "- [ ] high ⏫ ⏳ 2026-11-22",
    ]);
    expect(titles(sortByScheduled(tasks))).toEqual(["highest", "high", "medium", "low", "lowest", "plain"]);
  });

  it("puts the date before priority, and priority before the time block", () => {
    const tasks = tasksOf([
      "- [ ] tomorrow highest 🔺 ⏳ 2026-11-23",
      "- [ ] today early low 🔽 ⏳ 2026-11-22 ⌚ 08:00-09:00",
      "- [ ] today late high ⏫ ⏳ 2026-11-22 ⌚ 17:00-18:00",
      "- [ ] undated highest 🔺",
      "- [ ] undated plain",
    ]);
    expect(titles(sortByScheduled(tasks))).toEqual([
      "today late high",
      "today early low",
      "tomorrow highest",
      "undated highest",
      "undated plain",
    ]);
  });

  it("orders same-day, same-priority tasks by time block, unblocked after blocked", () => {
    const tasks = tasksOf([
      "- [ ] no block ⏳ 2026-11-22",
      "- [ ] afternoon ⏳ 2026-11-22 ⌚ 14:00-15:00",
      "- [ ] morning ⏳ 2026-11-22 ⌚ 09:00-10:00",
    ]);
    expect(titles(sortByScheduled(tasks))).toEqual(["morning", "afternoon", "no block"]);
  });

  it("keeps file order for ties and does not mutate its input", () => {
    const tasks = tasksOf(["- [ ] b", "- [ ] a", "- [ ] c ⏳ 2026-11-22"]);
    const before = titles(tasks);
    expect(titles(sortByScheduled(tasks))).toEqual(["c", "b", "a"]);
    expect(titles(tasks)).toEqual(before);
  });
});
