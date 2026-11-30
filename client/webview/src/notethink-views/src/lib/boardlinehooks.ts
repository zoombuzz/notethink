import { useMemo } from "react";
import { useAgentActivity } from "./activityhooks";
import { boardLineSlotsForNotes, buildLineDragForNotes, hasBoardStories, type BoardLineSlots, type BuildLineDrag } from "./boardlineops";
import type { NoteProps } from "../types/NoteProps";

type PostMessage = ((message: Record<string, unknown>) => void) | undefined;

/**
 * The ship line and divider slots for the notes a view shows in order (see boardLineSlots), recomputed when
 * the notes or the activity snapshot change. Empty slots until the host has sent a snapshot.
 */
export function useBoardLineSlots(notes: ReadonlyArray<NoteProps | undefined>, fallback_doc_path?: string): BoardLineSlots {
    const snapshot = useAgentActivity();
    return useMemo(
        () => boardLineSlotsForNotes(notes, snapshot?.board_lines ?? [], fallback_doc_path),
        [notes, snapshot, fallback_doc_path],
    );
}

/** where the build target line of the notes a view shows may be dropped, and where a drop is sent (see buildLineDragFor) */
export function useBuildLineDrag(notes: ReadonlyArray<NoteProps | undefined>, fallback_doc_path: string | undefined, post_message: PostMessage): BuildLineDrag | undefined {
    const snapshot = useAgentActivity();
    return useMemo(
        () => buildLineDragForNotes(notes, snapshot?.board_lines ?? [], fallback_doc_path, post_message),
        [notes, snapshot, fallback_doc_path, post_message],
    );
}

/**
 * The line slots and build target line drag of each group of a grouped view, in the order given, and whether any
 * group shows a story of a board file (which is when the host is asked for activity). A group draws the
 * lines between its own cards, so each group's slots are computed over that group's cards alone.
 */
export function useGroupBoardLines(groups: ReadonlyArray<ReadonlyArray<NoteProps>>, fallback_doc_path: string | undefined, post_message: PostMessage): { slots: BoardLineSlots[]; drags: Array<BuildLineDrag | undefined>; has_board: boolean } {
    const snapshot = useAgentActivity();
    return useMemo(() => ({
        slots: groups.map(notes => boardLineSlotsForNotes(notes, snapshot?.board_lines ?? [], fallback_doc_path)),
        drags: groups.map(notes => buildLineDragForNotes(notes, snapshot?.board_lines ?? [], fallback_doc_path, post_message)),
        has_board: groups.some(notes => hasBoardStories(notes, fallback_doc_path)),
    }), [groups, snapshot, fallback_doc_path, post_message]);
}
