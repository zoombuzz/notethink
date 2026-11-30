import { boardLineSlots, boardLineSlotsForNotes, buildLineDragFor, buildLineDragForNotes, hasAnyBoardLine, hasBoardStories, previewBuildMove, storyKeysForNotes } from './boardlineops';
import type { ActivityBoardLines } from '../types/AgentActivity';
import type { NoteProps } from '../types/NoteProps';

const BOARD_PATH = 'demo/docstech/users/dev/todo.md';

function board(build_after: number, ship_after: number, ids = ['a', 'b', 'c', 'd', 'e'], floor_after = ship_after): ActivityBoardLines {
    return { doc_path: BOARD_PATH, story_ids: ids, story_titles: ids.map(id => id.toUpperCase()), story_states: ids.map(() => 'unsent'), build_after, ship_after, floor_after };
}

function keys(...ids: string[]): Array<{ doc_path: string; id: string }> {
    return ids.map(id => ({ doc_path: BOARD_PATH, id }));
}

describe('boardLineSlots', () => {
    it('places a line after the last card at or above it', () => {
        const slots = boardLineSlots(keys('a', 'b', 'c', 'd', 'e'), [board(4, 2)]);
        expect(slots[2]).toEqual(['ship']);
        expect(slots[4]).toEqual(['build']);
        expect(slots.flat()).toHaveLength(2);
    });

    it('stacks both lines in one slot, ship first, when nothing is left to build below the ship line', () => {
        const slots = boardLineSlots(keys('a', 'b', 'c'), [board(2, 2)]);
        expect(slots[2]).toEqual(['ship', 'idle']);
    });

    it('draws the build line itself, not the idle line, in the ship line gap when stories below it are left to build', () => {
        expect(boardLineSlots(keys('a', 'b', 'c'), [board(3, 2)]).map(slot => slot.join('+'))).toEqual(['', '', 'ship', 'build']);
    });

    it('draws a line last in a group whose cards all sit above it', () => {
        const slots = boardLineSlots(keys('a', 'b'), [board(4, 0)]);
        expect(slots[2]).toEqual(['build']);
    });

    it('draws a line first in a group whose cards all sit below it', () => {
        const slots = boardLineSlots(keys('d', 'e'), [board(2, 0)]);
        expect(slots[0]).toEqual(['build']);
    });

    it('draws nothing in an empty group and no ship line for a line that marks no story', () => {
        expect(hasAnyBoardLine(boardLineSlots([], [board(2, 2)]))).toBe(false);
        expect(boardLineSlots(keys('a', 'b'), [board(2, 0)]).flat()).toEqual(['build']);
    });

    it('draws the idle line before the first story card when the board has nothing to build', () => {
        const slots = boardLineSlots(keys('a', 'b'), [board(0, 0)]);
        expect(slots[0]).toEqual(['idle']);
        expect(slots.flat()).toHaveLength(1);
    });

    it('draws the idle line before the first story card of each group, whichever stories it holds', () => {
        expect(boardLineSlots(keys('c', 'd'), [board(0, 0)])[0]).toEqual(['idle']);
        expect(boardLineSlots([undefined, ...keys('d', 'e')], [board(0, 0)])[1]).toEqual(['idle']);
    });

    it('stacks the idle line under a ship line that also falls before the first card', () => {
        expect(boardLineSlots(keys('d', 'e'), [board(3, 3)])[0]).toEqual(['ship', 'idle']);
        expect(boardLineSlots(keys('a', 'b', 'c'), [board(2, 2)]).map(slot => slot.join('+'))).toEqual(['', '', 'ship+idle', '']);
    });

    it('never draws the build line above the ship line, even from a board entry that reports it so', () => {
        const slots = boardLineSlots(keys('a', 'b', 'c'), [board(0, 2)]);
        expect(slots.map(slot => slot.join('+'))).toEqual(['idle', '', 'ship', '']);
    });

    it('draws no idle line for a view with no matching board, one out of board order or an entry with no positions', () => {
        expect(hasAnyBoardLine(boardLineSlots(keys('a', 'b'), []))).toBe(false);
        expect(hasAnyBoardLine(boardLineSlots([{ doc_path: 'other/todo.md', id: 'a' }], [board(0, 0)]))).toBe(false);
        expect(hasAnyBoardLine(boardLineSlots(keys('b', 'a'), [board(0, 0)]))).toBe(false);
    });

    it('draws nothing when the cards are not in board order', () => {
        expect(hasAnyBoardLine(boardLineSlots(keys('c', 'a', 'b'), [board(2, 3)]))).toBe(false);
    });

    it('steps over cards that are not stories of the board and places by the story cards', () => {
        const mixed = [undefined, ...keys('a'), { doc_path: 'other/todo.md', id: 'zzz' }, ...keys('b', 'c')];
        const slots = boardLineSlots(mixed, [board(2, 0)]);
        expect(slots[4]).toEqual(['build']);
    });

    it('draws nothing for a view showing no story of a listed board', () => {
        expect(hasAnyBoardLine(boardLineSlots([{ doc_path: 'other/todo.md', id: 'a' }], [board(2, 2)]))).toBe(false);
        expect(hasAnyBoardLine(boardLineSlots(keys('a'), []))).toBe(false);
    });

    it('reads a board entry with no positions as having no lines', () => {
        const bare = { doc_path: BOARD_PATH, story_ids: ['a', 'b'] } as unknown as ActivityBoardLines;
        expect(hasAnyBoardLine(boardLineSlots(keys('a', 'b'), [bare]))).toBe(false);
    });

    it('matches a document path spelled with a leading dot-slash', () => {
        const slots = boardLineSlots([{ doc_path: `./${BOARD_PATH}`, id: 'a' }, { doc_path: BOARD_PATH, id: 'b' }], [board(1, 0)]);
        expect(slots[1]).toEqual(['build']);
    });

    it('uses the first board that holds a card when the view mixes boards', () => {
        const other = { ...board(1, 1), doc_path: 'other/todo.md' };
        const slots = boardLineSlots([{ doc_path: 'other/todo.md', id: 'a' }, ...keys('b')], [board(2, 2), other]);
        expect(slots[2]).toEqual(['ship', 'idle']);
        expect(slots[0]).toEqual([]);
    });
});

describe('boardLineSlots with a repeated story id', () => {
    const repeated = (build_after: number, ship_after: number): ActivityBoardLines => board(build_after, ship_after, ['a', 'dup', 'b', 'dup', 'c']);

    it('keeps the lines and tells the two stories apart by order', () => {
        const slots = boardLineSlots(keys('a', 'dup', 'b', 'dup', 'c'), [repeated(4, 2)]);
        expect(slots[2]).toEqual(['ship']);
        expect(slots[4]).toEqual(['build']);
    });

    it('places a line between the two stories that share an id', () => {
        const slots = boardLineSlots(keys('a', 'dup', 'b', 'dup', 'c'), [repeated(3, 0)]);
        expect(slots[3]).toEqual(['build']);
        expect(slots.flat()).toHaveLength(1);
    });

    it('keeps the lines when the repeated stories sit side by side or are shown only once', () => {
        const side_by_side = board(2, 0, ['dup', 'dup', 'b']);
        expect(boardLineSlots(keys('dup', 'dup', 'b'), [side_by_side])[2]).toEqual(['build']);
        expect(boardLineSlots(keys('dup', 'b'), [side_by_side])[1]).toEqual(['build']);
    });

    it('still draws nothing when the cards are out of board order', () => {
        expect(hasAnyBoardLine(boardLineSlots(keys('b', 'dup', 'a'), [repeated(3, 2)]))).toBe(false);
    });
});

function story(title: string, fields: Partial<NoteProps> = {}): NoteProps {
    return { seq: 1, type: 'heading', level: 3, headline_raw: title, origin: { relative_path: BOARD_PATH }, ...fields } as unknown as NoteProps;
}

describe('story notes', () => {
    it('keys each heading by its board path and slug and leaves other notes keyless', () => {
        const notes = [story('Alpha story'), { ...story('Para'), type: 'paragraph' } as unknown as NoteProps];
        expect(storyKeysForNotes(notes)).toEqual([{ doc_path: BOARD_PATH, id: 'alpha-story' }, undefined]);
    });

    it('draws the lines among notes through their story ids', () => {
        const notes = [story('A', { seq: 1 }), story('B', { seq: 2 }), story('C', { seq: 3 })];
        const slots = boardLineSlotsForNotes(notes, [board(2, 0, ['a', 'b', 'c'])]);
        expect(slots[2]).toEqual(['build']);
    });

    it('lays a divider a story carries in the gap after it, after any board line there, with or without a listed board', () => {
        const divider = { label: 'build target', build_target: true, depth: 3, position: { start: { offset: 50, line: 5 }, end: { offset: 55, line: 5 } } };
        const at = (offset: number): Partial<NoteProps> => ({ depth: 3, position: { start: { offset, line: offset / 10 }, end: { offset: offset + 5, line: offset / 10 } } });
        const file_dividers = [divider];
        const notes = [story('A', { seq: 1, file_dividers, ...at(10) }), story('B', { seq: 2, file_dividers, ...at(60) }), story('C', { seq: 3, file_dividers, ...at(80) })];
        expect(boardLineSlotsForNotes(notes, [])[1]).toEqual([divider]);
        expect(boardLineSlotsForNotes(notes, [board(1, 0, ['a', 'b', 'c'])])[1]).toEqual(['build', divider]);
        expect(boardLineSlotsForNotes(notes, [])[0]).toEqual([]);
    });

    it('asks for activity only where a story of a board file is shown', () => {
        expect(hasBoardStories([story('A')])).toBe(true);
        expect(hasBoardStories([story('A', { origin: { relative_path: 'notes/readme.md' } } as Partial<NoteProps>)])).toBe(false);
        expect(hasBoardStories([{ ...story('A'), type: 'paragraph' } as unknown as NoteProps])).toBe(false);
        expect(hasBoardStories([])).toBe(false);
    });
});


describe('buildLineDragFor', () => {
    it('offers every gap at or below the ship line, and says which one the build line sits in', () => {
        const drag = buildLineDragFor(keys('a', 'b', 'c', 'd', 'e'), [board(3, 1)]);
        expect(drag?.gaps).toEqual([{ slot: 1, after: 1 }, { slot: 2, after: 2 }, { slot: 3, after: 3 }, { slot: 4, after: 4 }, { slot: 5, after: 5 }]);
        expect(drag?.current).toEqual({ slot: 3, after: 3 });
        expect(drag?.item_count).toBe(5);
    });

    it('stops the line above a story in flight, by the board floor', () => {
        const drag = buildLineDragFor(keys('a', 'b', 'c', 'd', 'e'), [board(3, 1, ['a', 'b', 'c', 'd', 'e'], 3)]);
        expect(drag?.gaps.map(gap => gap.after)).toEqual([3, 4, 5]);
    });

    it('counts the stories a group can see, so a group of the later stories drops at their board positions', () => {
        const drag = buildLineDragFor(keys('c', 'd'), [board(4, 2)]);
        expect(drag?.gaps).toEqual([{ slot: 0, after: 2 }, { slot: 1, after: 3 }, { slot: 2, after: 4 }]);
        expect(drag?.current).toEqual({ slot: 2, after: 4 });
    });

    it('steps over a card that is not a story of the board', () => {
        const drag = buildLineDragFor([undefined, ...keys('a', 'b')], [board(2, 0)]);
        expect(drag?.gaps.map(gap => gap.after)).toEqual([0, 1, 2]);
        expect(drag?.gaps.map(gap => gap.slot)).toEqual([0, 2, 3]);
    });

    it('carries the host post function, and is undefined with no board for the cards or out of board order', () => {
        const post = jest.fn();
        expect(buildLineDragFor(keys('a'), [board(1, 0)], post)?.post_message).toBe(post);
        expect(buildLineDragFor(keys('a'), [])).toBeUndefined();
        expect(buildLineDragFor(keys('b', 'a'), [board(1, 0)])).toBeUndefined();
    });

    it('reads a board entry sent before the floor existed as floored at the ship line', () => {
        const old = { ...board(3, 2), floor_after: undefined } as unknown as ActivityBoardLines;
        expect(buildLineDragFor(keys('a', 'b', 'c'), [old])?.gaps.map(gap => gap.after)).toEqual([2, 3]);
    });

    it('is built from the story notes of a view', () => {
        const notes = [story('A', { seq: 1 }), story('B', { seq: 2 })];
        expect(buildLineDragForNotes(notes, [board(2, 0, ['a', 'b'])])?.gaps).toHaveLength(3);
    });
});

describe('previewBuildMove', () => {
    const states = (...list: string[]): ActivityBoardLines => ({ ...board(0, 2, ['a', 'b', 'c', 'd', 'e']), story_states: list as ActivityBoardLines['story_states'] });

    it('counts only the stories below the ship line', () => {
        expect(previewBuildMove(states('built', 'built', 'unsent', 'unsent', 'unsent'), 3)).toEqual({ count: 1, parked: [] });
        expect(previewBuildMove(states('built', 'built', 'unsent', 'unsent', 'unsent'), 5)).toEqual({ count: 3, parked: [] });
    });

    it('counts a story already sent or in flight, and leaves out a built story below the ship line', () => {
        expect(previewBuildMove(states('built', 'built', 'sent', 'flight', 'built'), 5)).toEqual({ count: 2, parked: [] });
    });

    it('names each parked story it will not build, and does not count it', () => {
        expect(previewBuildMove(states('built', 'built', 'parked', 'unsent', 'parked'), 5)).toEqual({ count: 1, parked: ['C', 'E'] });
    });

    it('is nothing to build for a drop at the ship line', () => {
        expect(previewBuildMove(states('built', 'built', 'unsent', 'unsent', 'unsent'), 2)).toEqual({ count: 0, parked: [] });
    });
});
