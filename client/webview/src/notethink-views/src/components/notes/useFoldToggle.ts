import { useState } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { dispatchCaretDismiss } from "../../lib/caretdom";
import { listItemExpansionKey } from "../../lib/noteops";
import type { NoteProps } from "../../types/NoteProps";

/**
 * The open state and toggle of a folded note (a list item with a nested list, a story section): the view
 * owns the state on view_expanded_ids under the note's stable_id plus a suffix, and a note with no identity
 * keeps its own. `forced_open` draws it open without storing anything. `caret_inside` says the caret sits in
 * the hidden content, so contracting drops the caret first, which is what lets a fold the caret held open
 * close. `toggle` never reaches the card's click handlers, and `stopPointer` keeps a press on the control from starting a drag.
 */
export function useFoldToggle(note: NoteProps, forced_open: boolean, caret_inside = false): {
    open: boolean;
    toggle: (event: MouseEvent<HTMLElement>) => void;
    stopPointer: (event: PointerEvent<HTMLElement> | MouseEvent<HTMLElement>) => void;
} {
    const key = listItemExpansionKey(note);
    const set_expanded = note.handlers?.setNoteExpanded;
    const [local_open, setLocalOpen] = useState(false);
    const view_owned = key !== undefined && set_expanded !== undefined;
    const stored_open = view_owned ? (note.display_options?.view_expanded_ids?.includes(key) ?? false) : local_open;
    const open = stored_open || forced_open;
    const toggle = (event: MouseEvent<HTMLElement>): void => {
        event.stopPropagation();
        if (open && caret_inside) { dispatchCaretDismiss(event.currentTarget); }
        if (view_owned) { set_expanded(key, !open); } else { setLocalOpen(!open); }
    };
    const stopPointer = (event: PointerEvent<HTMLElement> | MouseEvent<HTMLElement>): void => { event.stopPropagation(); };
    return { open, toggle, stopPointer };
}
