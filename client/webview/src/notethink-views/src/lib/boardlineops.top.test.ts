import { boardLineSlots, buildLineDragFor } from './boardlineops';
import type { ActivityBoardLines } from '../types/AgentActivity';

const BOARD_PATH = 'demo/docstech/users/dev/todo.md';
const OTHER_PATH = 'demo/docstech/users/dev/other.md';

// a board whose file has no build target line: build_after is absent
function bare(ship_after = 0, floor_after = ship_after, ids = ['a', 'b', 'c', 'd'], doc_path = BOARD_PATH): ActivityBoardLines {
    return { doc_path, story_ids: ids, story_titles: ids.map(id => id.toUpperCase()), ship_after, floor_after };
}

function keys(...ids: string[]): Array<{ doc_path: string; id: string }> {
    return ids.map(id => ({ doc_path: BOARD_PATH, id }));
}

describe('the top build target line of a board whose file has none', () => {
    it('is drawn before the first story card of the group', () => {
        expect(boardLineSlots(keys('a', 'b', 'c'), [bare()]).map(slot => slot.join('+'))).toEqual(['top', '', '', '']);
        expect(boardLineSlots(keys('c', 'd'), [bare()]).map(slot => slot.join('+'))).toEqual(['top', '', '']);
        expect(boardLineSlots([undefined, ...keys('c', 'd')], [bare()]).map(slot => slot.join('+'))).toEqual(['', 'top', '', '']);
    });

    it('is not drawn once the file has a line, or before the host lists the board', () => {
        expect(boardLineSlots(keys('a', 'b'), [{ ...bare(), build_after: 1 }]).flat()).toEqual([]);
        expect(boardLineSlots(keys('a', 'b'), []).flat()).toEqual([]);
    });

    it('is not drawn for a list that shows no story of a listed board', () => {
        expect(boardLineSlots([{ doc_path: 'demo/docstech/users/dev/done.md', id: 'a' }], [bare()]).flat()).toEqual([]);
    });

    it('is drawn once where the cards of one project come from several files, the unlisted ones stepped over', () => {
        const unlisted = { doc_path: 'demo/workflows/sample/todo.md', id: 'z' };
        expect(boardLineSlots([...keys('a'), unlisted], [bare()]).map(slot => slot.join('+'))).toEqual(['top', '', '']);
        expect(boardLineSlots([unlisted, ...keys('a', 'b')], [bare()]).map(slot => slot.join('+'))).toEqual(['top', '', '', '']);
    });

    it('is drawn at the top of the column when another file of the project holds the first card', () => {
        const unlisted = { doc_path: 'demo/workflows/sample/todo.md', id: 'z' };
        const drag = buildLineDragFor([unlisted, ...keys('a', 'b')], [bare()]);
        expect(drag).toMatchObject({ insert: true, line_slot: 0, current: { slot: 0, after: 0 } });
        expect(drag?.gaps.map(gap => gap.after)).toEqual([0, 1, 2]);
    });

    it('draws only the written line for a board with a line, beside nested sample boards that have none', () => {
        const nested = 'demo/sub/docstech/users/sample/todo.md';
        const cards = [...keys('a', 'b'), { doc_path: nested, id: 'x' }, { doc_path: nested, id: 'y' }];
        const boards = [{ ...bare(0, 0), build_after: 1 }, bare(0, 0, ['x', 'y'], nested)];
        expect(boardLineSlots(cards, boards).flat()).toEqual([]);
        expect(buildLineDragFor(cards, boards)).toMatchObject({ insert: false, line_after: 1, line_slot: 1 });
    });

    it('takes the project board over a nested sample board, whichever lists first', () => {
        const nested = 'demo/sub/docstech/users/sample/todo.md';
        const cards = [{ doc_path: nested, id: 'x' }, ...keys('a')];
        expect(boardLineSlots(cards, [bare(0, 0, ['x'], nested), bare()]).map(slot => slot.join('+'))).toEqual(['top', '', '']);
        expect(buildLineDragFor(cards, [bare(0, 0, ['x'], nested), bare()])?.board.doc_path).toBe(BOARD_PATH);
    });

    it('takes the first board in path order that holds a card where two users share a folder', () => {
        const second = 'demo/docstech/users/alt/todo.md';
        const boards = [bare(), bare(0, 0, ['a', 'b'], second)];
        expect(buildLineDragFor([{ doc_path: second, id: 'a' }, ...keys('a')], boards)?.board.doc_path).toBe(second);
        expect(buildLineDragFor(keys('a'), boards)?.board.doc_path).toBe(BOARD_PATH);
    });

    it('is drawn for a folder window that is itself the repo, whose boards have an empty project folder', () => {
        const path = 'docstech/users/dev/todo.md';
        expect(boardLineSlots([{ doc_path: path, id: 'a' }, { doc_path: 'workflows/x/todo.md', id: 'z' }], [bare(0, 0, ['a'], path)]).map(slot => slot.join('+'))).toEqual(['top', '', '']);
    });

    it('is not drawn where the column holds the cards of two projects, and the ship line is as before', () => {
        const mixed = [...keys('a', 'b'), { doc_path: OTHER_PATH, id: 'x' }];
        const boards = [bare(1, 1), bare(0, 0, ['x'], 'other/docstech/users/dev/todo.md')];
        const other_cards = [...keys('a', 'b'), { doc_path: 'other/docstech/users/dev/todo.md', id: 'x' }];
        expect(boardLineSlots(other_cards, boards).map(slot => slot.join('+'))).toEqual(['', 'ship', '', '']);
        expect(buildLineDragFor(other_cards, boards)).toBeUndefined();
        expect(boardLineSlots(mixed, [bare(1, 1)]).flat()).toContain('top');
    });

    it('is drawn but has no drag when the cards are sorted away from file order', () => {
        const sorted = keys('c', 'a');
        expect(boardLineSlots(sorted, [bare()])[0]).toEqual(['top']);
        expect(buildLineDragFor(sorted, [bare()])).toBeUndefined();
    });

    it('stands in the ship line gap when every card sits below the ship line, so the two share a slot', () => {
        expect(boardLineSlots(keys('c', 'd'), [bare(2)])[0]).toEqual(['ship', 'top']);
    });

    it('sits above the ship line when the group starts with the first story', () => {
        expect(boardLineSlots(keys('a', 'b', 'c'), [bare(2)]).map(slot => slot.join('+'))).toEqual(['top', '', 'ship', '']);
    });
});

describe('moving the top build target line', () => {
    it('is an insert at after 0, with the gaps from the floor down', () => {
        const drag = buildLineDragFor(keys('a', 'b', 'c', 'd'), [bare(1, 1)]);
        expect(drag).toMatchObject({ insert: true, line_after: 0, line_slot: 0, current: undefined });
        expect(drag?.gaps.map(gap => gap.after)).toEqual([1, 2, 3, 4]);
    });

    it('may be dropped at the very top where the floor is 0', () => {
        const drag = buildLineDragFor(keys('a', 'b'), [bare()]);
        expect(drag?.current).toEqual({ slot: 0, after: 0 });
        expect(drag?.gaps.map(gap => gap.after)).toEqual([0, 1, 2]);
    });

    it('counts the stories a window shows from the first story it holds', () => {
        const drag = buildLineDragFor(keys('c', 'd'), [bare()]);
        expect(drag?.gaps.map(gap => gap.after)).toEqual([2, 3, 4]);
        expect(drag?.insert).toBe(true);
    });

    it('is not an insert once the file has a line', () => {
        expect(buildLineDragFor(keys('a', 'b'), [{ ...bare(), build_after: 1 }])).toMatchObject({ insert: false, line_after: 1 });
    });
});
