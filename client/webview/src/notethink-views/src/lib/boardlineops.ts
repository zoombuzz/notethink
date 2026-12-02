import { normaliseActivityPath, storyKeyForNote, type ActivityStoryKey } from "./agentactivityops";
import { hasBoardFiles } from "./coordinatorops";
import { placedDividers } from "./dividerops";
import { isStoryNote } from "./progressops";
import type { ActivityBoardLines } from "../types/AgentActivity";
import type { NoteDivider, NoteProps } from "../types/NoteProps";

/**
 * The ship line across a view of a board's stories, and the build target line the view can move: the pure
 * half. The ship line marks the end of the unbroken run of stories from the top of the board that have
 * passed the release gate (not drawn when the first story has not). The build target line is written in
 * the board and drawn as an authored divider (see dividerops); this module answers where it may be dropped
 * and what dropping it would do. Both belong to the view, not to a card, so it answers one question for any
 * view: given the stories it shows in order, which lines are drawn before each of them and after the last.
 *
 * The host computes each board file's lines from the board itself and sends them as a count of the
 * board's stories above each line (`build_after` for the written build target line, `ship_after`) beside
 * the board's story ids, and a story is placed on the board by its document path and id. A view that has
 * been sorted away from board order, or that shows no story of a listed board, draws no ship line and
 * moves no build target line, because position there says nothing about the board.
 */

/**
 * What a drawn line says: the ship line, the build target line drawn at the top of a board that has none
 * written (`top`), or a divider line the author wrote between two stories, which carries its own label (the
 * build target and batch lines are such dividers). `top` is its own kind, not a divider, because the file
 * holds no line for it: it has no position in the text, and nothing in a card's file_dividers may stand
 * for it.
 */
export type BoardLineMark = 'ship' | 'top' | NoteDivider;

/** the line slots for a list of cards: slot `i` holds the lines drawn before card `i`, and the last slot those after the final card */
export type BoardLineSlots = BoardLineMark[][];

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

/** the position of the first story card of a list, the top of its column */
function firstStoryPosition(keys: ReadonlyArray<ActivityStoryKey | undefined>): number {
    return Math.max(keys.findIndex(key => key !== undefined), 0);
}

/** the slot of a line with `after` stories at or above it: after the last card above it, or before the first story card when every card is below it */
function slotAfter(placed: ReadonlyArray<PlacedCard>, after: number): number {
    const above = placed.filter(entry => entry.board_index < after);
    return above.length > 0 ? above[above.length - 1].position + 1 : placed[0].position;
}

// the marker that ends a project folder in a board's path
const BOARD_PATH_MARKER = 'docstech/users/';

// the project folder of a board: its path before `docstech/users/`, '' when the folder window is the repo
function projectFolder(board: ActivityBoardLines): string {
    const path = normaliseActivityPath(board.doc_path);
    if (path.startsWith(BOARD_PATH_MARKER)) { return ''; }
    const at = path.indexOf(`/${BOARD_PATH_MARKER}`);
    return at >= 0 ? path.slice(0, at) : path.slice(0, Math.max(path.lastIndexOf('/'), 0));
}

// whether a file lies inside a project folder, every file lying inside the empty folder
function folderContains(folder: string, doc_path: string): boolean {
    return folder === '' || normaliseActivityPath(doc_path).startsWith(`${folder}/`);
}

/**
 * The first board holding one of the cards, or the project's board, with its cards in list order and
 * whether they appear in board order, or undefined when no listed board holds a card. The project's
 * board is the listed board holding a card whose project folder contains the file of every story card of
 * the list, the shallowest folder first, and the first in path order where two boards share it; a list
 * that no board contains belongs to several projects, so it takes the first board holding a card.
 */
function placeCards(keys: ReadonlyArray<ActivityStoryKey | undefined>, boards: ReadonlyArray<ActivityBoardLines>): { board: ActivityBoardLines; placed: PlacedCard[]; ordered: boolean } | undefined {
    const place = (board: ActivityBoardLines): { board: ActivityBoardLines; placed: PlacedCard[]; ordered: boolean } | undefined => {
        const indices = boardIndices(board, keys);
        const placed = indices.map((board_index, position) => ({ board_index, position })).filter(entry => entry.board_index >= 0);
        if (placed.length === 0) { return undefined; }
        return { board, placed, ordered: !placed.some((entry, i) => i > 0 && entry.board_index < placed[i - 1].board_index) };
    };
    const files = keys.filter((key): key is ActivityStoryKey => key !== undefined).map(key => key.doc_path);
    const own = boards
        .filter(board => board.doc_path && files.every(file => folderContains(projectFolder(board), file)))
        .sort((a, b) => projectFolder(a).split('/').filter(Boolean).length - projectFolder(b).split('/').filter(Boolean).length || normaliseActivityPath(a.doc_path).localeCompare(normaliseActivityPath(b.doc_path)));
    for (const board of [...own, ...boards]) {
        const found = place(board);
        if (found) { return found; }
    }
    return undefined;
}

/** the first board holding one of the cards, with its cards in list order, or undefined when the lines say nothing about this list (no board, or the cards are out of board order) */
function boardOfCards(keys: ReadonlyArray<ActivityStoryKey | undefined>, boards: ReadonlyArray<ActivityBoardLines>): { board: ActivityBoardLines; placed: PlacedCard[] } | undefined {
    const found = placeCards(keys, boards);
    return found && found.ordered ? { board: found.board, placed: found.placed } : undefined;
}

/**
 * The board whose file holds no build target line when the list is one project's (see placeCards), which
 * is when the list draws a build target line at its top, and whether the cards are in board order (a
 * line drawn among cards sorted away from it cannot be moved). Cards of other files of the project are
 * stepped over. Undefined for a list that belongs to several projects, since its top is the top of no board.
 */
function boardWithoutLine(keys: ReadonlyArray<ActivityStoryKey | undefined>, boards: ReadonlyArray<ActivityBoardLines>): { board: ActivityBoardLines; placed: PlacedCard[]; ordered: boolean } | undefined {
    const found = placeCards(keys, boards);
    if (!found || typeof found.board.build_after === 'number') { return undefined; }
    const files = keys.filter((key): key is ActivityStoryKey => key !== undefined).map(key => key.doc_path);
    if (!files.every(file => folderContains(projectFolder(found.board), file))) { return undefined; }
    return found;
}

/**
 * A build target line written in a board file, as the cards of the list place it: the slot it is drawn in and
 * the offset it begins at in that file and the path of its file. It comes from the parsed file, which is current the moment a move lands, where the
 * board's lines come from the host's activity snapshot, which follows.
 */
export interface WrittenBuildLine {
    slot: number;
    offset: number;
    doc_path: string;
}

// the written line of a board's file, the lowest where the list shows several
function writtenLineOf(board: ActivityBoardLines, written: ReadonlyArray<WrittenBuildLine>): WrittenBuildLine | undefined {
    const own = written.filter(line => normaliseActivityPath(line.doc_path) === normaliseActivityPath(board.doc_path));
    return own.length > 0 ? own[own.length - 1] : undefined;
}

/**
 * The ship line to draw among a list of cards, as slots (see BoardLineSlots), empty throughout when none
 * applies. The board is the first one that holds one of the cards; cards that are not stories
 * of that board are stepped over. The line is drawn only when the board's stories appear in board order:
 * otherwise position says nothing, and nothing is drawn.
 *
 * A line with `n` stories at or above it falls after the last card whose board index is below `n`. When
 * every card sits below it, it falls before the first story card (a group whose cards all sit below the
 * line draws it first), and when every card sits above it, after the last (so it draws last). A ship
 * line that marks no story is not drawn.
 */
export function boardLineSlots(keys: ReadonlyArray<ActivityStoryKey | undefined>, boards: ReadonlyArray<ActivityBoardLines>, written: ReadonlyArray<WrittenBuildLine> = []): BoardLineSlots {
    const slots: BoardLineSlots = Array.from({ length: keys.length + 1 }, () => []);
    const found = boardOfCards(keys, boards);
    if (found && found.board.ship_after > 0) { slots[slotAfter(found.placed, found.board.ship_after)].push('ship'); }
    // a board with no written build target line shows one before its first card, in board order or not
    const top = boardWithoutLine(keys, boards);
    if (top && !writtenLineOf(top.board, written)) { slots[firstStoryPosition(keys)].push('top'); }
    return slots;
}

/**
 * One place the build target line can be dropped: the gap before item `slot` of the list (the last slot is after
 * the final item), where `after` stories of the board sit above it.
 */
export interface BuildLineGap {
    slot: number;
    after: number;
}

/**
 * What moves the build target line of a group of cards: the board it is drawn from, the gaps it can be
 * dropped into (never above the ship line or a story in flight), the gap it sits in now, and where to send
 * the move. `current` is undefined when the line sits above every gap it may take.
 * - item_count: how many items the list holds, so its last gap has the slot `item_count`
 * - line_after: how many stories of the board sit above the written line, 0 for the top line
 * - line_slot: the slot of the list the line is drawn in, which is where the drag is mounted
 * - line_offset: where the written line begins in its file, undefined when the file shows no line, which is how a move is seen to have landed whichever group draws it
 * - insert: whether the line is the top line of a board that has none written, so a move writes it into the file
 */
export interface BuildLineDrag {
    board: ActivityBoardLines;
    item_count: number;
    gaps: BuildLineGap[];
    current: BuildLineGap | undefined;
    line_after: number;
    line_slot: number;
    line_offset: number | undefined;
    insert: boolean;
    post_message: ((message: Record<string, unknown>) => void) | undefined;
}

/**
 * The drop gaps of a list of cards, or undefined when the board is not listed or the list draws no movable
 * line (the top line included, for a board with none written). A gap's count is the board index of the
 * last story card above it plus one (the first story card's own index for a gap above every
 * card), so a drop in a group that shows only some of a board's stories counts the stories it can see. Gaps
 * that would put the line above the board's floor are left out, and two gaps with one count keep the first.
 */
export function buildLineDragFor(keys: ReadonlyArray<ActivityStoryKey | undefined>, boards: ReadonlyArray<ActivityBoardLines>, post_message?: (message: Record<string, unknown>) => void, written: ReadonlyArray<WrittenBuildLine> = []): BuildLineDrag | undefined {
    const found = placeCards(keys, boards);
    if (!found || !found.ordered) { return undefined; }
    const { board, placed } = found;
    const top = boardWithoutLine(keys, boards);
    const file_line = writtenLineOf(board, written);
    const insert = !!top && !file_line;
    const floor = typeof board.floor_after === 'number' ? board.floor_after : board.ship_after;
    const gaps: BuildLineGap[] = [];
    const afterAt = (slot: number): number => {
        const above = placed.filter(entry => entry.position < slot);
        return above.length > 0 ? above[above.length - 1].board_index + 1 : placed[0].board_index;
    };
    // the parsed file says where the line is; the snapshot's count is the fallback until a file shows it
    const snapshot_after = typeof board.build_after === 'number' ? board.build_after : undefined;
    if (!insert && !file_line && snapshot_after === undefined) { return undefined; }
    // the snapshot's count is the board's own where it agrees with the file; where it lags, the group counts what it sees
    const line_after = insert ? 0 : file_line ? (snapshot_after !== undefined && slotAfter(placed, snapshot_after) === file_line.slot ? snapshot_after : afterAt(file_line.slot)) : snapshot_after ?? 0;
    for (let slot = 0; slot <= keys.length; slot += 1) {
        const after = afterAt(slot);
        if (after < floor || gaps.some(gap => gap.after === after)) { continue; }
        gaps.push({ slot, after });
    }
    const line_slot = insert ? firstStoryPosition(keys) : file_line ? file_line.slot : slotAfter(placed, line_after);
    // a gap beside another file's card shares its count with the gap before it, and the list keeps that one
    const line_gap = afterAt(line_slot);
    return { board, item_count: keys.length, gaps, current: gaps.find(gap => gap.slot === line_slot) ?? gaps.find(gap => gap.after === line_gap), line_after, line_slot, line_offset: file_line?.offset, insert, post_message };
}

/** the build target lines written in the files of a list of notes, each with the slot it is drawn in and its file's path */
export function writtenBuildLines(notes: ReadonlyArray<NoteProps | undefined>, fallback_doc_path?: string): WrittenBuildLine[] {
    const lines: WrittenBuildLine[] = [];
    for (const placed of placedDividers(notes)) {
        if (!placed.divider.build_target) { continue; }
        const owner = notes.find(note => note && note.origin?.doc_id === placed.doc_id);
        const doc_path = storyKeyForNote(owner, fallback_doc_path)?.doc_path;
        if (doc_path) { lines.push({ slot: placed.slot, offset: placed.divider.position.start.offset, doc_path }); }
    }
    return lines;
}

/** the drop gaps of a list of notes, which may be any mix of stories and other items */
export function buildLineDragForNotes(notes: ReadonlyArray<NoteProps | undefined>, boards: ReadonlyArray<ActivityBoardLines>, fallback_doc_path?: string, post_message?: (message: Record<string, unknown>) => void): BuildLineDrag | undefined {
    return buildLineDragFor(storyKeysForNotes(notes, fallback_doc_path), boards, post_message, writtenBuildLines(notes, fallback_doc_path));
}

/** the story key of each note, undefined for one that is not a story or has no document path to join on */
export function storyKeysForNotes(notes: ReadonlyArray<NoteProps | undefined>, fallback_doc_path?: string): Array<ActivityStoryKey | undefined> {
    return notes.map(note => (note && isStoryNote(note) ? storyKeyForNote(note, fallback_doc_path) : undefined));
}

/** the line slots for a list of notes, which may be any mix of stories and other items, with the dividers the stories carry (the build target line among them) laid among them */
export function boardLineSlotsForNotes(notes: ReadonlyArray<NoteProps | undefined>, boards: ReadonlyArray<ActivityBoardLines>, fallback_doc_path?: string): BoardLineSlots {
    const slots = boardLineSlots(storyKeysForNotes(notes, fallback_doc_path), boards, writtenBuildLines(notes, fallback_doc_path));
    // an authored divider is drawn after any board line in its gap, and needs no board to be listed
    placedDividers(notes).forEach(placed => { slots[placed.slot].push(placed.divider); });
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
