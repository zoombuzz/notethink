import {
    COORDINATOR_BOARD_MAX_STORIES,
    COORDINATOR_SEND_BODY_MAX_CHARS,
    COORDINATOR_VENDOR_NAMES,
    boardDocFor,
    boardLineFloor,
    shipLinePosition,
    buildTargetPosition,
    parseBoardLayout,
    planBoardMove,
    buildCoordinatorEnvelope,
    compactStamp,
    boardLinesFrom,
    coordinatorsFrom,
    isCoordinatorEntry,
    isCoordinatorVendorName,
    isMarkerPushed,
    isSafeCoordinatorName,
    isShippable,
    mailboxInboxSegments,
    sameCommit,
    parseBoardStories,
    type BoardLineFacts,
    type BoardStory,
} from './coordinatorops';
import type { ResolvedRegistryAgent } from './agentregistryops';

const BOARD = [
    '# Todo',
    '',
    '',
    '### Alpha story [](?id=alpha&status=doing)',
    '',
    '+ [X] done task [](?work=manual)',
    '+ [ ] open task one',
    '+ [ ] reply to the vendor [](?work=manual)',
    '',
    '',
    '### Beta story [](?id=beta)',
    '',
    '+ [ ] build the shared piece [](?delegate=repo-b)',
    '',
    '',
    '### Gamma story with no tags',
    '',
    '+ [ ] nothing special',
    '',
    '',
    '#### a sub heading that is not a story',
    '',
].join('\n');

function agent(overrides: Partial<ResolvedRegistryAgent> = {}): ResolvedRegistryAgent {
    return {
        agent: 'coord-demo', vendor: 'claude-code', repo: '/ws/demo', state: 'working', story: 'alpha', session_ids: [],
        root_path: '/ws/demo', repo_relative: 'demo', agent_kind: 'coordinator', machine: 'host-a', open_convoys: ['c1'],
        ...overrides,
    };
}

describe('parseBoardStories', () => {
    it('reads each ### heading with its id, status, convoys and operator steps', () => {
        const stories = parseBoardStories(BOARD);
        expect(stories.map(story => story.id)).toEqual(['alpha', 'beta', 'gamma-story-with-no-tags']);
        expect(stories[0]).toMatchObject({ title: 'Alpha story', status: 'doing', convoys: [], operator_steps: ['reply to the vendor'] });
        expect(stories[1]).toMatchObject({ status: '', convoys: ['repo-b'], operator_steps: [] });
        expect(stories[2]).toMatchObject({ convoys: [], operator_steps: [] });
    });

    it('ignores a ticked task, and a heading deeper than three hashes', () => {
        const stories = parseBoardStories(BOARD);
        expect(stories).toHaveLength(3);
        expect(stories[0].operator_steps).not.toContain('done task');
    });

    it('gives nothing for a text with no story', () => {
        expect(parseBoardStories('# Todo\n\nplain\n')).toEqual([]);
    });

    it('ends a story at a divider line, so a task line below the divider belongs to no story', () => {
        const text = [
            '### Above [](?status=doing)',
            '+ [ ] a task [](?work=manual)',
            '',
            '--- build target --- [](?nt_divider=build-target)',
            '+ [ ] below the line [](?work=manual)',
            '',
            '### Below',
            '+ [ ] other [](?work=manual)',
            '',
        ].join('\n');
        const stories = parseBoardStories(text);
        expect(stories.map(story => story.id)).toEqual(['above', 'below']);
        expect(stories[0].operator_steps).toEqual(['a task']);
        expect(stories[1].operator_steps).toEqual(['other']);
    });

    it('reads any labelled divider the same way, and a thematic break as no divider', () => {
        const labelled = parseBoardStories('### A\n--- ship gate ---\n+ [ ] x [](?work=manual)\n');
        expect(labelled[0].operator_steps).toEqual([]);
        const thematic = parseBoardStories('### A\n---\n+ [ ] x [](?work=manual)\n');
        expect(thematic[0].operator_steps).toEqual(['x']);
    });
});

describe('who a view lists', () => {
    it('lists an entry naming no kind or a coordinator, never another kind', () => {
        expect(isCoordinatorEntry({ agent_kind: '' })).toBe(true);
        expect(isCoordinatorEntry({})).toBe(true);
        expect(isCoordinatorEntry({ agent_kind: 'coordinator' })).toBe(true);
        expect(isCoordinatorEntry({ agent_kind: 'overseer' })).toBe(false);
        expect(isCoordinatorEntry({ agent_kind: 'session' })).toBe(false);
    });

    it('accepts only names that are safe in a path and a target', () => {
        for (const name of ['coord-demo', 'host-a', 'a.b_c-1']) { expect(isSafeCoordinatorName(name)).toBe(true); }
        for (const name of ['', '-x', '../x', 'a/b', 'a b', 'a@b']) { expect(isSafeCoordinatorName(name)).toBe(false); }
    });
});

describe('coordinatorsFrom', () => {
    const docs = [
        { doc_path: 'demo/docstech/users/dev/todo.md', text: BOARD },
        { doc_path: 'demo/docstech/users/dev/done.md', text: '### Old\n' },
        { doc_path: 'other/docstech/users/dev/todo.md', text: '### Elsewhere\n' },
    ];

    it('places each coordinator on its own repository\'s board with the stories of its board', () => {
        const [row] = coordinatorsFrom([agent()], docs);
        expect(row).toMatchObject({ agent: 'coord-demo', machine: 'host-a', open_convoys: ['c1'], root_relative: 'demo', board_doc_path: 'demo/docstech/users/dev/todo.md' });
        expect(row.board_stories.map(story => story.id)).toEqual(['alpha', 'beta', 'gamma-story-with-no-tags']);
    });

    it('never carries a mailbox, pane, session or absolute path', () => {
        const text = JSON.stringify(coordinatorsFrom([agent({ session_ids: ['sess-1'] })], docs));
        expect(text).not.toContain('sess-1');
        expect(text).not.toContain('/ws/demo');
        expect(text).not.toContain('mailbox');
    });

    it('omits an overseer, an entry with no machine and an unsafe name, and sorts by name', () => {
        const rows = coordinatorsFrom([
            agent({ agent: 'coord-zed', repo_relative: 'other' }),
            agent({ agent: 'overseer', agent_kind: 'overseer' }),
            agent({ agent: 'coord-nomachine', machine: '' }),
            agent({ agent: '../evil' }),
            agent({ agent: 'coord-alpha' }),
        ], docs);
        expect(rows.map(row => row.agent)).toEqual(['coord-alpha', 'coord-zed']);
    });

    it('has an empty board for a repository with no todo.md', () => {
        const [row] = coordinatorsFrom([agent({ repo_relative: 'bare' })], docs);
        expect(row).toMatchObject({ board_stories: [] });
        expect(row.board_doc_path).toBeUndefined();
    });

    it('finds a board at the workspace root when the repository is the workspace folder', () => {
        const root_docs = [{ doc_path: 'docstech/users/dev/todo.md', text: BOARD }];
        expect(boardDocFor(root_docs, '')?.doc_path).toBe('docstech/users/dev/todo.md');
        expect(boardDocFor(root_docs, 'demo')).toBeUndefined();
    });

    it('takes the first user\'s board, in path order, and not a nested path', () => {
        const two = [
            { doc_path: 'demo/docstech/users/zed/todo.md', text: '### Z\n' },
            { doc_path: 'demo/docstech/users/amy/todo.md', text: '### A\n' },
            { doc_path: 'demo/docstech/users/amy/sub/todo.md', text: '### S\n' },
        ];
        expect(boardDocFor(two, 'demo')?.doc_path).toBe('demo/docstech/users/amy/todo.md');
    });
});

describe('buildCoordinatorEnvelope', () => {
    const NOW = new Date('2026-11-11T09:30:00.123Z');

    it('builds a version 0 request addressed to <agent>@<machine>', () => {
        expect(buildCoordinatorEnvelope({ agent: 'coord-demo', machine: 'host-a', body: '  please look at beta \n', now: NOW, rand_hex: 'abc123' })).toEqual({
            v: 0, id: '20261111T093000Z-abc123', sender: 'notethink', sender_kind: 'operator', origin_machine: 'host-a', target: 'coord-demo@host-a',
            task_id: '20261111T093000Z-abc123', reply_to: '', kind: 'request', state: 'submitted', body: 'please look at beta', created_at: '2026-11-11T09:30:00Z',
        });
    });

    it('refuses an empty or oversize message, an unsafe name and a malformed suffix', () => {
        const base = { agent: 'coord-demo', machine: 'host-a', body: 'hi', now: NOW, rand_hex: 'abc123' };
        expect(buildCoordinatorEnvelope({ ...base, body: '   ' })).toBeUndefined();
        expect(buildCoordinatorEnvelope({ ...base, body: 'x'.repeat(COORDINATOR_SEND_BODY_MAX_CHARS + 1) })).toBeUndefined();
        expect(buildCoordinatorEnvelope({ ...base, agent: '../x' })).toBeUndefined();
        expect(buildCoordinatorEnvelope({ ...base, machine: 'a b' })).toBeUndefined();
        expect(buildCoordinatorEnvelope({ ...base, rand_hex: 'ZZZZZZ' })).toBeUndefined();
        expect(buildCoordinatorEnvelope({ ...base, body: 'x'.repeat(COORDINATOR_SEND_BODY_MAX_CHARS) })).toBeDefined();
    });

    it('builds a vendor-change envelope of kind vendor whose body names the registry vendor', () => {
        expect(buildCoordinatorEnvelope({ agent: 'coord-demo', machine: 'host-a', kind: 'vendor', vendor: 'agy', now: NOW, rand_hex: 'abc123' })).toEqual({
            v: 0, id: '20261111T093000Z-abc123', sender: 'notethink', sender_kind: 'operator', origin_machine: 'host-a', target: 'coord-demo@host-a',
            task_id: '20261111T093000Z-abc123', reply_to: '', kind: 'vendor', state: 'submitted', body: { vendor: 'agy' }, created_at: '2026-11-11T09:30:00Z',
        });
        for (const vendor of COORDINATOR_VENDOR_NAMES) {
            expect(buildCoordinatorEnvelope({ agent: 'coord-demo', machine: 'host-a', kind: 'vendor', vendor, now: NOW, rand_hex: 'abc123' })?.body).toEqual({ vendor });
        }
    });

    it('refuses a vendor change naming an unknown vendor, an unsafe name or a malformed suffix', () => {
        const base = { agent: 'coord-demo', machine: 'host-a', kind: 'vendor' as const, vendor: 'claude', now: NOW, rand_hex: 'abc123' };
        expect(buildCoordinatorEnvelope({ ...base, vendor: 'claude-code' })).toBeUndefined();
        expect(buildCoordinatorEnvelope({ ...base, vendor: '' })).toBeUndefined();
        expect(buildCoordinatorEnvelope({ ...base, agent: '../x' })).toBeUndefined();
        expect(buildCoordinatorEnvelope({ ...base, rand_hex: 'zz' })).toBeUndefined();
        expect(isCoordinatorVendorName('codex')).toBe(true);
        expect(isCoordinatorVendorName('antigravity')).toBe(false);
    });

    it('names the compact stamp and the inbox path it files under', () => {
        expect(compactStamp(NOW)).toBe('20261111T093000Z');
        expect(mailboxInboxSegments('coord-demo')).toEqual(['mailboxes', 'coord-demo', 'inbox']);
    });
});

function story(id: string, fields: Partial<BoardStory> = {}): BoardStory {
    return { id, title: id, status: '', convoys: [], operator_steps: [], markers: [], open_question: false, blocked: false, line_start: 0, line: `### ${id}`, ...fields };
}

describe('parseBoardStories line facts', () => {
    const text = [
        '### Plain one [](?id=sent-one&sent=go-1)',
        '+ [ ] a task',
        '',
        '### Asked [](?id=asked&status=doing)',
        '+ open question (decision): which way',
        '',
        '### Stuck [](?id=stuck&status=doing)',
        '+ blocked on the vendor: waiting',
        '',
        '### Placed [](?id=placed&sent=go-2&coord=host-a, host-b)',
        '',
        '### Plain [](?id=plain)',
        '+ open questions are not a line shape',
        '+ [X] blocked tasks that are ticked do not count',
    ].join('\n');

    it('reads an open question and a blocked note', () => {
        const stories = parseBoardStories(text);
        expect(stories.map(s => [s.id, s.open_question, s.blocked])).toEqual([
            ['sent-one', false, false],
            ['asked', true, false],
            ['stuck', false, true],
            ['placed', false, false],
            ['plain', false, false],
        ]);
    });

    it('reads the machines a coord tag names', () => {
        const stories = parseBoardStories(text);
        expect(stories.map(s => s.markers)).toEqual([[], [], [], ['host-a', 'host-b'], []]);
    });
});

describe('isShippable', () => {
    it('takes a story at code-review or testing, or one the ready marker names', () => {
        expect(isShippable(story('a', { status: 'code-review' }), [])).toBe(true);
        expect(isShippable(story('a', { status: 'testing' }), [])).toBe(true);
        expect(isShippable(story('a', { status: 'doing' }), ['a'])).toBe(true);
        expect(isShippable(story('a', { status: 'doing' }), ['b'])).toBe(false);
    });
});

describe('sameCommit', () => {
    it('compares a short and a long sha by prefix, in either order, ignoring case', () => {
        const long = '6c3d7f27bfb747f9c2c42e9539288a6c19242425';
        expect(sameCommit(long, '6c3d7f2')).toBe(true);
        expect(sameCommit('6C3D7F2', long)).toBe(true);
        expect(sameCommit(long, long)).toBe(true);
        expect(sameCommit(long, '6c3d7f3')).toBe(false);
    });

    it('is false for a missing sha or one too short to name a commit', () => {
        expect(sameCommit(undefined, '6c3d7f2')).toBe(false);
        expect(sameCommit('', '')).toBe(false);
        expect(sameCommit('6c3', '6c3d7f2')).toBe(false);
    });
});

describe('isMarkerPushed', () => {
    const marker = '6c3d7f27bfb747f9c2c42e9539288a6c19242425';
    const other = '9e95da3f38e17d425b75e48406a05f6a0e6bd784';

    it('is pushed when the branch has an upstream and nothing ahead of it', () => {
        expect(isMarkerPushed(marker, { has_upstream: true, ahead: 0 })).toBe(true);
        expect(isMarkerPushed(marker, { has_upstream: true })).toBe(true);
    });

    it('is pushed when the marker is the upstream commit, whichever sha is short', () => {
        expect(isMarkerPushed(marker, { has_upstream: true, ahead: 2, upstream_sha: marker.slice(0, 7) })).toBe(true);
        expect(isMarkerPushed(marker.slice(0, 10), { has_upstream: true, ahead: 2, upstream_sha: marker })).toBe(true);
    });

    it('is pushed when a complete list of the unpushed commits leaves the marker out', () => {
        expect(isMarkerPushed(marker, { has_upstream: true, ahead: 1, upstream_sha: other, pending_shas: [other], pending_complete: true })).toBe(true);
    });

    it('is not pushed when the marker is among the unpushed commits', () => {
        expect(isMarkerPushed(marker, { has_upstream: true, ahead: 1, upstream_sha: other, pending_shas: [marker], pending_complete: true })).toBe(false);
        expect(isMarkerPushed(marker.slice(0, 8), { has_upstream: true, ahead: 1, pending_shas: [marker], pending_complete: true })).toBe(false);
    });

    it('counts the marker when git cannot say', () => {
        expect(isMarkerPushed(marker, undefined)).toBe(false);
        expect(isMarkerPushed(marker, { has_upstream: false })).toBe(false);
        expect(isMarkerPushed(marker, { has_upstream: true, ahead: 1, pending_shas: [other], pending_complete: false })).toBe(false);
        expect(isMarkerPushed(marker, { has_upstream: true, ahead: 1 })).toBe(false);
        expect(isMarkerPushed('', { has_upstream: true, ahead: 1, pending_shas: [other], pending_complete: true })).toBe(false);
    });
});

describe('shipLinePosition and buildTargetPosition', () => {
    it('ends the ship line at the unbroken run of shippable stories from the top, stopping at the first story that is not', () => {
        const stories = [story('a', { status: 'code-review' }), story('b', { status: 'testing' }), story('c'), story('d', { status: 'code-review' })];
        expect(shipLinePosition(stories)).toBe(2);
        expect(shipLinePosition(stories, { ready_ids: ['c'] })).toBe(4);
    });

    it('draws no ship line when the first story is not shippable, however many below it are', () => {
        const stories = [story('a'), story('b', { status: 'code-review' }), story('c', { status: 'code-review' })];
        expect(shipLinePosition(stories)).toBe(0);
        expect(shipLinePosition(stories, { ready_ids: ['b'] })).toBe(0);
        expect(shipLinePosition([])).toBe(0);
    });

    it('takes the build target position from the lowest written line, and none from a board with no line', () => {
        const text = '### A\n\n\n--- build target ---\n\n\n### B\n\n\n--- other ---\n\n\n===  build target  ===\n\n\n### C\n';
        const { stories, build_targets } = parseBoardLayout(text);
        expect(stories.map(s => s.id)).toEqual(['a', 'b', 'c']);
        expect(build_targets.map(line => line.after)).toEqual([1, 2]);
        expect(buildTargetPosition(build_targets)).toBe(2);
        expect(buildTargetPosition(parseBoardLayout('### A\n').build_targets)).toBeUndefined();
    });

    it('reads a build target line by its linetag as well as its label, and a CRLF board', () => {
        const text = '### A\r\n\r\n--- go --- [](?nt_divider=build-target)\r\n\r\n### B\r\n';
        const { stories, build_targets } = parseBoardLayout(text);
        expect(stories.map(s => s.title)).toEqual(['A', 'B']);
        expect(build_targets).toEqual([{ after: 1, start: text.indexOf('--- go'), end: text.indexOf('\r\n\r\n### B') }]);
    });

    it('keeps the lines off a coordinator row, since they are read from the boards alone', () => {
        const docs = [{ doc_path: 'demo/docstech/users/dev/todo.md', text: '### One [](?id=one&status=doing)\n' }];
        const [row] = coordinatorsFrom([agent()], docs);
        expect(row).not.toHaveProperty('build_after');
        expect(row).not.toHaveProperty('ship_after');
    });
});

describe('boardLinesFrom', () => {
    const TEXT = '# Todo\n\n\n### One [](?id=one)\n\n\n--- build target ---\n\n\n### Two [](?id=two)\n\n\n### Three [](?id=three&status=code-review)\n';
    const docs = [
        { doc_path: 'demo/docstech/users/dev/todo.md', text: TEXT },
        { doc_path: 'demo/docstech/users/dev/done.md', text: '### Old [](?id=old&status=doing)\n' },
        { doc_path: 'notes/todo.md', text: TEXT },
        { doc_path: 'bare/docstech/users/dev/todo.md', text: '# Todo\n' },
    ];

    it('never takes a batch line for a build target line, in any of its four forms', () => {
        const path = 'demo/docstech/users/dev/todo.md';
        for (const line of ['--- batch ---', '___ Batch ___', '=== BATCH ===', '--- - batch - ---', '--- building now --- [](?nt_divider=batch)']) {
            const [entry] = boardLinesFrom([{ doc_path: path, text: `### One [](?id=one)\n\n\n${line}\n\n\n### Two [](?id=two)\n` }]);
            expect(entry.build_after).toBeUndefined();
        }
    });

    it('places lines the same whether or not a story carries the retired sent tag', () => {
        const path = 'demo/docstech/users/dev/todo.md';
        const plain = '### One [](?id=one)\n\n\n--- build target ---\n\n\n### Two [](?id=two)\n';
        const sent = plain.replace('?id=one', '?id=one&sent=go-1').replace('?id=two', '?id=two&sent=go-1');
        expect(boardLinesFrom([{ doc_path: path, text: sent }])).toEqual(boardLinesFrom([{ doc_path: path, text: plain }]));
    });

    it('leaves build_after out of a board with no build target line', () => {
        const [entry] = boardLinesFrom([{ doc_path: 'demo/docstech/users/dev/todo.md', text: '### One [](?id=one)\n' }]);
        expect(entry).not.toHaveProperty('build_after');
    });

    it('computes each user todo.md board alone, with no coordinator, leaving out done.md, other todo.md files and boards with no story', () => {
        expect(boardLinesFrom(docs)).toEqual([
            {
                doc_path: 'demo/docstech/users/dev/todo.md',
                story_ids: ['one', 'two', 'three'],
                story_titles: ['One', 'Two', 'Three'],
                build_after: 1,
                ship_after: 0,
                floor_after: 0,
            },
        ]);
    });

    it('takes the facts of the board a document path names, leaving other boards to the statuses', () => {
        const text = '### One [](?id=one)\n\n\n--- build target ---\n\n\n### Two [](?id=two)\n';
        const boards = [{ doc_path: 'demo/docstech/users/dev/todo.md', text }, { doc_path: 'other/docstech/users/dev/todo.md', text }];
        const lines = boardLinesFrom(boards, new Map([['demo/docstech/users/dev/todo.md', { ready_ids: ['one', 'two'], in_flight: ['one'] }]]));
        expect(lines.map(entry => [entry.doc_path, entry.build_after, entry.ship_after])).toEqual([['demo/docstech/users/dev/todo.md', 1, 2], ['other/docstech/users/dev/todo.md', 1, 0]]);
    });

    it('keeps both lines on a board where two stories share an id', () => {
        const text = '### Same [](?id=same&status=code-review)\n\n\n### Same [](?id=same)\n\n\n--- build target ---\n';
        const [entry] = boardLinesFrom([{ doc_path: 'demo/docstech/users/dev/todo.md', text }]);
        expect(entry).toMatchObject({ story_ids: ['same', 'same'], build_after: 2, ship_after: 1 });
    });

    it('puts boards in path order and bounds the story ids a board lists', () => {
        const long = Array.from({ length: COORDINATOR_BOARD_MAX_STORIES + 20 }, (_, i) => `### S${i} [](?id=s${i})\n`).join('\n\n') + '\n\n\n--- build target ---\n';
        const [entry] = boardLinesFrom([{ doc_path: 'z/docstech/users/dev/todo.md', text: long }]);
        expect(entry.story_ids).toHaveLength(COORDINATOR_BOARD_MAX_STORIES);
        expect(entry.build_after).toBe(COORDINATOR_BOARD_MAX_STORIES);
        const sorted = boardLinesFrom([{ doc_path: 'b/docstech/users/dev/todo.md', text: TEXT }, { doc_path: 'a/docstech/users/dev/todo.md', text: TEXT }]);
        expect(sorted.map(item => item.doc_path)).toEqual(['a/docstech/users/dev/todo.md', 'b/docstech/users/dev/todo.md']);
    });
});


describe('boardLineFloor', () => {
    it('is the ship line, or just below the lowest story in flight when that is lower', () => {
        const stories = [story('a', { status: 'code-review' }), story('b'), story('c'), story('d')];
        expect(boardLineFloor(stories)).toBe(1);
        expect(boardLineFloor(stories, { in_flight: ['b'] })).toBe(2);
        expect(boardLineFloor(stories, { in_flight: ['b', 'c'] })).toBe(3);
        expect(boardLineFloor([story('a')])).toBe(0);
    });
});

describe('fenced code is never board structure', () => {
    const GAP = '\n\n\n';
    const LINE = '--- build target --- [](?nt_divider=build-target)';
    const apply = (text: string, plan: ReturnType<typeof planBoardMove>): string => {
        if ('code' in plan) { throw new Error(plan.code); }
        return [...plan.changes].sort((a, b) => b.from - a.from).reduce((out, change) => out.slice(0, change.from) + change.insert + out.slice(change.to ?? change.from), text);
    };
    const board = (fence: string, body: string[]): string => ['# Todo', '', '', '### One [](?id=one)', '', fence, ...body, fence, '', '', '### Two [](?id=two)', '', '+ [ ] a task', ''].join('\n');

    it.each(['```', '~~~', '````'])('reads no story or line inside a %s fence', fence => {
        const layout = parseBoardLayout(board(fence, ['### ghost', '--- build target ---']));
        expect(layout.stories.map(story => story.id)).toEqual(['one', 'two']);
        expect(layout.build_targets).toEqual([]);
    });

    it('does not let a shorter or different fence line close a fence', () => {
        const text = ['### One', '', '````', '```', '### ghost', '~~~~', '````', '', '### Two'].join('\n');
        expect(parseBoardLayout(text).stories.map(story => story.id)).toEqual(['one', 'two']);
    });

    it('writes the line after a story whose body holds a fenced heading, outside the fence', () => {
        const text = board('```', ['### ghost']);
        const out = apply(text, planBoardMove(text, {}, 1, 'one', true));
        expect(out).toBe(text.replace('### Two', `${LINE}${GAP}### Two`));
    });

    it('moves a written line past a fenced heading and a fenced line without joining inside the fence', () => {
        const text = ['# Todo', '', '', LINE, '', '', '### One [](?id=one)', '', '~~~', '### ghost', '--- build target ---', '~~~', '', '', '### Two [](?id=two)', '', '+ [ ] a task', ''].join('\n');
        const out = apply(text, planBoardMove(text, {}, 1, 'one'));
        expect(out).toBe(['# Todo', '', '', '### One [](?id=one)', '', '~~~', '### ghost', '--- build target ---', '~~~', '', '', LINE, '', '', '### Two [](?id=two)', '', '+ [ ] a task', ''].join('\n'));
    });

    it('treats an unclosed fence as running to the end of the file', () => {
        const text = ['### One [](?id=one)', '', '```', '### ghost', '--- build target ---'].join('\n');
        const layout = parseBoardLayout(text);
        expect(layout.stories.map(story => story.id)).toEqual(['one']);
        expect(layout.build_targets).toEqual([]);
        const out = apply(text, planBoardMove(text, {}, 1, 'one', true));
        expect(out.startsWith(text)).toBe(true);
        expect(out.endsWith(LINE)).toBe(true);
    });

    it('does not count a fenced open task as the story\'s', () => {
        const text = ['### One [](?id=one)', '', '```', '+ [ ] a task [](?work=manual)', '```'].join('\n');
        expect(parseBoardLayout(text).stories[0].operator_steps).toEqual([]);
    });
});

describe('planBoardMove', () => {
    const GAP = '\n\n\n';
    const LINE = '--- build target ---';
    const BOARD_TEXT = [
        '# Todo',
        '',
        '',
        '### Shipped [](?id=shipped&status=code-review)',
        '',
        '+ [X] done',
        '',
        '',
        '### Next [](?id=next)',
        '',
        '+ [ ] a task',
        '',
        '',
        LINE,
        '',
        '',
        '### Asked [](?id=asked)',
        '',
        '+ open question (decision): which way',
        '',
        '',
        '### Later [](?id=later&status=doing)',
        '',
        '',
        '### Last',
        '',
        '+ [ ] a task',
        '',
    ].join('\n');

    function planned(text: string, after: number, facts: BoardLineFacts = {}, after_id?: string): string {
        const plan = planBoardMove(text, facts, after, after_id);
        if ('code' in plan) { throw new Error(plan.code); }
        return [...plan.changes].sort((a, b) => b.from - a.from).reduce((out, change) => out.slice(0, change.from) + change.insert + out.slice(change.to ?? change.from), text);
    }

    // the board with its build target lines taken out and the blank runs left alone
    function withoutLine(text: string): string {
        return text.replace(/\r?\n/g, '\n').split('\n').filter(line => !/^---[ \t]+build target[ \t]+---|^===[ \t]+build target[ \t]+===/.test(line)).join('\n').replace(/\n{3,}/g, GAP).trimEnd();
    }

    it('moves the line down past one story, with two blank lines either side and nothing else changed', () => {
        const edited = planned(BOARD_TEXT, 3);
        expect(edited).toBe(BOARD_TEXT.replace(`${LINE}\n\n\n### Asked`, '### Asked').replace('### Later', `${LINE}\n\n\n### Later`).replace('+ open question (decision): which way\n\n\n', '+ open question (decision): which way\n\n\n'));
        expect(edited).toContain(`which way${GAP}${LINE}${GAP}### Later`);
        expect(withoutLine(edited)).toBe(withoutLine(BOARD_TEXT));
    });

    it('moves the line up, to the top where the floor allows, and to the bottom', () => {
        expect(planned(BOARD_TEXT, 1, {}, 'shipped')).toContain(`+ [X] done${GAP}${LINE}${GAP}### Next`);
        const no_ship = BOARD_TEXT.replace('&status=code-review', '');
        const top = planned(no_ship, 0);
        expect(top).toBe(`# Todo${GAP}${LINE}${GAP}### Shipped [](?id=shipped)\n\n+ [X] done${GAP}### Next [](?id=next)\n\n+ [ ] a task${GAP}### Asked [](?id=asked)\n\n+ open question (decision): which way${GAP}### Later [](?id=later&status=doing)${GAP}### Last\n\n+ [ ] a task\n`);
        const bottom = planned(BOARD_TEXT, 5);
        expect(bottom.endsWith(`+ [ ] a task${GAP}${LINE}\n`)).toBe(true);
        expect(withoutLine(bottom)).toBe(withoutLine(BOARD_TEXT));
        expect(withoutLine(top)).toBe(withoutLine(no_ship));
    });

    it('changes nothing for a drop where the line already is, and writes no sent tag', () => {
        expect(planBoardMove(BOARD_TEXT, {}, 2)).toEqual({ changes: [] });
        expect(planned(BOARD_TEXT, 4)).not.toContain('sent=');
    });

    describe('writing the line into a board that has none', () => {
        const WRITTEN = '--- build target --- [](?nt_divider=build-target)';
        const BARE = [
            '# Todo',
            '',
            '',
            '### One [](?id=one)',
            '',
            '#### Tasks',
            '',
            '+ [ ] a task',
            '',
            '',
            '### Two [](?id=two)',
            '',
            '+ [ ] a task',
            '',
            '',
            '### Three [](?id=three)',
            '',
            '+ [ ] a task',
            '',
        ].join('\n');

        function inserted(text: string, after: number, after_id?: string, facts: BoardLineFacts = {}): string {
            const plan = planBoardMove(text, facts, after, after_id, true);
            if ('code' in plan) { throw new Error(plan.code); }
            return [...plan.changes].sort((a, b) => b.from - a.from).reduce((out, change) => out.slice(0, change.from) + change.insert + out.slice(change.to ?? change.from), text);
        }

        it('writes it at the top, in the middle and at the bottom, with two blank lines either side and nothing else changed', () => {
            expect(inserted(BARE, 0, '')).toBe(BARE.replace('# Todo\n\n\n', `# Todo${GAP}${WRITTEN}${GAP}`));
            expect(inserted(BARE, 2, 'two')).toBe(BARE.replace('### Three', `${WRITTEN}${GAP}### Three`));
            const bottom = inserted(BARE, 3, 'three');
            expect(bottom).toBe(`${BARE.trimEnd()}${GAP}${WRITTEN}\n`);
        });

        it('writes it after a story with sections, below the whole story', () => {
            const edited = inserted(BARE, 1, 'one');
            expect(edited).toContain(`#### Tasks\n\n+ [ ] a task${GAP}${WRITTEN}${GAP}### Two`);
            expect(edited.replace(`${WRITTEN}${GAP}`, '')).toBe(BARE);
        });

        it('writes it before another divider in the gap, and keeps CRLF', () => {
            const batch = BARE.replace('### Three', `--- batch --- [](?nt_divider=batch)${GAP}### Three`);
            expect(inserted(batch, 2, 'two')).toContain(`+ [ ] a task${GAP}${WRITTEN}${GAP}--- batch ---`);
            const crlf = BARE.replace(/\n/g, '\r\n');
            const edited = inserted(crlf, 2, 'two');
            expect(edited).toContain(`+ [ ] a task\r\n\r\n\r\n${WRITTEN}\r\n\r\n\r\n### Three`);
            expect(edited.replace(/\r\n/g, '').includes('\n')).toBe(false);
        });

        it('is refused for a board that has gained a line, or a move for a board that has lost its own', () => {
            const with_line = BARE.replace('### Three', `${WRITTEN}${GAP}### Three`);
            expect(planBoardMove(with_line, {}, 1, 'one', true)).toEqual({ code: 'bad_position' });
            expect(planBoardMove(BARE, {}, 1, 'one', false)).toEqual({ code: 'bad_position' });
        });

        it('is refused for a stale story, a drop above the floor and a position off the board', () => {
            expect(planBoardMove(BARE, {}, 2, 'one', true)).toEqual({ code: 'bad_position' });
            expect(planBoardMove(BARE, {}, 9, undefined, true)).toEqual({ code: 'bad_position' });
            expect(planBoardMove(BARE, { in_flight: ['two'] }, 1, 'one', true)).toEqual({ code: 'above_floor' });
            expect(planBoardMove(BARE.replace('### One [](?id=one)', '### One [](?id=one&status=code-review)'), {}, 0, '', true)).toEqual({ code: 'above_floor' });
        });
    });

    it('refuses a drop above the ship line or a story in flight, a board with no line, and a position that is not on the board', () => {
        expect(planBoardMove(BOARD_TEXT, {}, 0)).toEqual({ code: 'above_floor' });
        expect(planBoardMove(BOARD_TEXT, { in_flight: ['next'] }, 1)).toEqual({ code: 'above_floor' });
        expect(planBoardMove(withoutLine(BOARD_TEXT), {}, 3)).toEqual({ code: 'bad_position' });
        expect(planBoardMove(BOARD_TEXT, {}, 9)).toEqual({ code: 'bad_position' });
        expect(planBoardMove(BOARD_TEXT, {}, -1)).toEqual({ code: 'bad_position' });
        expect(planBoardMove(BOARD_TEXT, {}, 2.5)).toEqual({ code: 'bad_position' });
    });

    it('refuses a drop whose story above is no longer the one the view saw', () => {
        expect(planBoardMove(BOARD_TEXT, {}, 3, 'asked')).not.toHaveProperty('code');
        expect(planBoardMove(BOARD_TEXT, {}, 3, 'later')).toEqual({ code: 'bad_position' });
        expect(planBoardMove(BOARD_TEXT, {}, 3, '')).toEqual({ code: 'bad_position' });
    });

    it('moves only the lowest of two build target lines', () => {
        const two = BOARD_TEXT.replace('### Last', `${LINE}${GAP}### Last`);
        const edited = planned(two, 3);
        expect(edited).toContain(`${LINE}${GAP}### Asked`);
        expect(edited.match(/--- build target ---/g)).toHaveLength(2);
        expect(edited).toContain(`which way${GAP}${LINE}${GAP}### Later`);
        expect(edited).not.toContain(`a task${GAP}${LINE}${GAP}### Last`);
    });

    it('keeps another divider in the gap it drops into where it was among the stories', () => {
        const other = BOARD_TEXT.replace('### Later', '--- note ---\n\n\n### Later');
        const edited = planned(other, 3);
        expect(edited).toContain(`which way${GAP}${LINE}${GAP}--- note ---${GAP}### Later`);
        expect(withoutLine(edited)).toBe(withoutLine(other));
    });

    it('moves a line of the equals form with its linetag kept as written', () => {
        const written = '=== build target === [](?nt_divider=build-target&x=1)';
        const text = BOARD_TEXT.replace(LINE, written);
        const edited = planned(text, 3);
        expect(edited).toContain(`which way${GAP}${written}${GAP}### Later`);
        const by_tag = BOARD_TEXT.replace(LINE, '--- ship it --- [](?nt_divider=build-target)');
        expect(planned(by_tag, 3)).toContain(`which way${GAP}--- ship it --- [](?nt_divider=build-target)${GAP}### Later`);
    });

    it('keeps CRLF line breaks and the story text byte for byte', () => {
        const crlf = BOARD_TEXT.replace(/\n/g, '\r\n');
        const edited = planned(crlf, 3);
        expect(edited.replace(/\r\n/g, '\n')).toBe(planned(BOARD_TEXT, 3));
        expect(edited).not.toMatch(/[^\r]\n/);
        expect(edited).toContain(`which way\r\n\r\n\r\n${LINE}\r\n\r\n\r\n### Later`);
    });

    it('heals uneven blank runs where the line leaves and joins', () => {
        const uneven = BOARD_TEXT.replace(`${LINE}\n\n\n`, `\n${LINE}\n\n\n\n\n`);
        const edited = planned(uneven, 3);
        expect(edited).toContain(`a task${GAP}### Asked`);
        expect(edited).toContain(`which way${GAP}${LINE}${GAP}### Later`);
    });

    it('moves a line that ends the file, and one that starts it', () => {
        const last = BOARD_TEXT.replace(`${LINE}\n\n\n`, '').trimEnd() + `${GAP}${LINE}\n`;
        const edited = planned(last, 2);
        expect(edited).toContain(`a task${GAP}${LINE}${GAP}### Asked`);
        expect(edited.endsWith('+ [ ] a task\n')).toBe(true);
        const first = `${LINE}${GAP}${BOARD_TEXT.replace(`${LINE}\n\n\n`, '').replace('# Todo\n\n\n', '').replace('&status=code-review', '')}`;
        const down = planned(first, 1);
        expect(down.startsWith('### Shipped')).toBe(true);
        expect(down).toContain(`+ [X] done${GAP}${LINE}${GAP}### Next`);
    });
});
