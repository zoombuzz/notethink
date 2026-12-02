import { parseLineTags, findLineTags, resolveNamespacedTag } from "./linetagops";
import type { DividerStyle, MdastNode, NoteDivider, NoteProps, TextPosition } from "../types/NoteProps";

/**
 * Divider lines: a plain Markdown line of the form `--- label ---` (single rule), `___ label ___`
 * (single), `=== label ===` (double) or `--- - label ---` (dashed, which may close with `- ---` or
 * `--- -`), optionally followed by a linetag block, that sits between two stories of a board. It is a paragraph, not a thematic break, because text
 * follows the opening dashes. A divider ends the heading above it, so it is never folded into any
 * body, and it is drawn as a labelled rule between the cards either side of it. The dividers
 * with a meaning are the build target line, `--- build target --- [](?nt_divider=build-target)`, and the batch line, `--- batch --- [](?nt_divider=batch)`.
 */

// one line only: `.` does not cross a newline, so a paragraph of several lines is never a divider
export const DIVIDER_LINE = /^(?:---[ \t]+-[ \t]+(\S.*?)[ \t]+(?:-[ \t]+---|---(?:[ \t]+-)?)|---[ \t]+(\S.*?)[ \t]+---|___[ \t]+(\S.*?)[ \t]+___|===[ \t]+(\S.*?)[ \t]+===)[ \t]*(\[\]\(\?[^)]*\))?[ \t]*$/;

// the heading depth of a story; a heading deeper than this inside a story is one of its sections
export const STORY_HEADING_DEPTH = 3;

export const BUILD_TARGET_LABEL = 'build target';
export const BUILD_TARGET_DIVIDER_VALUE = 'build-target';
const BATCH_LABEL = 'batch';
const BATCH_DIVIDER_VALUE = 'batch';

/** whether one line of text is a divider line */
export function isDividerLine(line: string): boolean {
    return DIVIDER_LINE.test(line);
}

/** whether a divider is the build target line: its label in any case, or its `nt_divider` linetag */
export function isBuildTargetDivider(label: string, linetags: NoteDivider['linetags']): boolean {
    return label.trim().toLowerCase() === BUILD_TARGET_LABEL || resolveNamespacedTag(linetags, 'divider')?.value === BUILD_TARGET_DIVIDER_VALUE;
}

/** whether a divider is the batch line, which marks the stories being built now: its label in any case, or its `nt_divider` linetag; a build target line is never one */
export function isBatchDivider(label: string, linetags: NoteDivider['linetags']): boolean {
    if (isBuildTargetDivider(label, linetags)) { return false; }
    return label.trim().toLowerCase() === BATCH_LABEL || resolveNamespacedTag(linetags, 'divider')?.value === BATCH_DIVIDER_VALUE;
}

/**
 * Reads a divider from the text of one paragraph, or undefined when the paragraph is not one. `offset`
 * and `line` place the paragraph in its file; `note_seq` binds the line's linetags to the heading it ends.
 */
export function parseDividerLine(text: string, start: TextPosition, end: TextPosition, note_seq: number, depth: number): NoteDivider | undefined {
    const match = DIVIDER_LINE.exec(text);
    if (!match) { return undefined; }
    const label = match[1] ?? match[2] ?? match[3] ?? match[4];
    const style: DividerStyle = match[1] !== undefined ? 'dashed' : match[4] !== undefined ? 'double' : 'single';
    const tag_text = match[5] ? findLineTags(text) : '';
    const linetags = tag_text ? parseLineTags(tag_text, note_seq) : undefined;
    return {
        label,
        style,
        build_target: isBuildTargetDivider(label, linetags),
        batch: isBatchDivider(label, linetags),
        depth,
        position: { start, end },
        ...(linetags ? { linetags, linetags_from: start.offset + text.length - tag_text.length } : {}),
    };
}

/** the source offset a note starts at: its own file's coordinates, even when a folder view has merged files */
function sourceStartOffset(note: NoteProps): number {
    return note.origin?.source_position?.start.offset ?? note.position?.start.offset ?? -1;
}

/**
 * The dividers to draw among a list of cards, as a list with one entry per gap: entry `i` holds the
 * dividers drawn before card `i`, and the last entry those after the final card. A divider is read from
 * any card of its file, whichever group the story above it sits in, and separates the cards of its own
 * file and heading depth by file position. It falls after the last card of its file above it when there
 * is one, else before the first card of its file below it, the slot the ship line and the build target
 * drag choose too, so cards of other files between them do not part them. A list sorted away from file
 * order draws none, since position says nothing there.
 */
export function dividersForNotes(notes: ReadonlyArray<NoteProps | undefined>): NoteDivider[][] {
    const gaps: NoteDivider[][] = Array.from({ length: notes.length + 1 }, () => []);
    placedDividers(notes).forEach(placed => { gaps[placed.slot].push(placed.divider); });
    return gaps;
}

/**
 * A divider placed among a list of cards: the gap it is drawn in (see dividersForNotes) and the file it was
 * written in, as the `doc_id` the cards of that file carry.
 */
export interface PlacedDivider {
    divider: NoteDivider;
    slot: number;
    doc_id: string | undefined;
}

/** every divider among a list of cards with the gap it is drawn in, in file order, the one placement dividersForNotes and the build target drag share */
export function placedDividers(notes: ReadonlyArray<NoteProps | undefined>): PlacedDivider[] {
    const placed: PlacedDivider[] = [];
    const found = new Map<string, { divider: NoteDivider; doc_id: string | undefined }>();
    for (const note of notes) {
        for (const divider of note?.file_dividers ?? []) {
            const key = `${note?.origin?.doc_id ?? ''}|${divider.position.start.offset}`;
            if (!found.has(key)) { found.set(key, { divider, doc_id: note?.origin?.doc_id }); }
        }
    }
    const ordered = Array.from(found.values()).sort((a, b) => a.divider.position.start.offset - b.divider.position.start.offset);
    for (const { divider, doc_id } of ordered) {
        const above: number[] = [];
        const below: number[] = [];
        notes.forEach((note, index) => {
            if (!note || note.origin?.doc_id !== doc_id || note.type !== 'heading' || note.depth !== divider.depth) { return; }
            (sourceStartOffset(note) < divider.position.start.offset ? above : below).push(index);
        });
        if (above.length > 0 && below.length > 0 && above[above.length - 1] > below[0]) { continue; }
        // another file's card in the way is stepped over, as the ship line steps over it
        const unoccupied = (from: number, to: number): boolean => notes.slice(from, to).every(note => !note || note.origin?.doc_id !== doc_id);
        if (above.length > 0 && (below.length > 0 || unoccupied(above[above.length - 1] + 1, notes.length))) { placed.push({ divider, slot: above[above.length - 1] + 1, doc_id }); }
        else if (below.length > 0 && unoccupied(0, below[0])) { placed.push({ divider, slot: below[0], doc_id }); }
    }
    return placed;
}

/** whether any divider is drawn among a note's body items, which is when the body is laid out with its dividers as rules */
export function hasDividersAmong(items: ReadonlyArray<NoteProps | MdastNode>): boolean {
    return dividersForNotes(items.map(item => ('seq' in item && item.seq !== undefined ? item as NoteProps : undefined))).some(gap => gap.length > 0);
}
