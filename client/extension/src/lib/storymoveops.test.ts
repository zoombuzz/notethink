import { planStoryMove, scanFileLayout, type StoryMoveRequest, type StoryRef } from './storymoveops';
import type { TextChange } from './editops';

const BOARD = [
    '# Todo',
    '',
    '',
    '### Alpha [](?status=doing)',
    '',
    'alpha body',
    '',
    '#### Alpha questions',
    '',
    '+ [ ] a task',
    '',
    '',
    '### Beta',
    '',
    'beta body',
    '',
    '',
    '### Gamma',
    '',
    'gamma body',
    '',
    '',
    '### Delta',
    '',
    'delta body',
    '',
].join('\n');

function apply(text: string, changes: TextChange[]): string {
    let out = text;
    for (const change of [...changes].sort((a, b) => b.from - a.from)) {
        out = out.slice(0, change.from) + change.insert + out.slice(change.to ?? change.from);
    }
    return out;
}

function ref(text: string, id: string, nth = 0): StoryRef {
    const stories = scanFileLayout(text).stories.filter(story => story.id === id);
    return { id, offset: stories[nth].start };
}

function move(text: string, request: { story: StoryRef; above?: StoryRef; below?: StoryRef; group_changed?: boolean; field_changes?: TextChange[] }): string {
    const plan = planStoryMove(text, { group_changed: false, field_changes: [], ...request });
    if ('code' in plan) { throw new Error(`refused: ${plan.code}`); }
    return apply(text, plan.changes);
}

function order(text: string): string[] {
    return scanFileLayout(text).stories.map(story => story.id);
}

// the lines that are not blank, sorted: a move may only reorder text, never change it
function textLines(text: string): string[] {
    return text.split(/\r?\n/).filter(line => line.trim() !== '').sort();
}

function blockOf(text: string, id: string, nth = 0): string {
    const story = scanFileLayout(text).stories.filter(entry => entry.id === id)[nth];
    return text.slice(story.start, story.end);
}

// checks the text outside blanks is the same lines and the story's own block is byte-identical
function expectOnlyMoved(before: string, after: string, id: string): void {
    expect(textLines(after)).toEqual(textLines(before));
    expect(blockOf(after, id)).toBe(blockOf(before, id));
    expect(after).not.toMatch(/\n\n\n\n/);
}

describe('planStoryMove: within a file', () => {
    it('moves a story down past one card, with two blank lines either side', () => {
        const out = move(BOARD, { story: ref(BOARD, 'alpha'), above: ref(BOARD, 'beta'), below: ref(BOARD, 'gamma') });
        expect(order(out)).toEqual(['beta', 'alpha', 'gamma', 'delta']);
        expectOnlyMoved(BOARD, out, 'alpha');
        expect(out).toContain('beta body\n\n\n### Alpha [](?status=doing)\n');
        expect(out).toContain('+ [ ] a task\n\n\n### Gamma');
    });

    it('moves a story up, to the top and to the bottom', () => {
        const up = move(BOARD, { story: ref(BOARD, 'gamma'), above: ref(BOARD, 'alpha'), below: ref(BOARD, 'beta') });
        expect(order(up)).toEqual(['alpha', 'gamma', 'beta', 'delta']);
        expectOnlyMoved(BOARD, up, 'gamma');
        const top = move(BOARD, { story: ref(BOARD, 'delta'), below: ref(BOARD, 'alpha') });
        expect(order(top)).toEqual(['delta', 'alpha', 'beta', 'gamma']);
        expectOnlyMoved(BOARD, top, 'delta');
        expect(top.startsWith('# Todo\n\n\n### Delta\n\ndelta body\n\n\n### Alpha')).toBe(true);
        const bottom = move(BOARD, { story: ref(BOARD, 'alpha'), above: ref(BOARD, 'delta') });
        expect(order(bottom)).toEqual(['beta', 'gamma', 'delta', 'alpha']);
        expectOnlyMoved(BOARD, bottom, 'alpha');
        expect(bottom.endsWith('delta body\n\n\n### Alpha [](?status=doing)\n\nalpha body\n\n#### Alpha questions\n\n+ [ ] a task\n')).toBe(true);
    });

    it('carries the #### sections with the story', () => {
        const out = move(BOARD, { story: ref(BOARD, 'alpha'), above: ref(BOARD, 'gamma') });
        expect(order(out)).toEqual(['beta', 'gamma', 'alpha', 'delta']);
        expect(blockOf(out, 'alpha')).toContain('#### Alpha questions');
    });

    it('changes nothing when the drop is where the story already is', () => {
        for (const request of [
            { story: ref(BOARD, 'beta'), above: ref(BOARD, 'alpha'), below: ref(BOARD, 'gamma') },
            { story: ref(BOARD, 'alpha'), below: ref(BOARD, 'beta') },
            { story: ref(BOARD, 'delta'), above: ref(BOARD, 'gamma') },
        ]) {
            const plan = planStoryMove(BOARD, { group_changed: false, field_changes: [], ...request });
            expect(plan).toEqual({ changes: [] });
        }
    });

    it('moves nothing when the group has no other card of the file', () => {
        const plan = planStoryMove(BOARD, { story: ref(BOARD, 'beta'), group_changed: true, field_changes: [] });
        expect(plan).toEqual({ changes: [] });
    });

    it('keeps a CRLF file CRLF and a file with no trailing newline without one', () => {
        const crlf = BOARD.replace(/\n/g, '\r\n');
        const out = move(crlf, { story: ref(crlf, 'alpha'), above: ref(crlf, 'gamma') });
        expect(order(out)).toEqual(['beta', 'gamma', 'alpha', 'delta']);
        expect(out.replace(/\r\n/g, '')).not.toContain('\n');
        expectOnlyMoved(crlf, out, 'alpha');
        const bare = BOARD.replace(/\n$/, '');
        const down = move(bare, { story: ref(bare, 'alpha'), above: ref(bare, 'delta') });
        expect(order(down)).toEqual(['beta', 'gamma', 'delta', 'alpha']);
        expect(down.endsWith('\n')).toBe(false);
        const up = move(bare, { story: ref(bare, 'delta'), below: ref(bare, 'beta') });
        expect(order(up)).toEqual(['alpha', 'delta', 'beta', 'gamma']);
        expect(up.endsWith('gamma body')).toBe(true);
        expectOnlyMoved(bare, up, 'delta');
    });

    it('keeps the id of a duplicate title apart by where its heading is', () => {
        const dup = '# T\n\n\n### Same\n\nfirst\n\n\n### Other\n\nmid\n\n\n### Same\n\nsecond\n';
        const out = move(dup, { story: ref(dup, 'same', 1), below: ref(dup, 'same', 0) });
        expect(out).toBe('# T\n\n\n### Same\n\nsecond\n\n\n### Same\n\nfirst\n\n\n### Other\n\nmid\n');
    });
});

describe('planStoryMove: epics, fences and dividers', () => {
    const EPICS = [
        '# Board',
        '',
        '',
        '## First epic',
        '',
        '',
        '### One',
        '',
        'one',
        '',
        '',
        '## Second epic',
        '',
        '',
        '### Two',
        '',
        'two',
        '',
    ].join('\n');

    it('moves a story into another epic and leaves the epic headings in place', () => {
        const out = move(EPICS, { story: ref(EPICS, 'one'), above: ref(EPICS, 'two') });
        expect(out).toBe('# Board\n\n\n## First epic\n\n\n## Second epic\n\n\n### Two\n\ntwo\n\n\n### One\n\none\n');
        const back = move(EPICS, { story: ref(EPICS, 'two'), below: ref(EPICS, 'one') });
        expect(back).toBe('# Board\n\n\n## First epic\n\n\n### Two\n\ntwo\n\n\n### One\n\none\n\n\n## Second epic\n');
    });

    it('does not take a heading inside fenced code as a story boundary', () => {
        const fenced = [
            '# T', '', '',
            '### Real', '', 'text', '', '```md', '### Fake heading', '', '--- fake divider ---', '```', '', 'after the fence', '', '',
            '### Next', '', 'next body', '',
        ].join('\n');
        const layout = scanFileLayout(fenced);
        expect(layout.stories.map(story => story.id)).toEqual(['real', 'next']);
        expect(layout.divider_lines).toEqual([]);
        const out = move(fenced, { story: ref(fenced, 'real'), above: ref(fenced, 'next') });
        expect(order(out)).toEqual(['next', 'real']);
        expect(blockOf(out, 'real')).toContain('### Fake heading');
        expectOnlyMoved(fenced, out, 'real');
    });

    const WITH_LINE = [
        '# T', '', '',
        '### A', '', 'a', '', '',
        '### B', '', 'b', '', '',
        '--- build target ---', '', '',
        '### C', '', 'c', '', '',
        '### D', '', 'd', '',
    ].join('\n');

    it('keeps a card that stays in its group on the side of the line it came from', () => {
        // a dropped between b and the far side card c: stays above the line, after b
        const above = move(WITH_LINE, { story: ref(WITH_LINE, 'a'), above: ref(WITH_LINE, 'b'), below: ref(WITH_LINE, 'c') });
        expect(above.indexOf('### A')).toBeLessThan(above.indexOf('--- build target ---'));
        expect(order(above)).toEqual(['b', 'a', 'c', 'd']);
        // story d dropped in the same gap: stays below the line, before C
        const below = move(WITH_LINE, { story: ref(WITH_LINE, 'd'), above: ref(WITH_LINE, 'b'), below: ref(WITH_LINE, 'c') });
        expect(below.indexOf('### D')).toBeGreaterThan(below.indexOf('--- build target ---'));
        expect(order(below)).toEqual(['a', 'b', 'd', 'c']);
        expectOnlyMoved(WITH_LINE, below, 'd');
    });

    it('crosses the line only when dropped past the card beyond it', () => {
        const down = move(WITH_LINE, { story: ref(WITH_LINE, 'a'), above: ref(WITH_LINE, 'c'), below: ref(WITH_LINE, 'd') });
        expect(order(down)).toEqual(['b', 'c', 'a', 'd']);
        expect(down.indexOf('### A')).toBeGreaterThan(down.indexOf('--- build target ---'));
        const up = move(WITH_LINE, { story: ref(WITH_LINE, 'c'), above: ref(WITH_LINE, 'a'), below: ref(WITH_LINE, 'b') });
        expect(order(up)).toEqual(['a', 'c', 'b', 'd']);
        expect(up.indexOf('### C')).toBeLessThan(up.indexOf('--- build target ---'));
        expectOnlyMoved(WITH_LINE, up, 'c');
    });

    it('leaves a story below the line where it is when it is dropped just under the line', () => {
        const plan = planStoryMove(WITH_LINE, { story: ref(WITH_LINE, 'c'), above: ref(WITH_LINE, 'b'), group_changed: false, field_changes: [] });
        expect(plan).toEqual({ changes: [] });
        const top = move(WITH_LINE, { story: ref(WITH_LINE, 'd'), above: ref(WITH_LINE, 'b') });
        expect(order(top)).toEqual(['a', 'b', 'd', 'c']);
        expect(top.indexOf('### D')).toBeGreaterThan(top.indexOf('--- build target ---'));
    });

    it('follows the neighbour rule for a card from another group, which may land on either side of the line', () => {
        const out = move(WITH_LINE, { story: ref(WITH_LINE, 'd'), above: ref(WITH_LINE, 'b'), below: ref(WITH_LINE, 'c'), group_changed: true });
        expect(order(out)).toEqual(['a', 'b', 'd', 'c']);
        expect(out.indexOf('### D')).toBeLessThan(out.indexOf('--- build target ---'));
        expectOnlyMoved(WITH_LINE, out, 'd');
    });

    it('never moves the divider line itself', () => {
        const out = move(WITH_LINE, { story: ref(WITH_LINE, 'a'), above: ref(WITH_LINE, 'd') });
        expect(out.match(/--- build target ---/g)).toHaveLength(1);
        expect(textLines(out)).toEqual(textLines(WITH_LINE));
    });
});

describe('planStoryMove: group change', () => {
    it('writes the group linetag in the moved text as one set of edits', () => {
        const heading = scanFileLayout(BOARD).stories[0];
        const from = heading.start + '### Alpha [](?status='.length;
        const out = move(BOARD, {
            story: ref(BOARD, 'alpha'), above: ref(BOARD, 'gamma'), group_changed: true,
            field_changes: [{ from, to: from + 'doing'.length, insert: 'done' }],
        });
        expect(order(out)).toEqual(['beta', 'gamma', 'alpha', 'delta']);
        expect(out).toContain('### Alpha [](?status=done)');
        expect(out).not.toContain('status=doing');
        expect(textLines(out)).toEqual(textLines(BOARD.replace('status=doing', 'status=done')));
    });

    it('writes only the linetag when there is no neighbour of the file in the group', () => {
        const heading = scanFileLayout(BOARD).stories[1];
        const at = heading.start + '### Beta'.length;
        const out = move(BOARD, { story: ref(BOARD, 'beta'), group_changed: true, field_changes: [{ from: at, insert: ' [](?status=done)' }] });
        expect(out).toBe(BOARD.replace('### Beta\n', '### Beta [](?status=done)\n'));
    });
});

describe('planStoryMove: refusals', () => {
    it('refuses a story that is no longer where the view saw it', () => {
        const changed = BOARD.replace('### Alpha [](?status=doing)', '### Alpha renamed [](?status=doing)');
        const request: StoryMoveRequest = { story: ref(BOARD, 'alpha'), above: ref(BOARD, 'beta'), group_changed: false, field_changes: [] };
        expect(planStoryMove(changed, request)).toEqual({ code: 'stale' });
        const shifted = `intro line\n\n${BOARD}`;
        expect(planStoryMove(shifted, request)).toEqual({ code: 'stale' });
    });

    it('refuses when a neighbour is gone, or the story is its own neighbour', () => {
        const gone = BOARD.replace('### Beta', '### Beta moved on');
        expect(planStoryMove(gone, { story: ref(BOARD, 'alpha'), above: ref(BOARD, 'beta'), group_changed: false, field_changes: [] })).toEqual({ code: 'stale' });
        expect(planStoryMove(BOARD, { story: ref(BOARD, 'alpha'), above: ref(BOARD, 'alpha'), group_changed: false, field_changes: [] })).toEqual({ code: 'stale' });
    });

    it('refuses a heading offset that is not a story, and a malformed request', () => {
        expect(planStoryMove(BOARD, { story: { id: 'alpha', offset: 3 }, group_changed: false, field_changes: [] })).toEqual({ code: 'stale' });
        expect(planStoryMove(BOARD, { story: { id: 'alpha', offset: -1 }, group_changed: false, field_changes: [] })).toEqual({ code: 'bad_request' });
        expect(planStoryMove(BOARD, { story: ref(BOARD, 'alpha'), group_changed: false, field_changes: [{ from: 'x' as unknown as number, insert: '' }] })).toEqual({ code: 'bad_request' });
    });

    it('refuses a linetag edit that lies outside the story heading line', () => {
        const alpha = scanFileLayout(BOARD).stories[0];
        const out = planStoryMove(BOARD, { story: ref(BOARD, 'alpha'), above: ref(BOARD, 'gamma'), group_changed: true, field_changes: [{ from: alpha.end, insert: 'x' }] });
        expect(out).toEqual({ code: 'bad_request' });
    });
});

describe('planStoryMove: neighbours and boundaries', () => {
    const TWO_LINES = [
        '# T', '', '',
        '### A', '', 'a', '', '',
        '--- first line ---', '', '',
        '### B', '', 'b', '', '',
        '--- second line ---', '', '',
        '### C', '', 'c', '',
    ].join('\n');

    it('leaves a story that sits between two divider lines where it is when it is dropped in the gap around them', () => {
        const plan = planStoryMove(TWO_LINES, { story: ref(TWO_LINES, 'b'), above: ref(TWO_LINES, 'a'), below: ref(TWO_LINES, 'c'), group_changed: false, field_changes: [] });
        expect(plan).toEqual({ changes: [] });
    });

    it('moves a story between two lines past both, in either direction, when the neighbours lie beyond them', () => {
        const down = move(TWO_LINES, { story: ref(TWO_LINES, 'b'), above: ref(TWO_LINES, 'c') });
        expect(order(down)).toEqual(['a', 'c', 'b']);
        expect(down.indexOf('--- second line ---')).toBeLessThan(down.indexOf('### C'));
        expectOnlyMoved(TWO_LINES, down, 'b');
        const up = move(TWO_LINES, { story: ref(TWO_LINES, 'b'), below: ref(TWO_LINES, 'a') });
        expect(order(up)).toEqual(['b', 'a', 'c']);
        expectOnlyMoved(TWO_LINES, up, 'b');
        expect(textLines(up)).toEqual(textLines(TWO_LINES));
    });

    it('moves nothing, and writes no linetag, when there is no neighbour and the group is unchanged', () => {
        expect(planStoryMove(BOARD, { story: ref(BOARD, 'beta'), group_changed: false, field_changes: [] })).toEqual({ changes: [] });
    });

    it('sets a story above the one neighbour below it, past a divider line that lies above that neighbour', () => {
        const lined = ['# T', '', '', '### A', '', 'a', '', '', '--- line ---', '', '', '### B', '', 'b', '', '', '### C', '', 'c', ''].join('\n');
        const out = move(lined, { story: ref(lined, 'c'), below: ref(lined, 'a') });
        expect(order(out)).toEqual(['c', 'a', 'b']);
        expectOnlyMoved(lined, out, 'c');
        expect(out.indexOf('--- line ---')).toBeGreaterThan(out.indexOf('### A'));
    });

    it('moves the last story of a file with and without a trailing newline, and with several trailing blank lines', () => {
        for (const suffix of ['', '\n', '\n\n\n']) {
            const text = BOARD.replace(/\n$/, '') + suffix;
            const up = move(text, { story: ref(text, 'delta'), below: ref(text, 'alpha') });
            expect(order(up)).toEqual(['delta', 'alpha', 'beta', 'gamma']);
            expectOnlyMoved(text, up, 'delta');
            const down = move(text, { story: ref(text, 'alpha'), above: ref(text, 'delta') });
            expect(order(down)).toEqual(['beta', 'gamma', 'delta', 'alpha']);
            expectOnlyMoved(text, down, 'alpha');
            expect(down.endsWith('\n')).toBe(down.trimEnd() !== down);
        }
    });

    it('does not take a ## epic heading directly below a story into the story, and keeps it after the moved block', () => {
        const text = ['# Board', '', '', '### One', '', 'one', '', '## Epic', '', '### Two', '', 'two', ''].join('\n');
        const layout = scanFileLayout(text);
        expect(blockOf(text, 'one')).toBe('### One\n\none');
        expect(layout.stories.map(story => story.id)).toEqual(['one', 'two']);
        const out = move(text, { story: ref(text, 'one'), above: ref(text, 'two') });
        expect(out.indexOf('## Epic')).toBeLessThan(out.indexOf('### Two'));
        expect(order(out)).toEqual(['two', 'one']);
        expect(textLines(out)).toEqual(textLines(text));
    });
});

describe('planStoryMove: front matter and setext headings', () => {
    const FRONT = ['---', 'title: Board', '### not a story', '--- not a divider ---', '---', '# Todo', '', '', '### A', '', 'a', '', '', '### B', '', 'b', ''].join('\n');

    it('reads no story and no divider line from front matter', () => {
        const layout = scanFileLayout(FRONT);
        expect(layout.stories.map(story => story.id)).toEqual(['a', 'b']);
        expect(layout.divider_lines).toEqual([]);
    });

    it('moves a story in a file with front matter and leaves the front matter alone', () => {
        const out = move(FRONT, { story: ref(FRONT, 'a'), above: ref(FRONT, 'b') });
        expect(order(out)).toEqual(['b', 'a']);
        expect(out.startsWith('---\ntitle: Board\n### not a story\n--- not a divider ---\n---\n# Todo\n')).toBe(true);
        expectOnlyMoved(FRONT, out, 'a');
    });

    it('ends a story at a setext heading, as the parser does, so the heading and its text stay where they are', () => {
        const text = ['# Todo', '', '', '### A', '', 'a', '', 'Setext epic', '===========', '', '### B', '', 'b', '', 'Second', '------', '', 'under second', ''].join('\n');
        const layout = scanFileLayout(text);
        expect(layout.stories.map(story => story.id)).toEqual(['a', 'b']);
        expect(blockOf(text, 'a')).toBe('### A\n\na');
        expect(blockOf(text, 'b')).toBe('### B\n\nb');
        const out = move(text, { story: ref(text, 'a'), above: ref(text, 'b') });
        expect(out).toBe(['# Todo', '', '', 'Setext epic', '===========', '', '### B', '', 'b', '', '', '### A', '', 'a', '', '', 'Second', '------', '', 'under second', ''].join('\n'));
    });

    it('does not take a thematic break or a table rule inside a story for a setext heading', () => {
        const text = ['# Todo', '', '', '### A', '', 'a', '', '---', '', 'after the rule', '', '', '### B', '', 'b', ''].join('\n');
        expect(blockOf(text, 'a')).toBe('### A\n\na\n\n---\n\nafter the rule');
    });
});

describe('planStoryMove: malformed requests', () => {
    const base = (): StoryMoveRequest => ({ story: ref(BOARD, 'alpha'), above: ref(BOARD, 'beta'), group_changed: false, field_changes: [] });

    it('answers bad_request for each shape the view could not have sent', () => {
        const bad: Array<Partial<Record<keyof StoryMoveRequest, unknown>>> = [
            { story: undefined },
            { story: null },
            { story: 'alpha' },
            { story: { id: 7, offset: 0 } },
            { story: { id: 'alpha', offset: 1.5 } },
            { story: { id: 'alpha' } },
            { above: { id: 'beta', offset: -3 } },
            { below: 'gamma' },
            { field_changes: undefined },
            { field_changes: 'nope' },
            { field_changes: [null] },
            { field_changes: [{ from: -1, insert: '' }] },
            { field_changes: [{ from: 0, insert: 5 }] },
            { field_changes: [{ from: 5, to: 2, insert: '' }] },
        ];
        for (const override of bad) {
            inContext(JSON.stringify(override), () => expect(planStoryMove(BOARD, { ...base(), ...override } as unknown as StoryMoveRequest)).toEqual({ code: 'bad_request' }));
        }
    });

    it('treats a missing story as stale only when the request is otherwise well formed', () => {
        expect(planStoryMove('', base())).toEqual({ code: 'stale' });
        expect(planStoryMove(BOARD, { ...base(), story: { id: 'nobody', offset: ref(BOARD, 'alpha').offset } })).toEqual({ code: 'stale' });
    });

    it('refuses a story whose id changed while its heading stayed at the same offset', () => {
        const renamed = BOARD.replace('### Alpha [](?status=doing)', '### Omega [](?status=doing)');
        expect(planStoryMove(renamed, base())).toEqual({ code: 'stale' });
    });
});

// runs a check and, when it fails, says which generated case it failed on
function inContext(context: string, check: () => void): void {
    try { check(); } catch (error) { throw new Error(`${context}: ${error instanceof Error ? error.message : String(error)}`); }
}

// a small seeded generator, so a failing board and drop can be reproduced from the seed alone
function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

interface GeneratedBoard { text: string; ids: string[]; dividers: string[] }

// a board of two to eight stories in house style, with dividers, epics, sections, fenced code and thematic breaks
function generateBoard(random: () => number, eol: string): GeneratedBoard {
    const pick = (count: number): number => Math.floor(random() * count);
    const story_count = 2 + pick(7);
    const lines: string[] = ['# Board', '', ''];
    const ids: string[] = [];
    const dividers: string[] = [];
    if (random() < 0.3) { lines.unshift('---', 'title: generated', '### frontmatter heading', '---'); }
    for (let i = 0; i < story_count; i += 1) {
        const id = `story-${i}`;
        ids.push(id);
        if (i > 0 && random() < 0.3) { const label = `line ${dividers.length}`; dividers.push(label); lines.push(`--- ${label} ---`, '', ''); }
        if (i > 0 && random() < 0.15) { lines.push(`## Epic ${i}`, '', ''); }
        lines.push(`### Story ${i} [](?id=${id}&status=doing)`, '');
        const body_kinds = pick(4);
        lines.push(`body of story ${i}`);
        if (body_kinds === 1) { lines.push('', `#### Section ${i}`, '', '+ [ ] a task'); }
        if (body_kinds === 2) { lines.push('', '```md', `### fenced ${i}`, `--- fenced line ${i} ---`, '```'); }
        if (body_kinds === 3) { lines.push('', '---', '', `after the rule ${i}`); }
        lines.push('', '');
    }
    if (random() < 0.5) { lines.pop(); lines.pop(); }
    return { text: lines.join(eol), ids, dividers };
}

// where each story and divider line stands in the text, in order, as the names of the story and divider lines
function structureOf(text: string, dividers: string[], ids: string[]): string[] {
    const found: Array<{ at: number; name: string }> = [];
    for (const id of ids) { found.push({ at: text.indexOf(`(?id=${id}&`), name: id }); }
    for (const label of dividers) { found.push({ at: text.indexOf(`--- ${label} ---`), name: label }); }
    return found.sort((a, b) => a.at - b.at).map(entry => entry.name);
}

describe('planStoryMove: over many generated boards and drops', () => {
    it('keeps every non-blank line, moves the story byte for byte, and never reorders a divider line against a story it was not moved past', () => {
        const random = seeded(20261130);
        let moved = 0;
        let unmoved = 0;
        for (let round = 0; round < 400; round += 1) {
            const eol = random() < 0.25 ? '\r\n' : '\n';
            const board = generateBoard(random, eol);
            const layout = scanFileLayout(board.text);
            expect(layout.stories.map(story => story.id)).toEqual(board.ids);
            const dragged = board.ids[Math.floor(random() * board.ids.length)];
            const others = board.ids.filter(id => id !== dragged);
            const gap = Math.floor(random() * (others.length + 1));
            const request: StoryMoveRequest = {
                story: ref(board.text, dragged),
                ...(gap > 0 ? { above: ref(board.text, others[gap - 1]) } : {}),
                ...(gap < others.length ? { below: ref(board.text, others[gap]) } : {}),
                group_changed: random() < 0.3,
                field_changes: [],
            };
            const context = `round ${round}, moving ${dragged} to gap ${gap} of ${others.length}, group_changed=${request.group_changed}, text ${JSON.stringify(board.text)}`;
            inContext(context, () => {
                const plan = planStoryMove(board.text, request);
                if ('code' in plan) { throw new Error(`refused ${plan.code}`); }
                const after = apply(board.text, plan.changes);
                // no text appears or disappears, and no line changes
                expect(textLines(after)).toEqual(textLines(board.text));
                // the moved story is the same bytes, and so is every other story
                for (const id of board.ids) { expect(blockOf(after, id)).toBe(blockOf(board.text, id)); }
                // the line break style survives
                if (eol === '\r\n') { expect(after.replace(/\r\n/g, '')).not.toContain('\n'); }
                // the divider lines keep their order among themselves, and each keeps its side of every story that was not moved
                const before_order = structureOf(board.text, board.dividers, board.ids);
                const after_order = structureOf(after, board.dividers, board.ids);
                expect(after_order.filter(name => board.dividers.includes(name))).toEqual(before_order.filter(name => board.dividers.includes(name)));
                for (const label of board.dividers) {
                    for (const id of others) {
                        inContext(`${id} against ${label}`, () => expect(after_order.indexOf(id) < after_order.indexOf(label)).toBe(before_order.indexOf(id) < before_order.indexOf(label)));
                    }
                }
                // the other stories keep their order among themselves
                expect(after_order.filter(name => others.includes(name))).toEqual(before_order.filter(name => others.includes(name)));
                if (plan.changes.length > 0) {
                    moved += 1;
                    // the story sits right after the neighbour above the drop, or right before the one below it when none is above
                    const stories_after = after_order.filter(name => board.ids.includes(name));
                    const index = stories_after.indexOf(dragged);
                    if (gap > 0) { expect(stories_after[index - 1]).toBe(others[gap - 1]); } else { expect(stories_after[index + 1]).toBe(others[0]); }
                } else { unmoved += 1; }
                // the move leaves no run of three blank lines that was not there
                const runs = (text: string): number => text.replace(/\r\n/g, '\n').split('\n\n\n\n').length;
                expect(runs(after)).toBe(runs(board.text));
            });
        }
        expect(moved).toBeGreaterThan(100);
        expect(unmoved).toBeGreaterThan(0);
    });

    it('applies the group linetag to the moved block and to nothing else, over the same generated boards', () => {
        const random = seeded(77);
        for (let round = 0; round < 200; round += 1) {
            const board = generateBoard(random, '\n');
            const dragged = board.ids[Math.floor(random() * board.ids.length)];
            const others = board.ids.filter(id => id !== dragged);
            const gap = Math.floor(random() * (others.length + 1));
            const story = scanFileLayout(board.text).stories.find(entry => entry.id === dragged)!;
            const value_at = story.start + board.text.slice(story.start).indexOf('status=doing') + 'status='.length;
            const plan = planStoryMove(board.text, {
                story: ref(board.text, dragged),
                ...(gap > 0 ? { above: ref(board.text, others[gap - 1]) } : {}),
                ...(gap < others.length ? { below: ref(board.text, others[gap]) } : {}),
                group_changed: true,
                field_changes: [{ from: value_at, to: value_at + 'doing'.length, insert: 'done' }],
            });
            if ('code' in plan) { throw new Error(`round ${round} refused ${plan.code}`); }
            inContext(`round ${round}, text ${JSON.stringify(board.text)}`, () => {
                const after = apply(board.text, plan.changes);
                const retagged = board.text.replace(new RegExp(`(\\(\\?id=${dragged}&status=)doing`), '$1done');
                expect(textLines(after)).toEqual(textLines(retagged));
                expect(blockOf(after, dragged)).toBe(blockOf(board.text, dragged).replace('status=doing', 'status=done'));
                for (const id of others) { expect(blockOf(after, id)).toBe(blockOf(board.text, id)); }
            });
        }
    });
});
