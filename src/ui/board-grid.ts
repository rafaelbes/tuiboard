/**
 * Grid geometry for the kanban board: as many columns per row as fit the
 * board's width, the rest wrapping onto further rows, so every column is on
 * screen at once (rows share the height). Pure, so the breakpoints are tested.
 */

/** Narrowest a column may get. Below this, it wraps to the next row instead. */
export const MIN_COL_WIDTH = 42;
/** Horizontal gap after each column. */
export const COL_GAP = 1;

export interface BoardGrid {
  /** Columns per row. */
  perRow: number;
  /** Width of each column box, gap not included. */
  colWidth: number;
}

/**
 * How `count` columns lay out in `viewportWidth` cells: the most per row that
 * keep `MIN_COL_WIDTH`, stretched to share the width evenly. Every row uses the
 * same width, so columns line up in a grid. An unmeasured viewport (0) keeps
 * one row at the minimum width, the layout before the first measure.
 */
export function boardGrid(count: number, viewportWidth: number): BoardGrid {
  const n = Math.max(1, count);
  if (viewportWidth <= 0) return { perRow: n, colWidth: MIN_COL_WIDTH };
  const fit = Math.floor(viewportWidth / (MIN_COL_WIDTH + COL_GAP));
  const perRow = Math.max(1, Math.min(n, fit));
  const colWidth = Math.max(MIN_COL_WIDTH, Math.floor(viewportWidth / perRow) - COL_GAP);
  return { perRow, colWidth };
}

/** `items` cut into rows of `perRow`. */
export function chunkRows<T>(items: readonly T[], perRow: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += perRow) rows.push(items.slice(i, i + perRow));
  return rows;
}
