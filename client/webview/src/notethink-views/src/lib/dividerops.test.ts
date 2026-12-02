import { convertMdastToNoteHierarchy } from './convertMdastToNoteHierarchy';
import { boardLineSlotsForNotes, buildLineDragForNotes, storyKeysForNotes } from './boardlineops';
import { DIVIDER_LINE, dividersForNotes, hasDividersAmong, isBuildTargetDivider, isDividerLine, parseDividerLine } from './dividerops';
import { calculateTextChangesForOrdering } from './linetagops';
import { flattenAllNotes, kanbanNoteOrder } from './noteops';
import { parse } from './parseops';
import type { ActivityBoardLines } from '../types/AgentActivity';
import type { NoteProps } from '../types/NoteProps';

const BOARD = [
    '# Todo',
    '',
    '',
    '### First story [](?status=doing)',
    '',
    '+ [ ] a task',
    '',
    '',
    '--- build target --- [](?nt_divider=build-target)',
    '',
    '',
    '### Second story',
    '',
    '+ [ ] another task',
    '',
].join('\n');

function notesOf(text: string): NoteProps[] {
    return flattenAllNotes(convertMdastToNoteHierarchy(parse(text), text));
}

function storyNamed(notes: NoteProps[], title: string): NoteProps {
    const found = notes.find(note => note.type === 'heading' && note.headline_raw.includes(title));
    if (!found) { throw new Error(`no story ${title}`); }
    return found;
}

describe('isDividerLine', () => {
    it.each([
        ['--- build target ---', true],
        ['--- build target --- [](?nt_divider=build-target)', true],
        ['---   ship line   ---  ', true],
        ['---', false],
        ['--- one ---\nmore text', false],
        ['--- unterminated', false],
        ['text --- label ---', false],
    ])('%j is %s', (line, expected) => {
        expect(isDividerLine(line)).toBe(expected);
        expect(DIVIDER_LINE.test(line)).toBe(expected);
    });
});

describe('isBuildTargetDivider', () => {
    it('reads the label in any case', () => {
        expect(isBuildTargetDivider('Build Target', undefined)).toBe(true);
        expect(isBuildTargetDivider('release gate', undefined)).toBe(false);
    });
});

describe('parseDividerLine', () => {
    const at = { offset: 10, line: 4 };
    it('parses the linetags on the line', () => {
        const divider = parseDividerLine('--- release gate --- [](?nt_divider=build-target&x=1)', at, { offset: 70, line: 4 }, 3, 3);
        expect(divider?.label).toBe('release gate');
        expect(divider?.build_target).toBe(true);
        expect(divider?.linetags?.nt_divider.value).toBe('build-target');
        expect(divider?.linetags?.x.value).toBe('1');
        expect(divider?.linetags_from).toBe(10 + '--- release gate --- '.length);
    });
    it('is undefined for an ordinary paragraph', () => {
        expect(parseDividerLine('just words', at, at, 1, 3)).toBeUndefined();
    });
    it('carries no linetags when the line has none', () => {
        const divider = parseDividerLine('--- Build Target ---', at, at, 1, 3);
        expect(divider?.build_target).toBe(true);
        expect(divider?.linetags).toBeUndefined();
    });
});

describe('a divider in a parsed board', () => {
    it('ends the story above it and is not folded into its body', () => {
        const first = storyNamed(notesOf(BOARD), 'First story');
        expect(first.body_raw).toContain('a task');
        expect(first.body_raw).not.toContain('build target');
        expect(first.position.end_body?.offset).toBe(BOARD.indexOf('--- build target'));
    });
    it('is listed on every note of its file, with its linetags parsed and its depth', () => {
        const notes = notesOf(BOARD);
        const divider = storyNamed(notes, 'First story').file_dividers?.[0];
        expect(divider?.label).toBe('build target');
        expect(divider?.build_target).toBe(true);
        expect(divider?.depth).toBe(3);
        expect(divider?.linetags?.nt_divider.value).toBe('build-target');
        expect(divider?.position.start.line).toBe(9);
        expect(storyNamed(notes, 'Second story').file_dividers).toBe(storyNamed(notes, 'First story').file_dividers);
    });
    it('leaves the story below it with its own body', () => {
        expect(storyNamed(notesOf(BOARD), 'Second story').body_raw).toContain('another task');
    });
    it('keeps the divider out of the body items of the note holding the stories', () => {
        const root = convertMdastToNoteHierarchy(parse(BOARD), BOARD);
        const heading = flattenAllNotes(root).find(note => note.headline_raw.startsWith('# Todo'))!;
        expect(heading.children_body.some(item => item.type === 'paragraph')).toBe(false);
        expect(heading.children_body.filter(item => 'seq' in item)).toHaveLength(2);
        expect(hasDividersAmong(heading.children_body)).toBe(true);
    });
    it('leaves a divider in a file with no heading in the body as text', () => {
        const text = ['+ [ ] a task', '', '--- build target ---', ''].join('\n');
        const root = convertMdastToNoteHierarchy(parse(text), text);
        expect(root.file_dividers).toBeUndefined();
        expect(root.children_body.some(item => item.type === 'paragraph')).toBe(true);
    });
    it('treats any labelled divider the same way', () => {
        const text = BOARD.replace('--- build target --- [](?nt_divider=build-target)', '--- ship gate ---');
        const first = storyNamed(notesOf(text), 'First story');
        expect(first.file_dividers?.[0].label).toBe('ship gate');
        expect(first.file_dividers?.[0].build_target).toBe(false);
        expect(first.body_raw).not.toContain('ship gate');
    });
    it('does not end an epic that goes on past it', () => {
        const text = ['## Epic', '', '### One', '', '--- build target ---', '', '### Two', ''].join('\n');
        const notes = notesOf(text);
        const epic = storyNamed(notes, 'Epic');
        expect(epic.file_dividers).toHaveLength(1);
        expect(epic.position.end_body?.offset).toBe(text.length);
        expect(storyNamed(notes, 'One').file_dividers?.[0].label).toBe('build target');
        expect(storyNamed(notes, 'Two').level).toBe(storyNamed(notes, 'One').level);
    });
    it('ends the story at a trailing divider', () => {
        const text = ['### Only', '', 'body', '', '--- build target ---', ''].join('\n');
        const only = storyNamed(notesOf(text), 'Only');
        expect(only.body_raw).not.toContain('---');
        expect(only.file_dividers?.[0].build_target).toBe(true);
    });
    it('ends a story whose last section sits above it, at the depth of the stories', () => {
        const text = ['# Todo', '', '### One', '', 'about', '', '#### Tasks', '', '+ [ ] a task', '', '--- build target ---', '', '### Two', '', '#### Tasks', '', '+ [ ] b task', ''].join('\n');
        const notes = notesOf(text);
        const one = storyNamed(notes, 'One');
        expect(one.body_raw).not.toContain('build target');
        expect(one.position.end_body?.offset).toBe(text.indexOf('--- build target'));
        expect(one.file_dividers?.[0].depth).toBe(3);
        const sections = flattenAllNotes(convertMdastToNoteHierarchy(parse(text), text)).filter(note => note.headline_raw.startsWith('#### Tasks'));
        expect(sections[0].position.end_body?.offset).toBe(text.indexOf('--- build target'));
        const board = flattenAllNotes(convertMdastToNoteHierarchy(parse(text), text)).find(note => note.headline_raw.startsWith('# Todo'))!;
        expect(hasDividersAmong(board.children_body)).toBe(true);
        expect(one.children_body.some(item => 'seq' in item && hasDividersAmong(one.children_body))).toBe(false);
    });
    it('ends a story whose last section sits above a trailing divider', () => {
        const text = ['# Todo', '', '### Only', '', '#### Tasks', '', '+ [ ] a task', '', '--- build target ---', ''].join('\n');
        const only = storyNamed(notesOf(text), 'Only');
        expect(only.body_raw).not.toContain('---');
        expect(only.file_dividers?.[0].depth).toBe(3);
    });
    it('leaves a thematic break in the body', () => {
        const text = ['### Story', '', 'above', '', '***', '', 'below', ''].join('\n');
        const story = storyNamed(notesOf(text), 'Story');
        expect(story.file_dividers).toBeUndefined();
        expect(story.body_raw).toContain('below');
    });
});

describe('dividersForNotes', () => {
    it('places the divider in the gap after its story', () => {
        const notes = notesOf(BOARD).filter(note => note.type === 'heading' && note.depth === 3);
        const gaps = dividersForNotes(notes);
        expect(gaps.map(gap => gap.map(d => d.label))).toEqual([[], ['build target'], []]);
    });
    it('draws it after the final card', () => {
        const notes = notesOf(BOARD).filter(note => note.type === 'heading' && note.depth === 3).slice(0, 1);
        expect(dividersForNotes(notes).map(gap => gap.map(d => d.label))).toEqual([[], ['build target']]);
    });
    it('draws nothing between cards the line does not separate', () => {
        const notes = notesOf(BOARD).filter(note => note.type === 'heading' && note.depth === 3);
        expect(dividersForNotes([...notes].reverse()).every(gap => gap.length === 0)).toBe(true);
    });
    it('draws it after the last card of its own file above it, before a card of another file', () => {
        const [first, second] = notesOf(BOARD).filter(note => note.type === 'heading' && note.depth === 3);
        const other = { ...second, file_dividers: undefined, origin: { doc_id: 'other', doc_path: 'other.md' } };
        expect(dividersForNotes([first, other]).map(gap => gap.map(d => d.label))).toEqual([[], ['build target'], []]);
        expect(dividersForNotes([other]).every(gap => gap.length === 0)).toBe(true);
    });
});

describe('dividersForNotes ahead of the first story', () => {
    const stories = (text: string): NoteProps[] => notesOf(text).filter(note => note.type === 'heading' && note.depth === 3);
    const labels = (text: string): string[][] => dividersForNotes(stories(text)).map(gap => gap.map(d => d.label));
    it('lays a divider between the title and the first story before that story', () => {
        const text = ['# Todo', '', '--- build target --- [](?nt_divider=build-target)', '', '### A story', '', '#### Tasks', '', '+ [ ] a task', ''].join('\n');
        expect(labels(text)).toEqual([['build target'], []]);
    });
    it('lays two consecutive dividers before the first story', () => {
        const text = ['# Todo', '', '--- one ---', '', '--- two ---', '', '### A story', '', '#### Tasks', '', '+ [ ] a task', ''].join('\n');
        expect(labels(text)).toEqual([['one', 'two'], []]);
    });
    it('lays a divider before the first story under an epic', () => {
        const text = ['# Todo', '', '## Epic', '', '--- build target ---', '', '### A story', '', '#### Tasks', '', '+ [ ] a task', ''].join('\n');
        expect(labels(text)).toEqual([['build target'], []]);
    });
});

// the labels of the dividers in each slot of a list of notes, which is where a view draws them
function drawn(notes: NoteProps[]): string[][] {
    return boardLineSlotsForNotes(notes, []).map(slot => slot.map(mark => (typeof mark === 'string' ? mark : mark.label)));
}

function storiesOf(text: string): NoteProps[] {
    return notesOf(text).filter(note => note.type === 'heading' && note.depth === 3);
}

const GROUPED = ['# Todo', '', '### A', '', '### B [](?status=doing)', '', '--- line ---', '', '### C', ''].join('\n');

describe('a divider in a grouped board', () => {
    it('is drawn in a group of cards it separates though the story above it sits in another group', () => {
        const [a, , c] = storiesOf(GROUPED);
        expect(drawn([a, c])).toEqual([[], ['line'], []]);
    });
    it('is drawn first in a group whose cards all sit below it, and last in one whose cards all sit above it', () => {
        const [a, b, c] = storiesOf(GROUPED);
        expect(drawn([c])).toEqual([['line'], []]);
        expect(drawn([a, b])).toEqual([[], [], ['line']]);
    });
    it('is not drawn in a group sorted away from file order', () => {
        const [a, b, c] = storiesOf(GROUPED);
        expect(drawn([c, a, b]).every(slot => slot.length === 0)).toBe(true);
    });
    it('is kept to the cards of its own file in a folder board, and steps over a card of another file', () => {
        const [a, , c] = storiesOf(GROUPED);
        const other = { ...c, file_dividers: undefined, origin: { doc_id: 'other', doc_path: 'other.md' } };
        expect(drawn([other]).every(slot => slot.length === 0)).toBe(true);
        expect(drawn([a, other])).toEqual([[], ['line'], []]);
        expect(drawn([other, c])).toEqual([[], ['line'], []]);
    });
});

describe('a divider with no story above it, or after another divider', () => {
    it('is parsed from directly under the file title and drawn before the first card', () => {
        const text = ['# Todo', '', '--- top ---', '', '### A', '', '### B', ''].join('\n');
        const root = convertMdastToNoteHierarchy(parse(text), text);
        const title = flattenAllNotes(root).find(note => note.headline_raw.startsWith('# Todo'))!;
        expect(title.children_body.some(item => item.type === 'paragraph')).toBe(false);
        expect(drawn(storiesOf(text))).toEqual([['top'], [], []]);
    });
    it('draws consecutive dividers each, in the one gap', () => {
        const text = ['# Todo', '', '### A', '', '--- one ---', '', '--- two ---', '', '### B', ''].join('\n');
        const [a, b] = storiesOf(text);
        expect(a.body_raw).not.toContain('---');
        expect(drawn([a, b])).toEqual([[], ['one', 'two'], []]);
    });
    it('keeps a divider that follows another out of every body', () => {
        const text = ['# Todo', '', '### A', '', '--- one ---', '', '--- two ---', '', '### B', ''].join('\n');
        const title = flattenAllNotes(convertMdastToNoteHierarchy(parse(text), text)).find(note => note.headline_raw.startsWith('# Todo'))!;
        expect(title.children_body.some(item => item.type === 'paragraph')).toBe(false);
    });
});

describe('a trailing divider', () => {
    it('ends the story above it and leaves the file title and an epic as they were', () => {
        const text = ['# Todo', '', '## Epic', '', '### Only', '', 'body', '', '--- end ---', ''].join('\n');
        const notes = notesOf(text);
        expect(storyNamed(notes, 'Only').position.end_body?.offset).toBe(text.indexOf('--- end'));
        expect(storyNamed(notes, 'Epic').position.end_body?.offset).toBe(text.length);
        expect(storyNamed(notes, 'Todo').position.end_body?.offset).toBe(text.length);
    });
});

const WEIGHT_KEY = 'nt_kanban_ordering_weight';

function titleOf(note: NoteProps): string {
    return note.headline_raw.replace(/^#+\s+/, '').replace(/\s*\[\]\(\?.*$/, '');
}

/**
 * Drops the story titled `moved` into the column order `order` as a kanban drag does, applies the edits it
 * writes, and reads the board again: the text, the order the cards are then shown in, and where the
 * dividers are drawn among them, as the titles of the cards each side of a rule.
 */
function dragInto(text: string, order: string[], moved: string): { after: string; shown: string[]; rules: string[][] } {
    const stories = storiesOf(text);
    const column = order.map(title => stories.find(note => titleOf(note) === title)!);
    const change_sets = calculateTextChangesForOrdering(column, order.indexOf(moved), WEIGHT_KEY);
    let after = text;
    for (const change of change_sets.flatMap(set => set.changes).sort((a, b) => b.from - a.from)) {
        after = after.slice(0, change.from) + change.insert + after.slice(change.to ?? change.from);
    }
    const shown_notes = storiesOf(after).filter(note => order.includes(titleOf(note))).sort(kanbanNoteOrder);
    const slots = boardLineSlotsForNotes(shown_notes, []);
    const rules = slots.flatMap((slot, index) => (slot.length > 0 ? [[shown_notes[index - 1] ? titleOf(shown_notes[index - 1]) : '', shown_notes[index] ? titleOf(shown_notes[index]) : '']] : []));
    return { after, shown: shown_notes.map(titleOf), rules };
}

const DRAGGED = ['# Todo', '', '### A', '', '### B', '', '--- line ---', '', '### C', '', '### D', ''].join('\n');
const LINE_TEXT = '--- line ---';

describe('a divider as a fixed point of a kanban drag', () => {
    it('is never inside an edit: a drag writes weights into headlines and leaves the line as it was', () => {
        const stories = storiesOf(DRAGGED);
        const divider = stories[0].file_dividers![0];
        const change_sets = calculateTextChangesForOrdering([stories[2], stories[0], stories[1], stories[3]], 0, WEIGHT_KEY);
        const changes = change_sets.flatMap(set => set.changes);
        expect(changes.length).toBeGreaterThan(0);
        expect(changes.every(change => (change.to ?? change.from) <= divider.position.start.offset || change.from >= divider.position.end.offset)).toBe(true);
        const { after } = dragInto(DRAGGED, ['C', 'A', 'B', 'D'], 'C');
        expect(after).toContain(`\n${LINE_TEXT}\n`);
        expect(storiesOf(after).map(titleOf)).toEqual(['A', 'B', 'C', 'D']);
    });
    it('is drawn between the cards it still separates after a card is dropped within one side of it', () => {
        expect(dragInto(DRAGGED, ['B', 'A', 'C', 'D'], 'B').rules).toEqual([['A', 'C']]);
        expect(dragInto(DRAGGED, ['A', 'B', 'D', 'C'], 'D').rules).toEqual([['B', 'D']]);
    });
    it('is left out once a drop puts a card from below it among the cards above, since the line separates nothing then', () => {
        expect(dragInto(DRAGGED, ['A', 'C', 'B', 'D'], 'B').rules).toEqual([]);
        expect(dragInto(DRAGGED, ['A', 'D', 'B', 'C'], 'D').rules).toEqual([]);
    });
    it('puts a card dropped into the gap holding it on the side its place in the file gives', () => {
        const last = ['# Todo', '', '### A', '', '### B', '', '--- line ---', '', '### C', '', '### E', ''].join('\n');
        const first = ['# Todo', '', '### E', '', '### A', '', '### B', '', '--- line ---', '', '### C', ''].join('\n');
        // dropped between B and C, where the rule is: from below the line it is shown below the rule, from above it, above
        expect(dragInto(last, ['A', 'B', 'E', 'C'], 'E')).toMatchObject({ shown: ['A', 'B', 'E', 'C'], rules: [['B', 'E']] });
        expect(dragInto(first, ['A', 'B', 'E', 'C'], 'E')).toMatchObject({ shown: ['A', 'B', 'E', 'C'], rules: [['E', 'C']] });
    });
});

describe('the batch line', () => {
    const at = { offset: 0, line: 1 };
    it.each([
        ['--- batch ---', 'single'],
        ['___ Batch ___', 'single'],
        ['=== BATCH ===', 'double'],
        ['--- - batch - ---', 'dashed'],
    ])('reads %j by its label', (line, style) => {
        const divider = parseDividerLine(line, at, at, 1, 3);
        expect(divider).toMatchObject({ label: expect.stringMatching(/batch|Batch|BATCH/), style, batch: true, build_target: false });
    });

    it('reads a divider tagged nt_divider=batch, whatever it says', () => {
        const divider = parseDividerLine('--- building now --- [](?nt_divider=batch)', at, at, 1, 3);
        expect(divider).toMatchObject({ batch: true, build_target: false });
    });

    it('is not a build target line, and a build target line is not a batch', () => {
        expect(parseDividerLine('--- build target ---', at, at, 1, 3)).toMatchObject({ batch: false, build_target: true });
        expect(parseDividerLine('--- batch --- [](?nt_divider=build-target)', at, at, 1, 3)).toMatchObject({ batch: false, build_target: true });
        expect(parseDividerLine('--- other ---', at, at, 1, 3)).toMatchObject({ batch: false });
    });
});

describe('a written build target line with another file\'s card between its stories', () => {
    const BOARD_FILE = 'demo/docstech/users/dev/todo.md';
    const TEXT = ['# Todo', '', '### A', '', '### B', '', '--- build target --- [](?nt_divider=build-target)', '', '### C', ''].join('\n');
    const shown = (own_first: boolean): NoteProps[] => {
        const [a, b, c] = storiesOf(TEXT).map(note => ({ ...note, origin: { doc_id: 'own', doc_path: BOARD_FILE, relative_path: BOARD_FILE } }));
        const foreign = { ...a, file_dividers: undefined, headline_raw: '### Z', origin: { doc_id: 'foreign', doc_path: 'demo/workflows/x/todo.md', relative_path: 'demo/workflows/x/todo.md' } };
        return own_first ? [a, b, foreign, c] : [foreign, a, b, c];
    };
    const board = (ship_after: number): ActivityBoardLines => {
        const ids = storyKeysForNotes(shown(true)).filter(key => key?.doc_path === BOARD_FILE).map(key => key!.id);
        return { doc_path: BOARD_FILE, story_ids: ids, story_titles: ids, build_after: 2, ship_after, floor_after: ship_after };
    };

    it('is drawn, draggable and joined with the ship line in one gap, after the last card above it', () => {
        const notes = shown(true);
        const slots = boardLineSlotsForNotes(notes, [board(2)]);
        const where = slots.findIndex(slot => slot.some(mark => typeof mark !== 'string'));
        expect(where).toBe(2);
        expect(slots[where].map(mark => (typeof mark === 'string' ? mark : mark.label))).toEqual(['ship', 'build target']);
        const drag = buildLineDragForNotes(notes, [board(2)]);
        expect(drag).toMatchObject({ insert: false, line_after: 2, line_slot: where });
        expect(drag?.current?.slot).toBe(where);
    });

    it('is drawn before the first of its own cards below it, in the drag\'s slot, when none of its cards sit above', () => {
        const [foreign, , , c] = shown(false);
        const own_below = [foreign, c];
        const slots = boardLineSlotsForNotes(own_below, [{ ...board(0), build_after: 0 }]);
        const drag = buildLineDragForNotes(own_below, [{ ...board(0), build_after: 0 }]);
        expect(slots.findIndex(slot => slot.some(mark => typeof mark !== 'string'))).toBe(1);
        expect(drag?.line_slot).toBe(1);
    });
});

describe('a build target line just moved in its file, before the host\'s snapshot follows', () => {
    const BOARD_FILE = 'demo/docstech/users/dev/todo.md';
    const MOVED = ['# Todo', '', '### A', '', '### B', '', '--- build target --- [](?nt_divider=build-target)', '', '### C', ''].join('\n');
    const NO_LINE = ['# Todo', '', '### A', '', '### B', '', '### C', ''].join('\n');
    const shown = (text: string): NoteProps[] => storiesOf(text).map(note => ({ ...note, origin: { doc_id: 'own', doc_path: BOARD_FILE, relative_path: BOARD_FILE } }));
    // the snapshot still says the line sits below one story
    const stale = (notes: NoteProps[]): ActivityBoardLines => {
        const ids = storyKeysForNotes(notes).map(key => key!.id);
        return { doc_path: BOARD_FILE, story_ids: ids, story_titles: ids, build_after: 1, ship_after: 0, floor_after: 0 };
    };

    it('takes the drag\'s place from the written line, so the line drawn is the line that can be dragged', () => {
        const notes = shown(MOVED);
        const slots = boardLineSlotsForNotes(notes, [stale(notes)]);
        const drawn_at = slots.findIndex(slot => slot.some(mark => typeof mark !== 'string'));
        expect(drawn_at).toBe(2);
        const drag = buildLineDragForNotes(notes, [stale(notes)]);
        expect(drag).toMatchObject({ insert: false, line_after: 2, line_slot: drawn_at, line_offset: expect.any(Number) });
        expect(drag?.current?.slot).toBe(drawn_at);
    });

    it('draws no top line once the file holds a line the snapshot does not yet list', () => {
        const notes = shown(MOVED);
        const slots = boardLineSlotsForNotes(notes, [{ ...stale(notes), build_after: undefined }]);
        expect(slots.flat().filter(mark => mark === 'top')).toEqual([]);
        expect(buildLineDragForNotes(notes, [{ ...stale(notes), build_after: undefined }])).toMatchObject({ insert: false, line_after: 2, line_slot: 2 });
    });

    it('still draws the top line, and inserts, for a board whose file has no line', () => {
        const notes = shown(NO_LINE);
        const board_without = { ...stale(notes), build_after: undefined };
        expect(boardLineSlotsForNotes(notes, [board_without])[0]).toEqual(['top']);
        expect(buildLineDragForNotes(notes, [board_without])).toMatchObject({ insert: true, line_after: 0, line_offset: undefined });
    });

    it('keeps the snapshot\'s count for a group whose own view of the line agrees with it, and lets a group that lags count what it sees', () => {
        const notes = shown(MOVED);
        const agreeing = { ...stale(notes), build_after: 2 };
        expect(buildLineDragForNotes(notes, [agreeing])).toMatchObject({ line_after: 2, line_slot: 2 });
        // the second group lists only the story below the line, so it counts from that story's own place
        const below = [notes[2]];
        expect(buildLineDragForNotes(below, [agreeing])).toMatchObject({ line_after: 2, line_slot: 0 });
    });

    it('falls back to the snapshot\'s place for a line when the file shows none', () => {
        const notes = shown(NO_LINE);
        expect(buildLineDragForNotes(notes, [stale(notes)])).toMatchObject({ insert: false, line_after: 1, line_slot: 1, line_offset: undefined });
    });
});
