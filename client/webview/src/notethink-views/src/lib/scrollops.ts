import Debug from "debug";
import type { NoteDisplayOptions, TextSelection } from "../types/NoteProps";

const debug = Debug("nodejs:notethink-views:scrollops");

/**
 * Why the viewer may write a scroll position, and nothing else: moving someone's view is a trusted act,
 * so a re-render, a board file changing on disk, an activity snapshot, a pending-work tick or settings
 * arriving is never a reason to move it. Three causes are user actions; the fourth keeps the reader's
 * view still where the browser's own scroll anchoring cannot.
 * - editor-caret: the user moved the caret in the active text editor (with `scrollNoteIntoView` on)
 * - view-focus: the user focused a card in the viewer, by click, keyboard, breadcrumb or the jump drawer
 * - drawer-toggle: a drawer opened or closed over a card the user focused
 * - hold-place: rows above the reader's card in a windowed group changed, and the scroll moves by the
 *   same amount so the card the reader sees stays put; only in the reader's group (the board's only
 *   group, or the one under the pointer), since groups side by side share one scroller
 */
export type ScrollCause = 'editor-caret' | 'view-focus' | 'drawer-toggle' | 'hold-place';

/**
 * Where the focused note came from: the editor caret, the view's own focus (a click, keyboard
 * navigation, a jump), or neither, when focus falls back to the scope note and no user put it there.
 */
export type FocusSource = NoteDisplayOptions['focus_source'];

const SCROLL_CAUSES: ReadonlyArray<ScrollCause> = ['editor-caret', 'view-focus', 'drawer-toggle', 'hold-place'];

export function isScrollCause(value: unknown): value is ScrollCause {
    return typeof value === 'string' && (SCROLL_CAUSES as ReadonlyArray<string>).includes(value);
}

/**
 * The one gate every scroll write that moves the viewer goes through. It runs `write` only for a named
 * cause and logs the cause, so each programmatic scroll traces to the user action behind it; a write with
 * no cause is refused, so a new call site cannot scroll silently. Returns whether `write` ran.
 */
export function scrollForCause(cause: ScrollCause | undefined, what: string, write: () => void): boolean {
    if (!isScrollCause(cause)) {
        debug('refused %s: no user action asked for it', what);
        return false;
    }
    debug('%s for %s', what, cause);
    write();
    return true;
}

/**
 * The cause for framing the focused note after the editor selection changed: only a caret the user
 * moved. A selection the host resends after re-parsing a document follows the text, not the user, so
 * an edit that shifts the caret's offset frames nothing.
 */
export function caretFrameCause(focus_source: FocusSource, selection: TextSelection | undefined): ScrollCause | undefined {
    if (focus_source !== 'editor' || !selection || selection.follows_document) { return undefined; }
    return 'editor-caret';
}

/**
 * The cause for framing the focused note after the view's own focus changed, or for re-framing it when a
 * drawer opens or closes over it: only while a user put that note in focus, never the scope-note fallback.
 */
export function userFocusFrameCause(focus_source: FocusSource, cause: 'view-focus' | 'drawer-toggle'): ScrollCause | undefined {
    return focus_source === undefined ? undefined : cause;
}
