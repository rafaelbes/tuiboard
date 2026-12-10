/**
 * The full title of the task under the cursor, when its row had to cut it.
 *
 * The cursor row (TaskRow) is the only place that knows whether its title fit,
 * so it reports here and the bottom bar reads it, on the message line that is
 * blank between messages. Only the active zone draws a cursor, so at most one
 * row owns the value at a time; the owner token stops a row that just lost the
 * cursor from clearing the title of the row that just gained it.
 */

import { createSignal } from "solid-js";

const [title, setTitle] = createSignal<string | undefined>(undefined);
let owner: object | undefined;

/** The cut-off title to show in full, or undefined when the cursor's title fits. */
export const cutCursorTitle = title;

/** Called by the cursor row: `full` when its title was cut, undefined when it fits. */
export function reportCursorTitle(who: object, full: string | undefined): void {
  if (full !== undefined) {
    owner = who;
    setTitle(full);
  } else if (owner === who) {
    owner = undefined;
    setTitle(undefined);
  }
}
