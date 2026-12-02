import Debug from 'debug';
import { calculateTextChangesForNewLinetagValue, calculateTextChangesForOrdering } from '../../../lib/linetagops';
import { ABSENT_VALUE_BUCKET } from '../../../lib/axisops';
import { kanbanColumnValue, noteSourceOffset, storyStableIdSlug, type DragReorder } from '../../../lib/noteops';
import { isVirtualNote } from '../../../lib/virtualnoteops';
import type { NoteProps } from '../../../types/NoteProps';
import type { EditTextChange, EditTextMessage, StoryMoveMessage, StoryMoveRef } from '../../../types/Messages';

const debug = Debug("nodejs:notethink-views:kanbanDragEndPayload");

/**
 * Inputs for the pure drag-end payload builder.
 *
 * - dragged_note: the note being dropped; never null (caller validates)
 * - destination_column_value: the group value the note lands in on the group axis (e.g. 'done', 'untagged')
 * - destination_column_children: the existing notes in that group (the dragged note may already be present and is filtered out internally)
 * - destination_column_position: zero-based insertion index within the destination group
 * - group_field: the axis field the drop writes; defaults to 'status' so kanban is unchanged. This is
 *   the inverse projection - the drop lands in a group and writes `group_field := group value` (or deletes
 *   the linetag for the absent-value group)
 * - group_read_only: the axis is computed (the first level folder), so the drop never writes the group field
 *   and the card is taken to stay in its group
 * - drag_reorder: what the drop writes. `fileOrder` moves the story's own text in its file (see
 *   `StoryMoveMessage`), `linetags` (the default here) writes ordering linetags and leaves the file's order alone
 */
export interface KanbanDragEndPayloadInput {
    dragged_note: NoteProps;
    destination_column_value: string;
    destination_column_children: Array<NoteProps>;
    destination_column_position: number;
    group_field?: string;
    group_read_only?: boolean;
    drag_reorder?: DragReorder;
}

/** the cards of the dragged card's own file nearest the drop, above and below it in the group, never the dragged card itself */
export interface FileOrderNeighbours {
    above?: NoteProps;
    below?: NoteProps;
}

/**
 * The nearest card of the dragged card's own file above the drop and the nearest below it, from the
 * group's cards in the order shown (the dragged card, if present, is left out). A card of another file
 * is never a neighbour, since a file's text can only be ordered against its own cards.
 */
export function fileOrderNeighbours(input: KanbanDragEndPayloadInput): FileOrderNeighbours {
    const { dragged_note, destination_column_children } = input;
    const others = destination_column_children.filter(note => note.seq !== dragged_note.seq);
    const index = Math.max(0, Math.min(input.destination_column_position, others.length));
    const same_file = (note: NoteProps): boolean => note.origin?.doc_path === dragged_note.origin?.doc_path;
    const above = others.slice(0, index).reverse().find(same_file);
    const below = others.slice(index).find(same_file);
    return { above, below };
}

// a card as the host finds its story again: its id and where its heading began in its own file
function storyRefOf(note: NoteProps): StoryMoveRef {
    return { id: storyStableIdSlug(note), offset: noteSourceOffset(note) };
}

/**
 * Builds the post-message payload for a drop under file order: the story's own text moves in its file,
 * and the group's linetag is written when the card changed group, as one request. No ordering weight is
 * written. Returns null when nothing changes: the card kept its group and already sits between the
 * same-file cards it was dropped between, which is all a file's order can say about a drop among other
 * files' cards.
 */
function buildStoryMovePayload(input: KanbanDragEndPayloadInput): StoryMoveMessage | null {
    const { dragged_note, destination_column_value } = input;
    const group_field = input.group_field ?? 'status';
    // a drop within the card's own group writes no linetag at all, whatever the linetag calculator would rewrite in place
    const current_group = input.group_read_only ? kanbanColumnValue(dragged_note, group_field) : (dragged_note.linetags?.[group_field]?.value ?? ABSENT_VALUE_BUCKET);
    const group_changed = !input.group_read_only && current_group !== destination_column_value;
    const field_changes: Array<EditTextChange> = group_changed
        ? calculateTextChangesForNewLinetagValue(dragged_note, group_field, destination_column_value, ABSENT_VALUE_BUCKET)
        : [];
    const { above, below } = fileOrderNeighbours(input);
    const offset = noteSourceOffset(dragged_note);
    const in_place = (above === undefined || noteSourceOffset(above) < offset) && (below === undefined || offset < noteSourceOffset(below));
    if (!group_changed && in_place) { return null; }
    debug('story move payload: group_changed=%s above=%s below=%s', group_changed, above?.seq, below?.seq);
    return {
        type: 'storyMove',
        docPath: dragged_note.origin?.doc_path,
        story: storyRefOf(dragged_note),
        ...(above ? { above: storyRefOf(above) } : {}),
        ...(below ? { below: storyRefOf(below) } : {}),
        group_changed,
        field_changes,
    };
}

/**
 * Builds the post-message payload for a kanban drag-drop.
 *
 * Under file order (`drag_reorder: 'fileOrder'`) the payload is a `StoryMoveMessage`; otherwise it is the
 * `editText` message described below.
 *
 * Assemble the edits for a drop and route them per origin file. The group-field change
 * always targets the dragged note's origin file; the ordering cascade returns per-doc
 * partitioned change sets which are merged by docPath. When every change lands on one
 * file (or there is no origin at all - pure single-file mode) the legacy single-doc
 * `editText` shape is returned so single-file behaviour stays byte-identical and the
 * extension takes its fast path; when the cascade spills across files the partitioned
 * `changes_by_doc` shape is returned instead.
 *
 * Pure: no React, no side effects, no postMessage. Returns `null` when there is
 * nothing to post (e.g. drop produced no edits at all).
 */
export function buildKanbanDragEndPayload(input: KanbanDragEndPayloadInput): EditTextMessage | StoryMoveMessage | null {
    if (input.drag_reorder === 'fileOrder') { return buildStoryMovePayload(input); }
    const { dragged_note, destination_column_value, destination_column_children, destination_column_position } = input;
    const group_field = input.group_field ?? 'status';
    const dragged_doc_path = dragged_note.origin?.doc_path;
    // inverse projection: the group field takes the dropped group's value (deleted for the absent group); read-only is skipped
    const field_changes: Array<EditTextChange> = input.group_read_only ? [] : calculateTextChangesForNewLinetagValue(
        dragged_note, group_field, destination_column_value, ABSENT_VALUE_BUCKET,
    );
    // the insertion index counts every card shown, so it is mapped past virtual cards, which hold no file and take no weight
    const others = destination_column_children.filter((note) => (dragged_note.seq !== note.seq));
    const ordered_position = others.slice(0, destination_column_position).filter((note) => !isVirtualNote(note)).length;
    const destination_children_with_drop = others.filter((note) => !isVirtualNote(note));
    destination_children_with_drop.splice(ordered_position, 0, dragged_note);
    const ordering_change_sets = calculateTextChangesForOrdering(
        destination_children_with_drop, ordered_position, 'nt_kanban_ordering_weight',
    );
    // group-field change goes under the dragged file; each ordering change-set under its own doc_path
    const changes_by_doc: Record<string, Array<EditTextChange>> = {};
    if (field_changes.length > 0 && dragged_doc_path !== undefined) {
        changes_by_doc[dragged_doc_path] = (changes_by_doc[dragged_doc_path] || []).concat(field_changes);
    }
    for (const set of ordering_change_sets) {
        if (set.doc_path === undefined) { continue; }
        if (set.changes.length === 0) { continue; }
        changes_by_doc[set.doc_path] = (changes_by_doc[set.doc_path] || []).concat(set.changes);
    }
    for (const key of Object.keys(changes_by_doc)) {
        if (changes_by_doc[key].length === 0) { delete changes_by_doc[key]; }
    }
    // pure single-file mode: no origin to key on, flatten into the legacy single-doc shape
    if (dragged_doc_path === undefined) {
        const flat: Array<EditTextChange> = [...field_changes];
        for (const set of ordering_change_sets) { flat.push(...set.changes); }
        if (flat.length === 0) { return null; }
        debug('single-file mode payload: %d changes', flat.length);
        return { type: 'editText', changes: flat, docPath: undefined };
    }
    const doc_paths = Object.keys(changes_by_doc);
    if (doc_paths.length === 0) { return null; }
    // every change targets one file - legacy single-doc shape
    if (doc_paths.length === 1) {
        const only_doc = doc_paths[0];
        debug('single-doc payload: docPath=%s, %d changes', only_doc, changes_by_doc[only_doc].length);
        return { type: 'editText', changes: changes_by_doc[only_doc], docPath: only_doc };
    }
    // cascade spilled across files - partitioned shape
    debug('multi-doc payload: %d files', doc_paths.length);
    return { type: 'editText', changes_by_doc };
}
