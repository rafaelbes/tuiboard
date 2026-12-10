/**
 * Kanban board view — a grid of columns, all on screen at once.
 *
 * As many columns as fit the board's width go in a row, stretched to share it;
 * the rest wrap onto more rows, which share the height (see board-grid.ts).
 * Columns keep board order, so h/l still walk them left to right, row by row.
 * Zoom mode collapses everything down to the single active column at full
 * board width.
 */

import { For, Show, createEffect, createMemo, createSignal, onMount } from "solid-js";

import { isHiddenColumn } from "~/config/loader";
import { isTask } from "~/parser/markdown";
import { boardGrid, COL_GAP } from "~/ui/board-grid";
import { BOARD_EMPTY } from "~/ui/empty-states";
import { T } from "~/ui/glyphs";
import { TaskRow } from "~/ui/TaskRow";
import type { TuiStore } from "~/store/index";
import type { Board, Column } from "~/types";

// Minimal structural typing for the scrollbox ref so we don't depend on
// importing OpenTUI's internal Renderable types just to call its methods.
interface ScrollBoxLike {
  scrollChildIntoView(id: string): void;
}

/** Just enough of a box renderable to read its laid-out size. */
interface SizedBoxLike {
  readonly width: number;
  readonly height: number;
}

/** Open (non-done) task count for a column, honoring the active board filter. */
function openCountOf(store: TuiStore, column: Column): number {
  return store.applyBoardFilter(
    column.children.filter(isTask).filter((t) => !t.done),
  ).length;
}

interface BoardViewProps {
  store: TuiStore;
  board: Board;
}

/** Stable id for the column box at original board index `idx`. */
function columnId(boardPath: string, idx: number): string {
  // boardPath is encoded so cross-board column ids don't collide if we
  // ever render multiple boards side-by-side in the future.
  return `tuiboard-col-${boardPath.replace(/[^a-zA-Z0-9]/g, "_")}-${idx}`;
}

export function BoardView(props: BoardViewProps) {
  const ui = () => props.store.state.ui;
  // One pane on screen — by the user's `z` or by the terminal's width.
  const singlePane = () => props.store.singlePane();
  // Size of the board zone, read from layout. 0 until the first measure.
  let viewportRef: SizedBoxLike | undefined;
  const [viewportW, setViewportW] = createSignal(0);
  const [viewportH, setViewportH] = createSignal(0);
  const measure = () => {
    const vw = viewportRef?.width ?? 0;
    const vh = viewportRef?.height ?? 0;
    if (vw > 0) setViewportW(vw);
    if (vh > 0) setViewportH(vh);
  };
  onMount(() => setTimeout(measure, 0));

  /**
   * Columns shown in the view — the Done and Archive columns are filtered
   * out entirely (completed-work logs; never displayed on the board). Their
   * tasks still live in the model so tasks can be moved into them; we just
   * don't render them.
   */
  const visibleColumns = createMemo(() =>
    props.board.columns.filter((c) => !isHiddenColumn(props.store.config, c.name)),
  );

  /**
   * No open task anywhere on the board: the same count as the top bar's
   * `0 open`, hidden columns included. Drives the first-run hint.
   */
  const boardHasNoOpenTask = createMemo(() => {
    props.store.state.rev; // recompute on any board mutation
    return !props.board.columns.some((c) => c.children.some((child) => isTask(child) && !child.done));
  });

  /**
   * In zoom mode we render only the column under the cursor, expanded
   * to fill the board area. This is the "focus on one column" mode
   * (Python kanban `z`).
   */
  const zoomedColumn = createMemo(() => {
    if (!singlePane() || ui().activeZone === "planner") return undefined;
    const cols = visibleColumns();
    // ui.col is a board.columns index (carries Archive); map it to the
    // rendered list so zoom focuses the column actually under the cursor.
    const boardCols = props.board.columns;
    const visibleIndex = cols.findIndex((c) => boardCols.indexOf(c) === ui().col);
    const idx = visibleIndex >= 0 ? visibleIndex : Math.min(ui().col, cols.length - 1);
    return idx >= 0 ? cols[idx] : undefined;
  });
  const renderedColumns = createMemo(() => {
    const z = zoomedColumn();
    return z ? [z] : visibleColumns();
  });

  const grid = createMemo(() => boardGrid(visibleColumns().length, viewportW()));
  /**
   * Height of each column: the rows share the board's height. Explicit, since
   * a wrapping line is only as tall as its content. Undefined until measured.
   */
  const colHeight = () => {
    const rows = Math.ceil(visibleColumns().length / grid().perRow);
    const vh = viewportH();
    return vh > 0 ? Math.floor(vh / rows) : undefined;
  };

  return (
    <box style={{ flexDirection: "column", flexGrow: 1 }}>
      {/* Fills the board zone; its width decides how many columns fit a row. */}
      <box
        ref={(r: SizedBoxLike) => (viewportRef = r)}
        onSizeChange={measure}
        style={{
          width: "100%",
          flexGrow: 1,
          flexDirection: "row",
          flexWrap: "wrap",
          overflow: "hidden",
        }}
      >
        {/*
          One flat list that wraps onto new lines, rather than a list of rows:
          a resize then only changes sizes. Rebuilding the rows would remount
          the columns, and a remounted column's task list stays blank.
        */}
        <For each={renderedColumns()}>
          {(col) => {
            const originalIndex = props.board.columns.indexOf(col);
            const isActive = () =>
              ui().activeZone === "board" && ui().col === originalIndex;
            return (
              <ColumnView
                store={props.store}
                board={props.board}
                column={col}
                columnIndex={originalIndex}
                active={isActive()}
                zoomed={zoomedColumn() === col}
                colWidth={grid().colWidth}
                colHeight={colHeight()}
                boxId={columnId(props.board.filepath, originalIndex)}
                viewportWidth={viewportW()}
                emptyHint={boardHasNoOpenTask() && visibleColumns()[0] === col}
              />
            );
          }}
        </For>
      </box>
    </box>
  );
}

interface ColumnViewProps {
  store: TuiStore;
  board: Board;
  column: Column;
  columnIndex: number;
  active: boolean;
  /**
   * When true, the column was zoomed to full width — done tasks are
   * shown inline because the user has explicitly focused this column.
   */
  zoomed: boolean;
  /** Width of the column box when not zoomed (the grid shares the row). */
  colWidth: number;
  /** Height of the column box: the board's height shared by the grid's rows. */
  colHeight?: number;
  /** Stable DOM-equivalent id used by `scrollChildIntoView`. */
  boxId: string;
  /** Real measured board viewport width in cells, used to size the
   * title budget for a zoomed column instead of a hardcoded guess. */
  viewportWidth?: number;
  /** The whole board has no open task and this is the first visible column: say how to add one. */
  emptyHint?: boolean;
}

/** Stable id for a task row inside a column, used by scrollChildIntoView. */
function taskRowId(boardPath: string, colIdx: number, rowIdx: number): string {
  return `tuiboard-task-${boardPath.replace(/[^a-zA-Z0-9]/g, "_")}-${colIdx}-${rowIdx}`;
}

function ColumnView(props: ColumnViewProps) {
  const allTasks = createMemo(() => {
    // Subscribe to the store's mutation counter so this list recomputes on
    // any board change — fine-grained tracking of a nested children-array
    // edit doesn't reliably re-render an already-mounted <For> here.
    props.store.state.rev;
    return props.column.children.filter(isTask);
  });
  const openTasks = createMemo(() =>
    props.store.applyBoardFilter(allTasks().filter((t) => !t.done)),
  );
  const doneTasks = createMemo(() => allTasks().filter((t) => t.done));

  // In zoom mode, show open tasks first, then a divider, then done tasks.
  // In normal mode, show only open tasks; done collapse to a counter.
  const visibleTasks = createMemo(() =>
    props.zoomed ? [...openTasks(), ...doneTasks()] : openTasks(),
  );

  // Structural signature of the visible task list (id + order). OpenTUI's <For>
  // appends a prepended/inserted item to the END of the rendered container
  // instead of placing it at its array index — so after an add the data is
  // right but the on-screen order is wrong until a full remount. We key a
  // <Show> on this signature: when membership/order changes (add / delete /
  // move) it changes, forcing the list to rebuild fresh in the correct order
  // (the same thing a board switch does). A plain text edit leaves ids/order
  // untouched → no remount → cheap in-place update.
  const taskListKey = createMemo(() => {
    props.store.state.rev; // recompute on any mutation, including mark changes
    const ids = visibleTasks().map((t) => t.id).join("|");
    // Fold the current selection into the key too. OpenTUI doesn't reliably
    // re-render a per-row `marked` prop on a store change, so a selection
    // change (mark / unmark / clear) must rebuild the list to repaint the ●
    // dots — same remount trick the add fix relies on. Without this, cleared
    // marks stayed stuck on whatever task now sits at that position.
    const marks = props.store
      .getMarkedRefs()
      .filter(
        (r) =>
          r.boardPath === props.board.filepath &&
          r.columnIndex === props.columnIndex,
      )
      .map((r) => r.taskIndex)
      .join(",");
    return `${ids}#${marks}`;
  });

  const cursorRow = createMemo(() => props.store.state.ui.row);

  // Auto-scroll the column's inner scrollbox so the cursor row is always in
  // view. Without this, OpenTUI's scrollbox didn't know to follow the
  // cursor — user reported pressing arrow down and seeing the cursor stuck
  // until the visible window happened to catch up. setTimeout(0) waits for
  // OpenTUI to commit layout before the scroll, same pattern as BoardView's
  // column auto-scroll and TimelineView's now-line auto-scroll.
  let innerScrollBoxRef: ScrollBoxLike | undefined;
  createEffect(() => {
    if (!props.active) return;
    const row = cursorRow();
    if (!innerScrollBoxRef) return;
    setTimeout(() => {
      try {
        innerScrollBoxRef?.scrollChildIntoView(
          taskRowId(props.board.filepath, props.columnIndex, row),
        );
      } catch {
        // Child not mounted yet — harmless.
      }
    }, 0);
  });

  const titleText = () => {
    const zoomMark = props.zoomed ? "⤢ " : "";
    let s = `┤ ${zoomMark}${props.column.name}  ${openTasks().length}`;
    if (doneTasks().length > 0) s += ` ✓${doneTasks().length}`;
    return s + " ├";
  };

  return (
    <box
      id={props.boxId}
      style={{
        flexDirection: "column",
        // Fixed width when not zoomed; the zoomed column grows to fill
        // whatever horizontal space the board zone has been given.
        width: props.zoomed ? undefined : props.colWidth,
        minWidth: props.zoomed ? undefined : props.colWidth,
        height: props.zoomed ? undefined : props.colHeight,
        flexGrow: props.zoomed ? 1 : 0,
        flexShrink: 0,
        // No explicit height — Yoga stretches us along the row's cross
        // axis, so the column always fills the full board height. Same
        // contract as the Today/Tomorrow planner panel next door.
        // The gap separates columns side by side; the one zoomed column is
        // alone and lines up with the other panes.
        marginRight: props.zoomed ? 0 : COL_GAP,
        border: true,
        borderStyle: "rounded",
        borderColor: props.active ? T.borderActive : T.border,
        paddingLeft: 1,
        paddingRight: 1,
      }}
      title={titleText()}
      titleAlignment="left"
    >
      <scrollbox
        ref={(r: ScrollBoxLike) => (innerScrollBoxRef = r)}
        style={{
          width: "100%",
          flexGrow: 1,
          rootOptions: {},
          contentOptions: {},
          scrollbarOptions: { visible: false },
        }}
      >
        <Show when={props.emptyHint && visibleTasks().length === 0}>
          <text wrapMode="word">
            <span style={{ fg: T.textDim }}>{BOARD_EMPTY}</span>
          </text>
        </Show>
        {/*
          Keyed on the task-list signature so a structural change (add/delete/
          move) rebuilds the <For> fresh in the correct order, working around
          OpenTUI's <For> appending inserted items to the end. Text-only edits
          keep the same key → no rebuild → in-place update.
        */}
        <Show when={taskListKey()} keyed>
          {() => (
            <For each={visibleTasks()}>
              {(task, ri) => {
                const ref = {
                  boardPath: props.board.filepath,
                  columnIndex: props.columnIndex,
                  taskIndex: allTasks().indexOf(task),
                };
                return (
                  <box id={taskRowId(props.board.filepath, props.columnIndex, ri())}>
                    <TaskRow
                      task={task}
                      cursor={props.active && ri() === cursorRow()}
                      marked={props.store.isMarked(ref)}
                      grabbed={
                        props.active &&
                        ri() === cursorRow() &&
                        props.store.state.ui.grabbing
                      }
                      // Column inner cell width for a TaskRow: column width −
                      // border 2 − col padding 2 − TaskRow padding 2 (36 at the
                      // minimum 42). Zoomed: use the real measured
                      // viewport width, same 6-cell overhead, plus a 2-cell
                      // safety margin for width-measurement drift (fixes a
                      // double-truncation glitch, e.g. "walk t...gh backgro...").
                      availableWidth={
                        props.zoomed
                          ? Math.max(6, (props.viewportWidth ?? 42) - 8)
                          : props.colWidth - 6
                      }
                      // Default hardCap (60 chars) would clip titles short of a
                      // wide column. Let availableWidth alone govern the budget.
                      titleMaxChars={1000}
                      onClick={() => {
                        props.store.setActiveZone("board");
                        props.store.setCursor(props.columnIndex, ri());
                        // In calendar arm mode, a click also arms the task so
                        // the user can immediately drop it on a timeline slot.
                        if (props.store.state.ui.armMode) {
                          props.store.armTimeline(ref);
                          props.store.setZoneVisible("timeline", true);
                        }
                      }}
                    />
                  </box>
                );
              }}
            </For>
          )}
        </Show>

        <Show when={!props.zoomed && doneTasks().length > 0}>
          <box
            style={{
              flexDirection: "row",
              marginTop: 1,
            }}
          >
            <text wrapMode="none" truncate>
              <span style={{ fg: T.textDim }}>
                {"✓ "}{doneTasks().length}{" done  (z to focus)"}
              </span>
            </text>
          </box>
        </Show>
      </scrollbox>
    </box>
  );
}
