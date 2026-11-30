import { normaliseActivityPath, storyKeyForNote, type ActivityStoryKey } from "./agentactivityops";
import { hasBoardFiles } from "./coordinatorops";
import { dividersForNotes } from "./dividerops";
import { isStoryNote } from "./progressops";
import type { ActivityBoardLines } from "../types/AgentActivity";
import type { NoteDivider, NoteProps } from "../types/NoteProps";

/**
 * The build and ship lines across a view of a board's stories: the pure half. The ship line marks the end
 * of the unbroken run of stories from the top of the board that have passed the release gate (not drawn
 * when the first story has not). The build line marks the last story the coordinator will build if left to
 * run, and never sits above the ship line: with nothing left to build it is drawn as the idle line,
 * directly under the ship line, or at the top of the group when there is no ship line. Both belong to the
 * view, not to a card, so this module answers one question for any view: given the stories it shows in
 * order, which lines are drawn before each of them and after the last. The build line can be moved, so it
 * also answers where it may be dropped and what dropping it would do.
 *
 * The host computes each board file's lines from the board itself and sends them as a count of the
 * board's stories at or above each line (`build_after`, `ship_after`) beside the board's story ids, and a
 * story is placed on the board by its document path and id. A view that has been sorted away from board
 * order, or that shows no story of a listed board, draws nothing, because position there says nothing
 * about the board.
 */

// ship first, so where both share a gap the build line is drawn under the ship line
export const BOARD_LINE_KINDS = ['ship', 'build'] as const;
export type BoardLineKind = typeof BOARD_LINE_KINDS[number];

/**
 * What a drawn line says: the two kinds, `idle`, the solid line at the top of a group when the
 * board has nothing for its coordinator to build (drawn as the build line, with words of its own), or a
 * divider line the author wrote between two stories, which carries its own label.
 */
export type BoardLineMark = BoardLineKind | 'idle' | NoteDivider;

/** the line slots for a list of cards: slot `i` holds the lines drawn before card `i`, and the last slot those after the final card */
export type BoardLineSlots = BoardLineMark[][];

/** how many stories sit at or above a line, 0 when the board has none to mark */
function linePosition(board: ActivityBoardLines, kind: BoardLineKind): number {
    const position = kind === 'build' ? board.build_after : board.ship_after;
    return typeof position === 'number' && Number.isFinite(position) ? position : 0;
}

/**
 * The board index of each key on a board, -1 for a key on another board or not a story of it. Stories
 * sharing one id are told apart by order: the first card carrying the id takes the board's first story with
 * it, the next card its next, and a card beyond the board's last one takes the last, so a repeated id
 * neither breaks the board order nor loses the lines.
 */
function boardIndices(board: ActivityBoardLines, keys: ReadonlyArray<ActivityStoryKey | undefined>): number[] {
    const taken = new Map<string, number>();
    return keys.map(key => {
        if (!key || !board.doc_path || normaliseActivityPath(board.doc_path) !== normaliseActivityPath(key.doc_path)) { return -1; }
        const occurrences: number[] = [];
        board.story_ids.forEach((id, index) => { if (id === key.id) { occurrences.push(index); } });
        if (occurrences.length === 0) { return -1; }
        const used = taken.get(key.id) ?? 0;
        taken.set(key.id, used + 1);
        return occurrences[Math.min(used, occurrences.length - 1)];
    });
}

// where each placed card is: its position in the list and its index on the board
interface PlacedCard {
    board_index: number;
    position: number;
}

/** the slot of a line with `after` stories at or above it: after the last card above it, or before the first story card when every card is below it */
function slotAfter(placed: ReadonlyArray<PlacedCard>, after: number): number {
    const above = placed.filter(entry => entry.board_index < after);
    return above.length > 0 ? above[above.length - 1].position + 1 : placed[0].position;
}

/** the first board holding one of the cards, with its cards in list order, or undefined when the lines say nothing about this list (no board, or the cards are out of board order) */
function boardOfCards(keys: ReadonlyArray<ActivityStoryKey | undefined>, boards: ReadonlyArray<ActivityBoardLines>): { board: ActivityBoardLines; placed: PlacedCard[] } | undefined {
    for (const board of boards) {
        const indices = boardIndices(board, keys);
        const placed = indices.map((board_index, position) => ({ board_index, position })).filter(entry => entry.board_index >= 0);
        if (placed.length === 0) { continue; }
        if (placed.some((entry, i) => i > 0 && entry.board_index < placed[i - 1].board_index)) { return undefined; }
        return { board, placed };
    }
    return undefined;
}

/**
 * The lines to draw among a list of cards, as slots (see BoardLineSlots), empty throughout when none
 * applies. The board is the first one that holds one of the cards; cards that are not stories
 * of that board are stepped over. Lines are drawn only when the board's stories appear in board order:
 * otherwise position says nothing, and nothing is drawn.
 *
 * A line with `n` stories at or above it falls after the last card whose board index is below `n`. When
 * every card sits below it, it falls before the first story card (a group whose cards all sit below the
 * line draws it first), and when every card sits above it, after the last (so it draws last). A ship
 * line that marks no story is not drawn. A build line with nothing below the ship line to build is drawn
 * as `idle`, at the ship line when there is one and before the first story card of the group when there is
 * not, because a board with nothing to build is where a coordinator has room.
 */
export function boardLineSlots(keys: ReadonlyArray<ActivityStoryKey | undefined>, boards: ReadonlyArray<ActivityBoardLines>): BoardLineSlots {
    const slots: BoardLineSlots = Array.from({ length: keys.length + 1 }, () => []);
    const found = boardOfCards(keys, boards);
    if (!found) { return slots; }
    const { board, placed } = found;
    for (const kind of BOARD_LINE_KINDS) {
        const after = linePosition(board, kind);
        const mark: BoardLineMark = kind === 'build' && board.build_after <= board.ship_after ? 'idle' : kind;
        if (after <= 0) {
            if (mark === 'idle') { slots[placed[0].position].push('idle'); }
            continue;
        }
        slots[slotAfter(placed, after)].push(mark);
    }
    return slots;
}

/**
 * One place the build line can be dropped: the gap before item `slot` of the list (the last slot is after
 * the final item), where `after` stories of the board sit above it.
 */
export interface BuildLineGap {
    slot: number;
    after: number;
}

/**
 * What moves the build line of a group of cards: the board it is drawn from, the gaps it can be dropped
 * into (never above the ship line or a story in flight), the gap it sits in now, and where to send the
 * move. `current` is undefined when the line sits above every gap it may take.
 * - item_count: how many items the list holds, so its last gap has the slot `item_count`
 */
export interface BuildLineDrag {
    board: ActivityBoardLines;
    item_count: number;
    gaps: BuildLineGap[];
    current: BuildLineGap | undefined;
    post_message: ((message: Record<string, unknown>) => void) | undefined;
}

/**
 * The drop gaps of a list of cards, or undefined when no line is drawn for it. A gap's count is the board
 * index of the last story card above it plus one (the first story card's own index for a gap above every
 * card), so a drop in a group that shows only some of a board's stories counts the stories it can see. Gaps
 * that would put the line above the board's floor are left out, and two gaps with one count keep the first.
 */
export function buildLineDragFor(keys: ReadonlyArray<ActivityStoryKey | undefined>, boards: ReadonlyArray<ActivityBoardLines>, post_message?: (message: Record<string, unknown>) => void): BuildLineDrag | undefined {
    const found = boardOfCards(keys, boards);
    if (!found) { return undefined; }
    const { board, placed } = found;
    const floor = typeof board.floor_after === 'number' ? board.floor_after : board.ship_after;
    const gaps: BuildLineGap[] = [];
    for (let slot = 0; slot <= keys.length; slot += 1) {
        const above = placed.filter(entry => entry.position < slot);
        const after = above.length > 0 ? above[above.length - 1].board_index + 1 : placed[0].board_index;
        if (after < floor || gaps.some(gap => gap.after === after)) { continue; }
        gaps.push({ slot, after });
    }
    const current_slot = slotAfter(placed, board.build_after);
    return { board, item_count: keys.length, gaps, current: gaps.find(gap => gap.slot === current_slot), post_message };
}

/** the drop gaps of a list of notes, which may be any mix of stories and other items */
export function buildLineDragForNotes(notes: ReadonlyArray<NoteProps | undefined>, boards: ReadonlyArray<ActivityBoardLines>, fallback_doc_path?: string, post_message?: (message: Record<string, unknown>) => void): BuildLineDrag | undefined {
    return buildLineDragFor(storyKeysForNotes(notes, fallback_doc_path), boards, post_message);
}

/**
 * What dropping the build line with `after` stories above it would build: the stories between the ship
 * line and the drop that a coordinator will build (those it has, and those the drop hands over), and the
 * titles of the ones it will not, which wait on the operator, a convoy or another machine. A story that
 * has passed the release gate is neither.
 */
export function previewBuildMove(board: ActivityBoardLines, after: number): { count: number; parked: string[] } {
    let count = 0;
    const parked: string[] = [];
    for (let index = board.ship_after; index < Math.min(after, board.story_states.length); index += 1) {
        const state = board.story_states[index];
        if (state === 'parked') { parked.push(board.story_titles[index] ?? board.story_ids[index]); }
        else if (state !== 'built') { count += 1; }
    }
    return { count, parked };
}

/** the story key of each note, undefined for one that is not a story or has no document path to join on */
export function storyKeysForNotes(notes: ReadonlyArray<NoteProps | undefined>, fallback_doc_path?: string): Array<ActivityStoryKey | undefined> {
    return notes.map(note => (note && isStoryNote(note) ? storyKeyForNote(note, fallback_doc_path) : undefined));
}

/** the line slots for a list of notes, which may be any mix of stories and other items, with the dividers the stories carry laid among them */
export function boardLineSlotsForNotes(notes: ReadonlyArray<NoteProps | undefined>, boards: ReadonlyArray<ActivityBoardLines>, fallback_doc_path?: string): BoardLineSlots {
    const slots = boardLineSlots(storyKeysForNotes(notes, fallback_doc_path), boards);
    // an authored divider is drawn after any board line in its gap, and needs no board to be listed
    dividersForNotes(notes).forEach((gap, index) => { slots[index].push(...gap); });
    return slots;
}

/** whether any note is a story of a board file, which is what makes the lines worth asking the host for; a path check only, so it is cheap to run on every render */
export function hasBoardStories(notes: ReadonlyArray<NoteProps | undefined>, fallback_doc_path?: string): boolean {
    return notes.some(note => !!note && note.seq !== undefined && isStoryNote(note) && hasBoardFiles([normaliseActivityPath(note.origin?.relative_path ?? fallback_doc_path)]));
}

/** whether a slot list draws any line at all */
export function hasAnyBoardLine(slots: BoardLineSlots): boolean {
    return slots.some(slot => slot.length > 0);
}
