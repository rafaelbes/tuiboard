import { describe, expect, it } from "bun:test";

import { boardGrid, chunkRows, COL_GAP, MIN_COL_WIDTH } from "./board-grid";

const stride = MIN_COL_WIDTH + COL_GAP; // 43

describe("boardGrid", () => {
  it("puts every column in one row when they fit, sharing the spare width", () => {
    expect(boardGrid(3, 3 * stride)).toEqual({ perRow: 3, colWidth: MIN_COL_WIDTH });
    expect(boardGrid(2, 200)).toEqual({ perRow: 2, colWidth: 99 });
  });

  it("wraps the columns that do not fit onto more rows", () => {
    expect(boardGrid(5, 3 * stride).perRow).toBe(3);
    expect(boardGrid(5, 3 * stride - 1).perRow).toBe(2);
  });

  it("never goes below one column per row or the minimum width", () => {
    expect(boardGrid(4, 30)).toEqual({ perRow: 1, colWidth: MIN_COL_WIDTH });
  });

  it("keeps the one-row layout until the width is measured", () => {
    expect(boardGrid(6, 0)).toEqual({ perRow: 6, colWidth: MIN_COL_WIDTH });
  });

  it("fills the row: columns plus gaps never exceed the width", () => {
    for (let vw = stride; vw < 400; vw++) {
      const { perRow, colWidth } = boardGrid(8, vw);
      expect(perRow * (colWidth + COL_GAP)).toBeLessThanOrEqual(vw);
    }
  });
});

describe("chunkRows", () => {
  it("cuts in reading order, the last row holding the rest", () => {
    expect(chunkRows([1, 2, 3, 4, 5], 3)).toEqual([[1, 2, 3], [4, 5]]);
    expect(chunkRows([1, 2], 3)).toEqual([[1, 2]]);
  });
});
