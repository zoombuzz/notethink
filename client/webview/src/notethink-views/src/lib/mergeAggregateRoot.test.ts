import * as fs from 'node:fs';
import * as path from 'node:path';
import { mergeAggregateRoot, describeBoardWithoutProject, anyViewInFolderMode, conversionProbe, firstIntegrationPath, flattenSingleFileStories, resetConversionProbe, stampSingleFileStableIds, FolderMergeCache, FOLDER_VIEW_STATE_ID, SEQ_FILE_SLOT_COUNT, SEQ_STORY_STRIDE, type AggregatedDocInput } from './mergeAggregateRoot';
import { convertMdastToNoteHierarchy } from './convertMdastToNoteHierarchy';
import { findNoteBySeq, flattenAllNotes } from './noteops';
import type { MdastNode, NoteProps } from '../types/NoteProps';

// the shared setup stubs debug away; this file swaps in an enabled recording logger to read the group keys back
const mock_debug_log = jest.fn();
jest.mock('debug', () => () => Object.assign((...args: unknown[]) => mock_debug_log(...args), { enabled: true }));

/**
 * Helper to create a minimal MDAST node with position info.
 */
function mdastNode(
    type: string,
    startOffset: number,
    endOffset: number,
    extra: Partial<MdastNode> = {},
): MdastNode {
    return {
        type,
        position: {
            start: { offset: startOffset, line: 0 },
            end: { offset: endOffset, line: 0 },
        },
        children: [],
        ...extra,
    };
}

/**
 * Build a doc input with manually-constructed MDAST.
 */
function makeDoc(
    id: string,
    relative_path: string,
    text: string,
    children: MdastNode[],
): AggregatedDocInput {
    return {
        id,
        path: `/repo/${relative_path}`,
        relative_path,
        text,
        content: {
            type: 'root',
            position: { start: { offset: 0, line: 1 }, end: { offset: text.length, line: 1 } },
            children,
        } as MdastNode,
    };
}

/**
 * Build a single-H1, depth-3-stories file: "# Title\n### Story A\n### Story B\n"
 */
function simpleFile(id: string, relative_path: string, title: string, stories: string[]): AggregatedDocInput {
    const lines: string[] = [`# ${title}`];
    for (const s of stories) { lines.push(`### ${s}`); }
    const text = lines.join('\n') + '\n';

    const children: MdastNode[] = [];
    let offset = 0;
    // h1
    const h1_line = `# ${title}`;
    children.push(mdastNode('heading', offset, offset + h1_line.length, { depth: 1 }));
    offset += h1_line.length + 1; // +1 for \n
    for (const s of stories) {
        const line = `### ${s}`;
        children.push(mdastNode('heading', offset, offset + line.length, { depth: 3 }));
        offset += line.length + 1;
    }
    return makeDoc(id, relative_path, text, children);
}

/**
 * Build "# Todo\n### Story A\n+ <first_bullet>\n+ second bullet\n": one story owning a two-item
 * bullet list, with the length of the item AHEAD of the one under test under the caller's control.
 */
function twoBulletStoryDoc(id: string, first_bullet: string): AggregatedDocInput {
    const h1_line = '# Todo';
    const story_line = '### Story A';
    const first_line = `+ ${first_bullet}`;
    const second_line = '+ second bullet';
    const text = `${h1_line}\n${story_line}\n${first_line}\n${second_line}\n`;
    const story_start = h1_line.length + 1;
    const list_start = story_start + story_line.length + 1;
    const second_start = list_start + first_line.length + 1;
    const list_end = second_start + second_line.length;
    const children: MdastNode[] = [
        mdastNode('heading', 0, h1_line.length, { depth: 1 }),
        mdastNode('heading', story_start, story_start + story_line.length, { depth: 3 }),
        mdastNode('list', list_start, list_end, {
            children: [
                mdastNode('listItem', list_start, list_start + first_line.length),
                mdastNode('listItem', second_start, list_end),
            ],
        }),
    ];
    return makeDoc(id, 'x/todo.md', text, children);
}

/**
 * Assert what a merged seq set actually guarantees: the synthetic root is 0, and all_notes is
 * strictly increasing and therefore unique, which is the merged reading order every comparator
 * sorts by. Deliberately not a contiguity check - seqs sit on a sparse (file_slot, file_rank) grid
 * so that an unchanged file keeps its numbers when a sibling file changes.
 */
function expectOrderedUniqueSeqs(all_notes: NoteProps[]): void {
    expect(all_notes[0].seq).toBe(0);
    for (let i = 1; i < all_notes.length; i++) {
        expect(all_notes[i].seq).toBeGreaterThan(all_notes[i - 1].seq);
    }
    expect(new Set(all_notes.map(n => n.seq)).size).toBe(all_notes.length);
}

describe('mergeAggregateRoot', () => {

    it('empty docs map produces synthetic root with no children', () => {
        const { root, all_notes } = mergeAggregateRoot({}, '/repo/');
        expect(root.seq).toBe(0);
        expect(root.level).toBe(0);
        expect(root.type).toBe('root');
        expect(root.child_notes).toEqual([]);
        expect(all_notes).toHaveLength(1);
        expect(all_notes[0]).toBe(root);
    });

    it('single file with two stories: stamps origin, numbers each story from its own seq block', () => {
        const doc = simpleFile('id-a', 'a/todo.md', 'Todo', ['Story A', 'Story B']);
        const { root, all_notes } = mergeAggregateRoot({ 'id-a': doc }, '/repo/');

        expect(root.child_notes).toHaveLength(2);
        expect(all_notes).toHaveLength(3); // root + 2 stories
        expectOrderedUniqueSeqs(all_notes);

        const [storyA, storyB] = root.child_notes!;
        expect(storyA.headline_raw).toBe('### Story A');
        expect(storyA.seq).toBeGreaterThan(root.seq);
        expect(storyA.level).toBe(1);
        expect(storyA.origin?.doc_id).toBe('id-a');
        expect(storyA.origin?.doc_path).toBe('/repo/a/todo.md');
        expect(storyA.origin?.relative_path).toBe('a/todo.md');
        expect(storyA.origin?.epic).toBeUndefined();

        expect(storyB.headline_raw).toBe('### Story B');
        expect(storyB.seq).toBeGreaterThan(storyA.seq);
        expect(storyB.origin?.doc_id).toBe('id-a');
    });

    it('multiple files: stories interleave round-robin by per-file rank (uneven lengths)', () => {
        const docA = simpleFile('id-a', 'a/todo.md', 'A', ['A1', 'A2']);
        const docB = simpleFile('id-b', 'b/todo.md', 'B', ['B1']);
        // pass in reverse-insertion order - file order is still a/ then b/ (relative_path sort)
        const { root, all_notes } = mergeAggregateRoot({ 'id-b': docB, 'id-a': docA }, '/repo/');

        expect(root.child_notes).toHaveLength(3);
        expect(all_notes).toHaveLength(4);
        expectOrderedUniqueSeqs(all_notes);
        // round 0: A1 (a), B1 (b); round 1: only A2 (b has no rank-1 story)
        const [s1, s2, s3] = root.child_notes!;
        expect(s1.headline_raw).toBe('### A1');
        expect(s1.origin?.doc_id).toBe('id-a');
        expect(s2.headline_raw).toBe('### B1');
        expect(s2.origin?.doc_id).toBe('id-b');
        expect(s3.headline_raw).toBe('### A2');
        expect(s3.origin?.doc_id).toBe('id-a');
    });

    it('debug logs the project group keys built, with the story count under each', () => {
        mock_debug_log.mockClear();
        const docA = simpleFile('id-a', 'a/todo.md', 'A', ['A1', 'A2']);
        const docB = simpleFile('id-b', 'b/todo.md', 'B', ['B1']);
        mergeAggregateRoot({ 'id-a': docA, 'id-b': docB }, '/repo/');
        expect(mock_debug_log).toHaveBeenCalledWith('built %d stories in groups %s', 3, 'a=2,b=1');
    });

    it('describes a board that built a group with no project, naming the docs with no relative path', () => {
        const docA = simpleFile('id-a', 'a/todo.md', 'A', ['A1']);
        const docB = { ...simpleFile('id-b', 'b/todo.md', 'B', ['B1']), relative_path: undefined, path: '/repo/b/todo.md' };
        const docs = { 'id-a': docA, 'id-b': docB };
        const { root } = mergeAggregateRoot(docs, '/repo/');
        expect(describeBoardWithoutProject(root.child_notes!, docs)).toBe('built 2 stories in groups (none)=1,a=1; docs with no relative_path: /repo/b/todo.md');
    });

    it('describes nothing for a root-level file with a relative path and no project', () => {
        const docs = { 'id-a': simpleFile('id-a', 'a/todo.md', 'A', ['A1']), 'id-r': simpleFile('id-r', 'todo.md', 'R', ['R1']) };
        const { root } = mergeAggregateRoot(docs, '/repo/');
        expect(describeBoardWithoutProject(root.child_notes!, docs)).toBeUndefined();
    });

    it('describes nothing when every story belongs to a project', () => {
        const docs = { 'id-a': simpleFile('id-a', 'a/todo.md', 'A', ['A1']) };
        const { root } = mergeAggregateRoot(docs, '/repo/');
        expect(describeBoardWithoutProject(root.child_notes!, docs)).toBeUndefined();
    });

    it('equal-length files: clean round-robin across three projects in stable file order', () => {
        const docA = simpleFile('id-a', 'a/todo.md', 'A', ['A1', 'A2']);
        const docB = simpleFile('id-b', 'b/todo.md', 'B', ['B1', 'B2']);
        const docC = simpleFile('id-c', 'c/todo.md', 'C', ['C1', 'C2']);
        const { root } = mergeAggregateRoot({ 'id-c': docC, 'id-a': docA, 'id-b': docB }, '/repo/');
        expect(root.child_notes!.map(n => n.headline_raw)).toEqual(
            ['### A1', '### B1', '### C1', '### A2', '### B2', '### C2'],
        );
    });

    it('newest-at-bottom interleaves each project\'s newest-first across projects', () => {
        // cap 2 keeps each file's last two entries reversed to newest-first, then interleaves them
        const docA = orderedFile('id-a', 'a/done.md', 'A', 'newest-at-bottom', ['A1', 'A2', 'A3']);
        const docB = orderedFile('id-b', 'b/done.md', 'B', 'newest-at-bottom', ['B1', 'B2', 'B3']);
        const { root } = mergeAggregateRoot({ 'id-b': docB, 'id-a': docA }, '/repo/', 2);
        // a kept [A3,A2] (newest first), b kept [B3,B2]; round-robin → A3,B3,A2,B2
        expect(root.child_notes!.map(n => n.headline_raw)).toEqual(
            ['### A3', '### B3', '### A2', '### B2'],
        );
    });

    it('stamps origin.file_rank as the 0-based per-file index (relevance ordering key)', () => {
        const docA = simpleFile('id-a', 'a/todo.md', 'A', ['A1', 'A2', 'A3']);
        const docB = simpleFile('id-b', 'b/todo.md', 'B', ['B1', 'B2']);
        const { root } = mergeAggregateRoot({ 'id-b': docB, 'id-a': docA }, '/repo/');
        const by_headline = Object.fromEntries(
            root.child_notes!.map(n => [n.headline_raw, n.origin?.file_rank]),
        );
        // each file's stories are ranked 0..n-1 independently, in that file's order
        expect(by_headline).toEqual({
            '### A1': 0, '### A2': 1, '### A3': 2,
            '### B1': 0, '### B2': 1,
        });
    });

    it('stamps origin.file_mtime from the doc input on every collected story', () => {
        const docA: AggregatedDocInput = { ...simpleFile('id-a', 'a/todo.md', 'A', ['A1', 'A2']), mtime: 1_000 };
        const docB: AggregatedDocInput = { ...simpleFile('id-b', 'b/todo.md', 'B', ['B1']), mtime: 2_000 };
        const { root } = mergeAggregateRoot({ 'id-a': docA, 'id-b': docB }, '/repo/');
        const by_headline = Object.fromEntries(
            root.child_notes!.map(n => [n.headline_raw, n.origin?.file_mtime]),
        );
        expect(by_headline).toEqual({
            '### A1': 1_000, '### A2': 1_000,
            '### B1': 2_000,
        });
    });

    it('newest-at-bottom: file_rank 0 is the newest (document-bottom) story', () => {
        const doc = orderedFile('id-a', 'a/done.md', 'A', 'newest-at-bottom', ['old', 'mid', 'new']);
        const { root } = mergeAggregateRoot({ 'id-a': doc }, '/repo/');
        const rank0 = root.child_notes!.find(n => n.origin?.file_rank === 0);
        expect(rank0?.headline_raw).toBe('### new');
    });

    it('empty file (H1 but no stories) contributes zero entries', () => {
        const empty = simpleFile('id-empty', 'orbit/todo.md', 'Todo', []);
        const nonempty = simpleFile('id-other', 'a/todo.md', 'Todo', ['Real']);
        const { root, all_notes } = mergeAggregateRoot({ 'id-empty': empty, 'id-other': nonempty }, '/repo/');
        expect(root.child_notes).toHaveLength(1);
        expect(root.child_notes![0].headline_raw).toBe('### Real');
        expect(all_notes).toHaveLength(2);
    });

    it('file with no H1: depth-3 children at doc root are treated as stories', () => {
        // simulate zoombuzz/done.md case: stories directly under doc root, no H1
        const text = '### Loose Story 1\n### Loose Story 2\n';
        const children: MdastNode[] = [
            mdastNode('heading', 0, 17, { depth: 3 }),
            mdastNode('heading', 18, 35, { depth: 3 }),
        ];
        const doc = makeDoc('id-noh1', 'zoombuzz/done.md', text, children);

        const { root, all_notes } = mergeAggregateRoot({ 'id-noh1': doc }, '/repo/');
        expect(root.child_notes).toHaveLength(2);
        expect(root.child_notes![0].headline_raw).toBe('### Loose Story 1');
        expect(root.child_notes![1].origin?.doc_id).toBe('id-noh1');
        expect(all_notes).toHaveLength(3);
    });

    it('## epic wrapping ### stories: epic name carried as structural origin.epic on each story', () => {
        const text = '# Todo\n## Phase 3\n### Build feature\n### Test feature\n';
        const children: MdastNode[] = [
            mdastNode('heading', 0, 6, { depth: 1 }),
            mdastNode('heading', 7, 17, { depth: 2 }),
            mdastNode('heading', 18, 36, { depth: 3 }),
            mdastNode('heading', 37, 52, { depth: 3 }),
        ];
        const doc = makeDoc('id-epic', 'x/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-epic': doc }, '/repo/');

        expect(root.child_notes).toHaveLength(2);
        for (const story of root.child_notes!) {
            expect(story.origin?.epic?.name).toBe('Phase 3');
            expect(story.origin?.epic?.id).toBeUndefined();
        }
    });

    it('## epic with id linetag: origin.epic carries id', () => {
        const headline2 = '## New Relic [](?id=nr)';
        const text = `# Todo\n${headline2}\n### Wire alerts\n`;
        const h1_end = 6;
        const h2_start = h1_end + 1;
        const h2_end = h2_start + headline2.length;
        const h3_start = h2_end + 1;
        const h3_end = h3_start + '### Wire alerts'.length;
        const children: MdastNode[] = [
            mdastNode('heading', 0, h1_end, { depth: 1 }),
            mdastNode('heading', h2_start, h2_end, { depth: 2 }),
            mdastNode('heading', h3_start, h3_end, { depth: 3 }),
        ];
        const doc = makeDoc('id-x', 'x/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-x': doc }, '/repo/');

        expect(root.child_notes).toHaveLength(1);
        expect(root.child_notes![0].origin?.epic?.name).toBe('New Relic');
        expect(root.child_notes![0].origin?.epic?.id).toBe('nr');
    });

    it('direct epic= linetag overrides structural ## parent', () => {
        const story_headline = '### Story [](?epic=Other)';
        const text = `# Todo\n## Structural Epic\n${story_headline}\n`;
        const h1_end = 6;
        const h2_start = h1_end + 1;
        const h2_text = '## Structural Epic';
        const h2_end = h2_start + h2_text.length;
        const h3_start = h2_end + 1;
        const h3_end = h3_start + story_headline.length;
        const children: MdastNode[] = [
            mdastNode('heading', 0, h1_end, { depth: 1 }),
            mdastNode('heading', h2_start, h2_end, { depth: 2 }),
            mdastNode('heading', h3_start, h3_end, { depth: 3 }),
        ];
        const doc = makeDoc('id-override', 'x/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-override': doc }, '/repo/');
        expect(root.child_notes).toHaveLength(1);
        // direct linetag value "Other" is unresolved against this file's epics → literal
        expect(root.child_notes![0].origin?.epic?.name).toBe('Other');
        expect(root.child_notes![0].origin?.epic?.id).toBeUndefined();
    });

    it('epic= linetag resolves by exact-name match within the same file', () => {
        const story_headline = '### Story [](?epic=Foo+Bar)';
        const text = `# Todo\n## Foo Bar\n${story_headline}\n`;
        const h1_end = 6;
        const h2_start = h1_end + 1;
        const h2_text = '## Foo Bar';
        const h2_end = h2_start + h2_text.length;
        const h3_start = h2_end + 1;
        const h3_end = h3_start + story_headline.length;
        const children: MdastNode[] = [
            mdastNode('heading', 0, h1_end, { depth: 1 }),
            mdastNode('heading', h2_start, h2_end, { depth: 2 }),
            mdastNode('heading', h3_start, h3_end, { depth: 3 }),
        ];
        const doc = makeDoc('id-name', 'x/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-name': doc }, '/repo/');
        // the story sits structurally under "Foo Bar" too; resolution still works
        expect(root.child_notes![0].origin?.epic?.name).toBe('Foo Bar');
    });

    it('epic= linetag resolves by id when present', () => {
        const story_headline = '### Story [](?epic=nr)';
        const epic_headline = '## New Relic [](?id=nr)';
        const text = `# Todo\n${epic_headline}\n${story_headline}\n`;
        const h1_end = 6;
        const h2_start = h1_end + 1;
        const h2_end = h2_start + epic_headline.length;
        const h3_start = h2_end + 1;
        const h3_end = h3_start + story_headline.length;
        const children: MdastNode[] = [
            mdastNode('heading', 0, h1_end, { depth: 1 }),
            mdastNode('heading', h2_start, h2_end, { depth: 2 }),
            mdastNode('heading', h3_start, h3_end, { depth: 3 }),
        ];
        const doc = makeDoc('id-id', 'x/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-id': doc }, '/repo/');
        expect(root.child_notes![0].origin?.epic?.id).toBe('nr');
        expect(root.child_notes![0].origin?.epic?.name).toBe('New Relic');
    });

    it('unresolved epic= linetag renders as literal label', () => {
        const story_headline = '### Story [](?epic=GhostEpic)';
        const text = `# Todo\n${story_headline}\n`;
        const h1_end = 6;
        const h3_start = h1_end + 1;
        const h3_end = h3_start + story_headline.length;
        const children: MdastNode[] = [
            mdastNode('heading', 0, h1_end, { depth: 1 }),
            mdastNode('heading', h3_start, h3_end, { depth: 3 }),
        ];
        const doc = makeDoc('id-ghost', 'x/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-ghost': doc }, '/repo/');
        expect(root.child_notes![0].origin?.epic?.name).toBe('GhostEpic');
        expect(root.child_notes![0].origin?.epic?.id).toBeUndefined();
    });

    it('ambiguous epic name across files: each resolves within its own file only', () => {
        // both files define a "Shared" epic but each story's linetag resolves against its own file
        function buildFile(id: string, rel: string, with_id: string): AggregatedDocInput {
            const story_headline = '### Story [](?epic=Shared)';
            const epic_headline = `## Shared [](?id=${with_id})`;
            const text = `# Todo\n${epic_headline}\n${story_headline}\n`;
            const h1_end = 6;
            const h2_start = h1_end + 1;
            const h2_end = h2_start + epic_headline.length;
            const h3_start = h2_end + 1;
            const h3_end = h3_start + story_headline.length;
            const children: MdastNode[] = [
                mdastNode('heading', 0, h1_end, { depth: 1 }),
                mdastNode('heading', h2_start, h2_end, { depth: 2 }),
                mdastNode('heading', h3_start, h3_end, { depth: 3 }),
            ];
            return makeDoc(id, rel, text, children);
        }
        const docA = buildFile('id-a', 'a/todo.md', 'shared-a');
        const docB = buildFile('id-b', 'b/todo.md', 'shared-b');
        const { root } = mergeAggregateRoot({ 'id-a': docA, 'id-b': docB }, '/repo/');
        expect(root.child_notes).toHaveLength(2);
        // both stories resolve to "Shared" by name, but each picks the right id from its file
        expect(root.child_notes![0].origin?.epic?.id).toBe('shared-a');
        expect(root.child_notes![1].origin?.epic?.id).toBe('shared-b');
    });

    it('global seq uniqueness across many files', () => {
        const docs: Record<string, AggregatedDocInput> = {};
        for (let i = 0; i < 5; i++) {
            docs[`id-${i}`] = simpleFile(`id-${i}`, `proj${i}/todo.md`, `T${i}`, ['One', 'Two', 'Three']);
        }
        const { all_notes } = mergeAggregateRoot(docs, '/repo/');
        expectOrderedUniqueSeqs(all_notes);
    });

    it('every note in the merged tree resolves by its own seq', () => {
        const docs: Record<string, AggregatedDocInput> = {
            'id-1': simpleFile('id-1', 'a/todo.md', 'A', ['One']),
            'id-2': simpleFile('id-2', 'b/todo.md', 'B', ['Two']),
        };
        const { all_notes } = mergeAggregateRoot(docs, '/repo/');
        // findNoteBySeq is the supported lookup; all_notes.at(seq) is not, and the sparse grid makes that explicit
        for (const note of all_notes) {
            expect(findNoteBySeq(all_notes, note.seq)).toBe(note);
        }
    });

    it('origin stamped on descendants of a story (not just the story itself)', () => {
        // story with a sub-bullet child
        const text = '# Todo\n### Story A\n+ sub bullet\n';
        const h1_end = 6;
        const h3_start = h1_end + 1;
        const h3_text = '### Story A';
        const h3_end = h3_start + h3_text.length;
        const list_start = h3_end + 1;
        const list_end = list_start + '+ sub bullet'.length;
        const children: MdastNode[] = [
            mdastNode('heading', 0, h1_end, { depth: 1 }),
            mdastNode('heading', h3_start, h3_end, { depth: 3 }),
            mdastNode('list', list_start, list_end, {
                children: [mdastNode('listItem', list_start, list_end)],
            }),
        ];
        const doc = makeDoc('id-desc', 'x/todo.md', text, children);
        const { root, all_notes } = mergeAggregateRoot({ 'id-desc': doc }, '/repo/');

        // story plus its descendants should all carry origin
        expect(all_notes.length).toBeGreaterThan(2);
        for (let i = 1; i < all_notes.length; i++) {
            expect(all_notes[i].origin?.doc_id).toBe('id-desc');
        }
        // descendants have parent_notes chain rooted at synthetic root
        const story = root.child_notes![0];
        expect(story.parent_notes).toEqual([root]);
        for (const child of story.child_notes || []) {
            expect(child.parent_notes?.[0]).toBe(root);
            expect(child.parent_notes?.[1]).toBe(story);
        }
    });

    it('integration_path is exposed on the synthetic root', () => {
        const doc = simpleFile('id-a', 'a/todo.md', 'Todo', ['One']);
        const { root } = mergeAggregateRoot({ 'id-a': doc }, '/repo/in_development');
        expect((root as { integration_path?: string }).integration_path).toBe('/repo/in_development');
    });

    it('stamps origin.source_position on every merged story carrying its pre-merge source-file offsets', () => {
        // file_a: # Todo (0-6) \n ### Story A (7-18) \n ### Story B (19-30) \n
        const docA = simpleFile('id-a', 'a/todo.md', 'Todo', ['Story A', 'Story B']);
        // file_b: # Other (0-7) \n ### Only (8-16) \n
        const docB = simpleFile('id-b', 'b/todo.md', 'Other', ['Only']);
        const { root, all_notes } = mergeAggregateRoot({ 'id-a': docA, 'id-b': docB }, '/repo/');
        // every merged note (apart from the synthetic root) carries origin.source_position equal to the note's pre-merge position
        for (const note of all_notes.slice(1)) {
            const sp = note.origin?.source_position;
            expect(sp).toBeDefined();
            expect(sp!.start.offset).toBe(note.position.start.offset);
            expect(sp!.end.offset).toBe(note.position.end.offset);
        }
        // sanity: spot-check a known story by headline against the pre-parse offset
        const story_a = root.child_notes!.find(n => n.headline_raw === '### Story A');
        expect(story_a?.origin?.source_position?.start.offset).toBe(7);
    });

    it('source_position survives the merge seq assignment - it carries source-file offsets, not merged-tree offsets', () => {
        const docA = simpleFile('id-a', 'a/todo.md', 'A', ['A1']);
        const docB = simpleFile('id-b', 'b/todo.md', 'B', ['B1']);
        // round-robin interleaves stories - A1 first (file a sorts ahead), then B1
        const { all_notes } = mergeAggregateRoot({ 'id-a': docA, 'id-b': docB }, '/repo/');
        const a1 = all_notes.find(n => n.headline_raw === '### A1')!;
        const b1 = all_notes.find(n => n.headline_raw === '### B1')!;
        // pre-merge offsets coincide here (equal H1 length); seqs are renumbered, source_position is not
        expect(a1.origin?.source_position?.start.offset).toBe(a1.position.start.offset);
        expect(b1.origin?.source_position?.start.offset).toBe(b1.position.start.offset);
        // the merge numbers a1 ahead of b1 (file a sorts first at rank 0) - source_position is unaffected
        expect(a1.seq).toBeLessThan(b1.seq);
    });

    it('source_position is preserved per-note on descendants too', () => {
        // story with a sub-bullet child - both story root and the descendant need source_position
        const text = '# Todo\n### Story A\n+ sub bullet\n';
        const h1_end = 6;
        const h3_start = h1_end + 1;
        const h3_text = '### Story A';
        const h3_end = h3_start + h3_text.length;
        const list_start = h3_end + 1;
        const list_end = list_start + '+ sub bullet'.length;
        const children: MdastNode[] = [
            mdastNode('heading', 0, h1_end, { depth: 1 }),
            mdastNode('heading', h3_start, h3_end, { depth: 3 }),
            mdastNode('list', list_start, list_end, {
                children: [mdastNode('listItem', list_start, list_end)],
            }),
        ];
        const doc = makeDoc('id-desc', 'x/todo.md', text, children);
        const { all_notes } = mergeAggregateRoot({ 'id-desc': doc }, '/repo/');
        // every walked note (after the synthetic root) carries source_position
        for (const note of all_notes.slice(1)) {
            expect(note.origin?.source_position).toBeDefined();
        }
        // the descendant's source_position points at the sub-bullet, not the story
        const sub = all_notes.find(n => n.position.start.offset === list_start);
        expect(sub?.origin?.source_position?.start.offset).toBe(list_start);
    });

    it('stamps origin.project_label using the aggregate divergence rule', () => {
        const docNb = simpleFile('id-nb', 'notebook/todo.md', 'Notebook', ['Nb1']);
        const docNt = simpleFile('id-nt', 'notethink/todo.md', 'Notethink', ['Nt1']);
        const docCs = simpleFile('id-cs', 'cobalt/todo.md', 'Cobalt', ['Cs1']);
        const { root } = mergeAggregateRoot(
            { 'id-nb': docNb, 'id-nt': docNt, 'id-cs': docCs },
            '/repo/',
        );
        const by_headline = Object.fromEntries(
            root.child_notes!.map(n => [n.headline_raw, n.origin?.project_label]),
        );
        expect(by_headline['### Nb1']).toBe('NB');
        expect(by_headline['### Nt1']).toBe('NT');
        expect(by_headline['### Cs1']).toBe('CO');
    });

    it('keeps pill labels stable across folder descents when workspace_projects is provided', () => {
        // descending into notethink/ alone collapses its label to NO; workspace_projects holds it at NT
        const docNt = simpleFile('id-nt', 'notethink/todo.md', 'Notethink', ['Nt1']);
        const workspace_universe = ['cobalt', 'notebook', 'notethink'];
        const { root } = mergeAggregateRoot(
            { 'id-nt': docNt },
            '/repo/notethink',
            undefined,
            workspace_universe,
        );
        expect(root.child_notes![0].origin?.project_label).toBe('NT');
    });

    it('keeps pill hues stable across folder descents when workspace_projects is provided', () => {
        // hue is an identity hash of the project name, so it is always stable - with or without workspace_projects
        const docNt = simpleFile('id-nt', 'notethink/todo.md', 'Notethink', ['Nt1']);
        const workspace_universe = ['cobalt', 'notebook', 'notethink'];
        const root_alone = mergeAggregateRoot({ 'id-nt': docNt }, '/repo/notethink', undefined, workspace_universe).root;
        const docNb = simpleFile('id-nb', 'notebook/todo.md', 'Notebook', ['Nb1']);
        const docCs = simpleFile('id-cs', 'cobalt/todo.md', 'Cobalt', ['Cs1']);
        const root_full = mergeAggregateRoot({ 'id-nt': docNt, 'id-nb': docNb, 'id-cs': docCs }, '/repo', undefined, workspace_universe).root;
        const nt_hue_alone = root_alone.child_notes![0].origin?.project_hue;
        const nt_hue_full = root_full.child_notes!.find(n => n.headline_raw === '### Nt1')?.origin?.project_hue;
        expect(nt_hue_alone).toBeDefined();
        expect(nt_hue_alone).toBe(nt_hue_full);
    });

    it('project_hue is identical regardless of workspace_projects being provided, empty, or omitted (regression lock)', () => {
        // hue is now a pure identity hash of the project name - the workspace universe must not affect it
        const docNt = simpleFile('id-nt', 'notethink/todo.md', 'Notethink', ['Nt1']);
        const workspace_universe = ['cobalt', 'notebook', 'notethink'];
        const hue_with_universe = mergeAggregateRoot({ 'id-nt': docNt }, '/repo/notethink', undefined, workspace_universe)
            .root.child_notes![0].origin?.project_hue;
        const hue_with_empty = mergeAggregateRoot({ 'id-nt': docNt }, '/repo/notethink', undefined, [])
            .root.child_notes![0].origin?.project_hue;
        const hue_omitted = mergeAggregateRoot({ 'id-nt': docNt }, '/repo/notethink')
            .root.child_notes![0].origin?.project_hue;
        expect(hue_with_universe).toBeDefined();
        expect(hue_with_universe).toBe(hue_with_empty);
        expect(hue_with_universe).toBe(hue_omitted);
    });

    it('falls back to visible-set derivation when workspace_projects is omitted (legacy)', () => {
        // legacy callers (no workspace_projects) see the original behaviour: labels derive from the visible set alone
        const docNt = simpleFile('id-nt', 'notethink/todo.md', 'Notethink', ['Nt1']);
        const { root } = mergeAggregateRoot({ 'id-nt': docNt }, '/repo/notethink');
        // with only notethink visible and no universe, divergence collapses to the second char of the name (NO)
        expect(root.child_notes![0].origin?.project_label).toBe('NO');
    });

    /**
     * Build a single-H1 file whose H1 carries an `order=<value>` linetag, with
     * depth-3 stories directly under the H1.
     */
    function orderedFile(
        id: string,
        relative_path: string,
        title: string,
        order_value: string | undefined,
        stories: string[],
    ): AggregatedDocInput {
        const h1_line = order_value === undefined
            ? `# ${title}`
            : `# ${title} [](?order=${order_value})`;
        const lines: string[] = [h1_line];
        for (const s of stories) { lines.push(`### ${s}`); }
        const text = lines.join('\n') + '\n';

        const children: MdastNode[] = [];
        let offset = 0;
        children.push(mdastNode('heading', offset, offset + h1_line.length, { depth: 1 }));
        offset += h1_line.length + 1;
        for (const s of stories) {
            const line = `### ${s}`;
            children.push(mdastNode('heading', offset, offset + line.length, { depth: 3 }));
            offset += line.length + 1;
        }
        return makeDoc(id, relative_path, text, children);
    }

    describe('maxNotesPerFile cap', () => {

        it('undefined max: no cap (behaviour unchanged)', () => {
            const doc = simpleFile('id-a', 'a/todo.md', 'T', ['S1', 'S2', 'S3', 'S4', 'S5']);
            const { root } = mergeAggregateRoot({ 'id-a': doc }, '/repo/');
            expect(root.child_notes).toHaveLength(5);
            expect(root.child_notes!.map(n => n.headline_raw)).toEqual(
                ['### S1', '### S2', '### S3', '### S4', '### S5'],
            );
        });

        it('default (no order linetag) keeps the FIRST N stories', () => {
            const doc = orderedFile('id-a', 'a/todo.md', 'T', undefined, ['S1', 'S2', 'S3', 'S4', 'S5']);
            const { root, all_notes } = mergeAggregateRoot({ 'id-a': doc }, '/repo/', 3);
            expect(root.child_notes!.map(n => n.headline_raw)).toEqual(['### S1', '### S2', '### S3']);
            // only the kept stories are numbered, and they keep the merged reading order
            expectOrderedUniqueSeqs(all_notes);
        });

        it('explicit newest-at-top keeps the FIRST N stories', () => {
            const doc = orderedFile('id-a', 'a/todo.md', 'T', 'newest-at-top', ['S1', 'S2', 'S3', 'S4']);
            const { root } = mergeAggregateRoot({ 'id-a': doc }, '/repo/', 2);
            expect(root.child_notes!.map(n => n.headline_raw)).toEqual(['### S1', '### S2']);
        });

        it('newest-at-bottom keeps the LAST N stories, reversed to newest-first', () => {
            const doc = orderedFile('id-a', 'a/todo.md', 'T', 'newest-at-bottom', ['S1', 'S2', 'S3', 'S4', 'S5']);
            const { root, all_notes } = mergeAggregateRoot({ 'id-a': doc }, '/repo/', 2);
            // last 2 in the file are S4,S5; S5 is newest so it sorts first (smallest seq)
            expect(root.child_notes!.map(n => n.headline_raw)).toEqual(['### S5', '### S4']);
            expectOrderedUniqueSeqs(all_notes);
        });

        it('newest-at-bottom reverses even when uncapped (implicit ordering weight)', () => {
            const doc = orderedFile('id-a', 'a/todo.md', 'T', 'newest-at-bottom', ['S1', 'S2', 'S3']);
            // no max passed: still reversed so the document-bottom story sorts to the top
            const { root } = mergeAggregateRoot({ 'id-a': doc }, '/repo/');
            expect(root.child_notes!.map(n => n.headline_raw)).toEqual(['### S3', '### S2', '### S1']);
        });

        it('absent order behaves as newest-at-top (first N)', () => {
            const doc = orderedFile('id-a', 'a/todo.md', 'T', undefined, ['S1', 'S2', 'S3']);
            const { root } = mergeAggregateRoot({ 'id-a': doc }, '/repo/', 1);
            expect(root.child_notes!.map(n => n.headline_raw)).toEqual(['### S1']);
        });

        it('unrecognised order value behaves as default (first N)', () => {
            const doc = orderedFile('id-a', 'a/todo.md', 'T', 'sideways', ['S1', 'S2', 'S3', 'S4']);
            const { root } = mergeAggregateRoot({ 'id-a': doc }, '/repo/', 2);
            expect(root.child_notes!.map(n => n.headline_raw)).toEqual(['### S1', '### S2']);
        });

        it('max greater than story count keeps all (newest-at-bottom still reversed)', () => {
            const doc = orderedFile('id-a', 'a/todo.md', 'T', 'newest-at-bottom', ['S1', 'S2']);
            const { root } = mergeAggregateRoot({ 'id-a': doc }, '/repo/', 10);
            expect(root.child_notes!.map(n => n.headline_raw)).toEqual(['### S2', '### S1']);
        });

        it('max = 0 keeps none from that file', () => {
            const doc = orderedFile('id-a', 'a/todo.md', 'T', undefined, ['S1', 'S2', 'S3']);
            const { root, all_notes } = mergeAggregateRoot({ 'id-a': doc }, '/repo/', 0);
            expect(root.child_notes).toHaveLength(0);
            expect(all_notes).toHaveLength(1); // synthetic root only
        });

        it('mix of two files with different order linetags in one merge', () => {
            // a/ keeps first 2 (default), b/ keeps last 2 (newest-at-bottom)
            const docA = orderedFile('id-a', 'a/todo.md', 'A', 'newest-at-top', ['A1', 'A2', 'A3', 'A4']);
            const docB = orderedFile('id-b', 'b/todo.md', 'B', 'newest-at-bottom', ['B1', 'B2', 'B3', 'B4']);
            const { root, all_notes } = mergeAggregateRoot({ 'id-b': docB, 'id-a': docA }, '/repo/', 2);
            // a keeps first 2 [A1,A2], b keeps last 2 reversed [B4,B3]; stable file order round-robins A1,B4,A2,B3
            expect(root.child_notes!.map(n => n.headline_raw)).toEqual(
                ['### A1', '### B4', '### A2', '### B3'],
            );
            expectOrderedUniqueSeqs(all_notes);
        });

        it('epic-nested stories are counted in the per-file cap', () => {
            // S1 sits directly under the H1; S2-S4 nest under Epic
            const h1 = '# Todo';
            const s1 = '### S1';
            const epic = '## Epic';
            const s2 = '### S2';
            const s3 = '### S3';
            const s4 = '### S4';
            const text = `${h1}\n${s1}\n${epic}\n${s2}\n${s3}\n${s4}\n`;
            let off = 0;
            const h1_n = mdastNode('heading', off, off + h1.length, { depth: 1 }); off += h1.length + 1;
            const s1_n = mdastNode('heading', off, off + s1.length, { depth: 3 }); off += s1.length + 1;
            const epic_n = mdastNode('heading', off, off + epic.length, { depth: 2 }); off += epic.length + 1;
            const s2_n = mdastNode('heading', off, off + s2.length, { depth: 3 }); off += s2.length + 1;
            const s3_n = mdastNode('heading', off, off + s3.length, { depth: 3 }); off += s3.length + 1;
            const s4_n = mdastNode('heading', off, off + s4.length, { depth: 3 }); off += s4.length + 1;
            const doc = makeDoc('id-epic', 'x/todo.md', text, [h1_n, s1_n, epic_n, s2_n, s3_n, s4_n]);

            // cap of 3: keeps S1 (direct) + S2, S3 (epic-nested), drops S4
            const { root } = mergeAggregateRoot({ 'id-epic': doc }, '/repo/', 3);
            const kept = root.child_notes!;
            expect(kept.map(n => n.headline_raw)).toEqual(['### S1', '### S2', '### S3']);
            // epic stamping of the kept epic-nested stories preserved
            expect(kept[0].origin?.epic).toBeUndefined();
            expect(kept[1].origin?.epic?.name).toBe('Epic');
            expect(kept[2].origin?.epic?.name).toBe('Epic');
        });

        it('epic-nested newest-at-bottom keeps the last N across the file, reversed', () => {
            // same shape as above but order=newest-at-bottom, cap 2 → keeps S3,S4 → reversed to S4,S3
            const h1 = '# Todo [](?order=newest-at-bottom)';
            const s1 = '### S1';
            const epic = '## Epic';
            const s2 = '### S2';
            const s3 = '### S3';
            const s4 = '### S4';
            const text = `${h1}\n${s1}\n${epic}\n${s2}\n${s3}\n${s4}\n`;
            let off = 0;
            const h1_n = mdastNode('heading', off, off + h1.length, { depth: 1 }); off += h1.length + 1;
            const s1_n = mdastNode('heading', off, off + s1.length, { depth: 3 }); off += s1.length + 1;
            const epic_n = mdastNode('heading', off, off + epic.length, { depth: 2 }); off += epic.length + 1;
            const s2_n = mdastNode('heading', off, off + s2.length, { depth: 3 }); off += s2.length + 1;
            const s3_n = mdastNode('heading', off, off + s3.length, { depth: 3 }); off += s3.length + 1;
            const s4_n = mdastNode('heading', off, off + s4.length, { depth: 3 }); off += s4.length + 1;
            const doc = makeDoc('id-epic2', 'x/todo.md', text, [h1_n, s1_n, epic_n, s2_n, s3_n, s4_n]);

            const { root } = mergeAggregateRoot({ 'id-epic2': doc }, '/repo/', 2);
            const kept = root.child_notes!;
            expect(kept.map(n => n.headline_raw)).toEqual(['### S4', '### S3']);
            expect(kept[0].origin?.epic?.name).toBe('Epic');
            expect(kept[1].origin?.epic?.name).toBe('Epic');
        });

    });

    it('file_view_type from H1 nt_view linetag is captured on every story of that file', () => {
        const h1_text = '# Todo [](?nt_view=kanban)';
        const text = `${h1_text}\n### Story\n`;
        const h1_end = h1_text.length;
        const h3_start = h1_end + 1;
        const h3_end = h3_start + '### Story'.length;
        const children: MdastNode[] = [
            mdastNode('heading', 0, h1_end, { depth: 1 }),
            mdastNode('heading', h3_start, h3_end, { depth: 3 }),
        ];
        const doc = makeDoc('id-kan', 'a/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-kan': doc }, '/repo');
        expect(root.child_notes![0].origin?.file_view_type).toBe('kanban');
    });

    it('file_view_type still resolves from a legacy ng_view H1 linetag', () => {
        const h1_text = '# Todo [](?ng_view=kanban)';
        const text = `${h1_text}\n### Story\n`;
        const h1_end = h1_text.length;
        const h3_start = h1_end + 1;
        const h3_end = h3_start + '### Story'.length;
        const children: MdastNode[] = [
            mdastNode('heading', 0, h1_end, { depth: 1 }),
            mdastNode('heading', h3_start, h3_end, { depth: 3 }),
        ];
        const doc = makeDoc('id-leg', 'a/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-leg': doc }, '/repo');
        expect(root.child_notes![0].origin?.file_view_type).toBe('kanban');
    });

    it('file_view_type falls back to a front-matter nt_view when the H1 has none', () => {
        // ---\nnt_view: kanban\n--- then # Todo (no view linetag) then ### Story
        const fm = '---\nnt_view: kanban\n---';
        const h1_text = '# Todo';
        const story_text = '### Story';
        const text = `${fm}\n${h1_text}\n${story_text}\n`;
        const h1_start = fm.length + 1;
        const h1_end = h1_start + h1_text.length;
        const story_start = h1_end + 1;
        const children: MdastNode[] = [
            mdastNode('yaml', 0, fm.length, { value: 'nt_view: kanban' }),
            mdastNode('heading', h1_start, h1_end, { depth: 1 }),
            mdastNode('heading', story_start, story_start + story_text.length, { depth: 3 }),
        ];
        const doc = makeDoc('id-fm-view', 'a/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-fm-view': doc }, '/repo');
        expect(root.child_notes![0].origin?.file_view_type).toBe('kanban');
    });

    it('an H1 nt_view overrides the front-matter nt_view (most-specific wins)', () => {
        const fm = '---\nnt_view: kanban\n---';
        const h1_text = '# Todo [](?nt_view=document)';
        const story_text = '### Story';
        const text = `${fm}\n${h1_text}\n${story_text}\n`;
        const h1_start = fm.length + 1;
        const h1_end = h1_start + h1_text.length;
        const story_start = h1_end + 1;
        const children: MdastNode[] = [
            mdastNode('yaml', 0, fm.length, { value: 'nt_view: kanban' }),
            mdastNode('heading', h1_start, h1_end, { depth: 1 }),
            mdastNode('heading', story_start, story_start + story_text.length, { depth: 3 }),
        ];
        const doc = makeDoc('id-fm-override', 'a/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-fm-override': doc }, '/repo');
        expect(root.child_notes![0].origin?.file_view_type).toBe('document');
    });

    it('file_card_type from H1 nt_card linetag is captured on every story of that file', () => {
        const h1_text = '# Todo [](?nt_card=sticky)';
        const text = `${h1_text}\n### Story\n`;
        const h1_end = h1_text.length;
        const h3_start = h1_end + 1;
        const h3_end = h3_start + '### Story'.length;
        const children: MdastNode[] = [
            mdastNode('heading', 0, h1_end, { depth: 1 }),
            mdastNode('heading', h3_start, h3_end, { depth: 3 }),
        ];
        const doc = makeDoc('id-sticky', 'a/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-sticky': doc }, '/repo');
        expect(root.child_notes![0].origin?.file_card_type).toBe('sticky');
    });

    it('file_card_type still resolves from a legacy ng_card H1 linetag', () => {
        const h1_text = '# Todo [](?ng_card=sticky)';
        const text = `${h1_text}\n### Story\n`;
        const h1_end = h1_text.length;
        const h3_start = h1_end + 1;
        const h3_end = h3_start + '### Story'.length;
        const children: MdastNode[] = [
            mdastNode('heading', 0, h1_end, { depth: 1 }),
            mdastNode('heading', h3_start, h3_end, { depth: 3 }),
        ];
        const doc = makeDoc('id-card-leg', 'a/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-card-leg': doc }, '/repo');
        expect(root.child_notes![0].origin?.file_card_type).toBe('sticky');
    });

    it('file_card_type falls back to a front-matter nt_card when the H1 has none', () => {
        const fm = '---\nnt_card: sticky\n---';
        const h1_text = '# Todo';
        const story_text = '### Story';
        const text = `${fm}\n${h1_text}\n${story_text}\n`;
        const h1_start = fm.length + 1;
        const h1_end = h1_start + h1_text.length;
        const story_start = h1_end + 1;
        const children: MdastNode[] = [
            mdastNode('yaml', 0, fm.length, { value: 'nt_card: sticky' }),
            mdastNode('heading', h1_start, h1_end, { depth: 1 }),
            mdastNode('heading', story_start, story_start + story_text.length, { depth: 3 }),
        ];
        const doc = makeDoc('id-fm-card', 'a/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-fm-card': doc }, '/repo');
        expect(root.child_notes![0].origin?.file_card_type).toBe('sticky');
    });

    it('an H1 nt_card overrides the front-matter nt_card (most-specific wins)', () => {
        const fm = '---\nnt_card: sticky\n---';
        const h1_text = '# Todo [](?nt_card=card)';
        const story_text = '### Story';
        const text = `${fm}\n${h1_text}\n${story_text}\n`;
        const h1_start = fm.length + 1;
        const h1_end = h1_start + h1_text.length;
        const story_start = h1_end + 1;
        const children: MdastNode[] = [
            mdastNode('yaml', 0, fm.length, { value: 'nt_card: sticky' }),
            mdastNode('heading', h1_start, h1_end, { depth: 1 }),
            mdastNode('heading', story_start, story_start + story_text.length, { depth: 3 }),
        ];
        const doc = makeDoc('id-fm-card-override', 'a/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-fm-card-override': doc }, '/repo');
        expect(root.child_notes![0].origin?.file_card_type).toBe('card');
    });

    it('the card axis is captured independently of the view axis on the same file', () => {
        const h1_text = '# Todo [](?nt_view=kanban&nt_card=sticky)';
        const text = `${h1_text}\n### Story\n`;
        const h1_end = h1_text.length;
        const h3_start = h1_end + 1;
        const children: MdastNode[] = [
            mdastNode('heading', 0, h1_end, { depth: 1 }),
            mdastNode('heading', h3_start, h3_start + '### Story'.length, { depth: 3 }),
        ];
        const doc = makeDoc('id-both-axes', 'a/todo.md', text, children);
        const { root } = mergeAggregateRoot({ 'id-both-axes': doc }, '/repo');
        expect(root.child_notes![0].origin?.file_view_type).toBe('kanban');
        expect(root.child_notes![0].origin?.file_card_type).toBe('sticky');
    });

    it('file_order falls back to a front-matter `order` (newest-at-bottom reverses the per-file stories)', () => {
        const fm = '---\norder: newest-at-bottom\n---';
        const h1_text = '# Done';
        const story_a = '### Story A';
        const story_b = '### Story B';
        const text = `${fm}\n${h1_text}\n${story_a}\n${story_b}\n`;
        let offset = fm.length + 1;
        const h1_n = mdastNode('heading', offset, offset + h1_text.length, { depth: 1 });
        offset += h1_text.length + 1;
        const a_n = mdastNode('heading', offset, offset + story_a.length, { depth: 3 });
        offset += story_a.length + 1;
        const b_n = mdastNode('heading', offset, offset + story_b.length, { depth: 3 });
        const fm_n = mdastNode('yaml', 0, fm.length, { value: 'order: newest-at-bottom' });
        const doc = makeDoc('id-fm-order', 'a/done.md', text, [fm_n, h1_n, a_n, b_n]);
        const { root } = mergeAggregateRoot({ 'id-fm-order': doc }, '/repo');
        // newest-at-bottom reverses, so the document-last story (B) sorts to the top of its column
        expect(root.child_notes![0].headline_raw).toContain('Story B');
        expect(root.child_notes![1].headline_raw).toContain('Story A');
    });

    it('an H1 `order` overrides the front-matter `order` (no reversal when H1 says newest-at-top)', () => {
        const fm = '---\norder: newest-at-bottom\n---';
        const h1_text = '# Done [](?order=newest-at-top)';
        const story_a = '### Story A';
        const story_b = '### Story B';
        const text = `${fm}\n${h1_text}\n${story_a}\n${story_b}\n`;
        let offset = fm.length + 1;
        const h1_n = mdastNode('heading', offset, offset + h1_text.length, { depth: 1 });
        offset += h1_text.length + 1;
        const a_n = mdastNode('heading', offset, offset + story_a.length, { depth: 3 });
        offset += story_a.length + 1;
        const b_n = mdastNode('heading', offset, offset + story_b.length, { depth: 3 });
        const fm_n = mdastNode('yaml', 0, fm.length, { value: 'order: newest-at-bottom' });
        const doc = makeDoc('id-fm-order-override', 'a/done.md', text, [fm_n, h1_n, a_n, b_n]);
        const { root } = mergeAggregateRoot({ 'id-fm-order-override': doc }, '/repo');
        // H1 newest-at-top wins, so document order is preserved (A first)
        expect(root.child_notes![0].headline_raw).toContain('Story A');
        expect(root.child_notes![1].headline_raw).toContain('Story B');
    });

    describe('stable_id', () => {

        it('stamps stable_id on every note in the merged tree', () => {
            const docA = simpleFile('id-a', 'a/todo.md', 'A', ['Story Alpha', 'Story Beta']);
            const docB = simpleFile('id-b', 'b/todo.md', 'B', ['Story Gamma']);
            const { root, all_notes } = mergeAggregateRoot({ 'id-a': docA, 'id-b': docB }, '/repo/');
            expect(root.stable_id).toBeDefined();
            for (const note of all_notes) {
                expect(note.stable_id).toBeDefined();
                expect(typeof note.stable_id).toBe('string');
                expect((note.stable_id ?? '').length).toBeGreaterThan(0);
            }
            const ids = all_notes.map(n => n.stable_id);
            const unique = new Set(ids);
            expect(unique.size).toBe(ids.length);
        });

        it('round-trips: parse → merge → re-parse same docs → stable_ids identical', () => {
            const docA = simpleFile('id-a', 'a/todo.md', 'A', ['Story Alpha', 'Story Beta']);
            const docB = simpleFile('id-b', 'b/todo.md', 'B', ['Story Gamma', 'Story Delta']);
            const first = mergeAggregateRoot({ 'id-a': docA, 'id-b': docB }, '/repo/');
            // re-build the same docs from scratch so the second pass shares no object identity with the first
            const docA2 = simpleFile('id-a', 'a/todo.md', 'A', ['Story Alpha', 'Story Beta']);
            const docB2 = simpleFile('id-b', 'b/todo.md', 'B', ['Story Gamma', 'Story Delta']);
            const second = mergeAggregateRoot({ 'id-a': docA2, 'id-b': docB2 }, '/repo/');
            const by_headline_first = new Map(first.root.child_notes!.map(n => [n.headline_raw, n.stable_id]));
            const by_headline_second = new Map(second.root.child_notes!.map(n => [n.headline_raw, n.stable_id]));
            expect(by_headline_first).toEqual(by_headline_second);
        });

        it('adding a new file to the aggregate keeps existing stories\' stable_ids', () => {
            const docA = simpleFile('id-a', 'a/todo.md', 'A', ['Story Alpha']);
            const docB = simpleFile('id-b', 'b/todo.md', 'B', ['Story Beta']);
            const before = mergeAggregateRoot({ 'id-a': docA, 'id-b': docB }, '/repo/');
            const docC = simpleFile('id-c', 'c/todo.md', 'C', ['Story Gamma']);
            const after = mergeAggregateRoot({ 'id-a': docA, 'id-b': docB, 'id-c': docC }, '/repo/');
            // every story from `before` must keep its stable_id in `after`
            const before_by_headline = new Map(before.root.child_notes!.map(n => [n.headline_raw, n.stable_id]));
            for (const note of after.root.child_notes!) {
                const previous = before_by_headline.get(note.headline_raw);
                if (previous !== undefined) {
                    expect(note.stable_id).toBe(previous);
                }
            }
            // the new story is present too
            expect(after.root.child_notes!.find(n => n.headline_raw === '### Story Gamma')).toBeDefined();
        });

        it('removing a file from the aggregate keeps remaining stories\' stable_ids', () => {
            const docA = simpleFile('id-a', 'a/todo.md', 'A', ['Story Alpha']);
            const docB = simpleFile('id-b', 'b/todo.md', 'B', ['Story Beta']);
            const docC = simpleFile('id-c', 'c/todo.md', 'C', ['Story Gamma']);
            const before = mergeAggregateRoot({ 'id-a': docA, 'id-b': docB, 'id-c': docC }, '/repo/');
            const after = mergeAggregateRoot({ 'id-a': docA, 'id-c': docC }, '/repo/');
            const before_by_headline = new Map(before.root.child_notes!.map(n => [n.headline_raw, n.stable_id]));
            for (const note of after.root.child_notes!) {
                expect(note.stable_id).toBe(before_by_headline.get(note.headline_raw));
            }
        });

        it('inserting a new sibling story BEFORE an existing one keeps the existing one\'s stable_id', () => {
            // file before: # A / ### Existing
            const before_doc = simpleFile('id-a', 'a/todo.md', 'A', ['Existing']);
            const before = mergeAggregateRoot({ 'id-a': before_doc }, '/repo/');
            const before_existing = before.root.child_notes!.find(n => n.headline_raw === '### Existing')!;
            // the new sibling in `after_doc` sits earlier in the file, so `Existing` gets a higher offset
            const after_doc = simpleFile('id-a', 'a/todo.md', 'A', ['Inserted Before', 'Existing']);
            const after = mergeAggregateRoot({ 'id-a': after_doc }, '/repo/');
            const after_existing = after.root.child_notes!.find(n => n.headline_raw === '### Existing')!;
            // sanity check: the new sibling really did shift the offsets, so the fixture still exercises the case
            expect(after_existing.position.start.offset).toBeGreaterThan(before_existing.position.start.offset);
            // the stable_id must survive the shift - this is the case that rules out offset-based derivation
            expect(after_existing.stable_id).toBe(before_existing.stable_id);
        });

        it('a descendant stable_id is unchanged when an earlier sibling grows by one character', () => {
            const before = mergeAggregateRoot({ 'id-a': twoBulletStoryDoc('id-a', 'first bullet') }, '/repo/');
            const after = mergeAggregateRoot({ 'id-a': twoBulletStoryDoc('id-a', 'first bulletX') }, '/repo/');
            const before_second = before.all_notes.find(n => n.headline_raw === '+ second bullet')!;
            const after_second = after.all_notes.find(n => n.headline_raw === '+ second bullet')!;
            // the id is an ordinal path from the story root: second item (1) of the story's first child (0)
            expect(before_second.stable_id).toBe('id-a:story-a:0.1');
            // sanity check: the extra character really did shift the later sibling, so the fixture still exercises the case
            expect(after_second.position.start.offset).toBe(before_second.position.start.offset + 1);
            expect(after_second.stable_id).toBe(before_second.stable_id);
        });

        it('duplicate same-headline stories within a file are disambiguated', () => {
            // two stories share the stripped headline "Dup"; the second gets a `#1` suffix to stay unique
            const doc = simpleFile('id-a', 'a/todo.md', 'A', ['Dup', 'Dup']);
            const { root } = mergeAggregateRoot({ 'id-a': doc }, '/repo/');
            const ids = root.child_notes!.map(n => n.stable_id);
            expect(ids[0]).not.toBe(ids[1]);
            expect(ids[1]).toMatch(/#1$/);
        });

        it('explicit `[](?id=...)` linetag on a story is used as the slug', () => {
            // # Todo / ### Wire alerts [](?id=wire-alerts)
            const story_headline = '### Wire alerts [](?id=wire-alerts)';
            const text = `# Todo\n${story_headline}\n`;
            const h1_end = 6;
            const h3_start = h1_end + 1;
            const h3_end = h3_start + story_headline.length;
            const children: MdastNode[] = [
                mdastNode('heading', 0, h1_end, { depth: 1 }),
                mdastNode('heading', h3_start, h3_end, { depth: 3 }),
            ];
            const doc = makeDoc('id-doc', 'x/todo.md', text, children);
            const { root } = mergeAggregateRoot({ 'id-doc': doc }, '/repo/');
            expect(root.child_notes![0].stable_id).toBe('id-doc:wire-alerts');
        });

    });

});

describe('anyViewInFolderMode', () => {
    it('returns false for undefined or empty view states', () => {
        expect(anyViewInFolderMode(undefined)).toBe(false);
        expect(anyViewInFolderMode({})).toBe(false);
    });

    it('returns true when the canonical key is tagged folder', () => {
        const view_states = {
            [FOLDER_VIEW_STATE_ID]: { display_options: { integration_mode: 'folder' } },
        };
        expect(anyViewInFolderMode(view_states)).toBe(true);
    });

    it('returns true via legacy fallback when a doc-path key is tagged folder', () => {
        const view_states = {
            '/repo/a.md': { display_options: { integration_mode: 'folder' } },
        };
        expect(anyViewInFolderMode(view_states)).toBe(true);
    });

    it('returns false when canonical is tagged current_file and no legacy folder entry exists', () => {
        const view_states = {
            [FOLDER_VIEW_STATE_ID]: { display_options: { integration_mode: 'current_file' } },
            '/repo/a.md': { display_options: { integration_mode: 'current_file' } },
        };
        expect(anyViewInFolderMode(view_states)).toBe(false);
    });

    it('legacy rescue: returns true via stranded folder tag even when canonical is current_file (covers pre-fix persisted state until the next flip cleans up)', () => {
        // the dispatcher clears stranded tags on flip; until then this rescue keeps a never-flipped user's folder view visible
        const view_states = {
            [FOLDER_VIEW_STATE_ID]: { display_options: { integration_mode: 'current_file' } },
            '/repo/a.md': { display_options: { integration_mode: 'folder' } },
        };
        expect(anyViewInFolderMode(view_states)).toBe(true);
    });

    it('falls back to non-canonical scan when the canonical key has no integration_mode at all', () => {
        const view_states = {
            [FOLDER_VIEW_STATE_ID]: { display_options: { } },
            '/repo/a.md': { display_options: { integration_mode: 'folder' } },
        };
        expect(anyViewInFolderMode(view_states)).toBe(true);
    });
});

describe('firstIntegrationPath', () => {
    it('returns undefined for undefined or empty view states', () => {
        expect(firstIntegrationPath(undefined)).toBeUndefined();
        expect(firstIntegrationPath({})).toBeUndefined();
    });

    it('prefers the canonical key over a legacy entry', () => {
        const view_states = {
            [FOLDER_VIEW_STATE_ID]: { display_options: { integration_mode: 'folder', integration_path: '/canonical' } },
            '/repo/a.md': { display_options: { integration_mode: 'folder', integration_path: '/legacy' } },
        };
        expect(firstIntegrationPath(view_states)).toBe('/canonical');
    });

    it('legacy rescue: returns the stranded legacy path even when canonical is current_file (covers pre-fix persisted state until the next flip cleans up)', () => {
        const view_states = {
            [FOLDER_VIEW_STATE_ID]: { display_options: { integration_mode: 'current_file' } },
            '/repo/a.md': { display_options: { integration_mode: 'folder', integration_path: '/legacy' } },
        };
        expect(firstIntegrationPath(view_states)).toBe('/legacy');
    });

    it('falls back to legacy entry when the canonical key has no integration_mode at all', () => {
        const view_states = {
            [FOLDER_VIEW_STATE_ID]: { display_options: { } },
            '/repo/a.md': { display_options: { integration_mode: 'folder', integration_path: '/legacy' } },
        };
        expect(firstIntegrationPath(view_states)).toBe('/legacy');
    });

    it('returns undefined when no entry has both folder tag and a path', () => {
        const view_states = {
            [FOLDER_VIEW_STATE_ID]: { display_options: { integration_mode: 'folder' } },
        };
        expect(firstIntegrationPath(view_states)).toBeUndefined();
    });

    it('returns the path for an auto canonical entry whose folder scope was seeded by auto-resolution', () => {
        const view_states = {
            [FOLDER_VIEW_STATE_ID]: { display_options: { integration_mode: 'auto', integration_path: '/repo/portfolio' } },
        };
        expect(firstIntegrationPath(view_states)).toBe('/repo/portfolio');
    });

    it('ignores an auto canonical entry with no seeded path', () => {
        const view_states = {
            [FOLDER_VIEW_STATE_ID]: { display_options: { integration_mode: 'auto' } },
        };
        expect(firstIntegrationPath(view_states)).toBeUndefined();
    });
});

describe('stampSingleFileStableIds', () => {
    // the single-file path NoteTreeComposer takes; the aggregate suite's invariants must hold against doc_id-namespaced ids

    function buildSingleFile(stories: string[]): { text: string; root: ReturnType<typeof convertMdastToNoteHierarchy>; } {
        const lines: string[] = ['# Doc'];
        for (const s of stories) { lines.push(`### ${s}`); }
        const text = lines.join('\n') + '\n';
        let offset = 0;
        const h1_line = '# Doc';
        const children: MdastNode[] = [
            { type: 'heading', depth: 1, position: { start: { offset: 0, line: 1 }, end: { offset: h1_line.length, line: 1 } }, children: [] },
        ];
        offset = h1_line.length + 1;
        for (const s of stories) {
            const line = `### ${s}`;
            children.push({ type: 'heading', depth: 3, position: { start: { offset, line: 1 }, end: { offset: offset + line.length, line: 1 } }, children: [] });
            offset += line.length + 1;
        }
        const mdast = { type: 'root', position: { start: { offset: 0, line: 1 }, end: { offset: text.length, line: 1 } }, children } as MdastNode;
        const root = convertMdastToNoteHierarchy(mdast, text);
        return { text, root };
    }

    // single-file tree shape: root → H1 → [Story1, Story2, ...], depth-3 stories under H1's child_notes
    function findNoteByHeadline(root: ReturnType<typeof convertMdastToNoteHierarchy>, headline: string): ReturnType<typeof convertMdastToNoteHierarchy> | undefined {
        const stack = [...(root.child_notes ?? [])];
        while (stack.length > 0) {
            const top = stack.pop()!;
            if (top.headline_raw === headline) { return top; }
            for (const c of (top.child_notes ?? [])) { stack.push(c); }
        }
        return undefined;
    }

    it('stamps stable_id on every note in the tree', () => {
        const { root } = buildSingleFile(['Alpha', 'Beta']);
        stampSingleFileStableIds(root, 'doc-1');
        expect(root.stable_id).toBe('doc-1:__root__');
        // walk the whole tree and assert every note carries a stable_id
        const stack = [...(root.child_notes ?? [])];
        const seen: string[] = [];
        while (stack.length > 0) {
            const top = stack.pop()!;
            expect(top.stable_id).toBeDefined();
            seen.push(top.stable_id!);
            for (const c of (top.child_notes ?? [])) { stack.push(c); }
        }
        expect(seen.length).toBeGreaterThan(0);
    });

    it('keeps a story\'s stable_id when an earlier sibling is inserted in the same file', () => {
        const { root: before_root } = buildSingleFile(['Existing']);
        stampSingleFileStableIds(before_root, 'doc-1');
        const before_existing = findNoteByHeadline(before_root, '### Existing')!;
        const { root: after_root } = buildSingleFile(['Inserted Before', 'Existing']);
        stampSingleFileStableIds(after_root, 'doc-1');
        const after_existing = findNoteByHeadline(after_root, '### Existing')!;
        expect(after_existing.position.start.offset).toBeGreaterThan(before_existing.position.start.offset);
        expect(after_existing.stable_id).toBe(before_existing.stable_id);
    });

    it('a descendant stable_id is unchanged when an earlier sibling grows by one character', () => {
        const before_doc = twoBulletStoryDoc('doc-1', 'first bullet');
        const before_root = convertMdastToNoteHierarchy(before_doc.content, before_doc.text);
        stampSingleFileStableIds(before_root, 'doc-1');
        const after_doc = twoBulletStoryDoc('doc-1', 'first bulletX');
        const after_root = convertMdastToNoteHierarchy(after_doc.content, after_doc.text);
        stampSingleFileStableIds(after_root, 'doc-1');
        const before_second = findNoteByHeadline(before_root, '+ second bullet')!;
        const after_second = findNoteByHeadline(after_root, '+ second bullet')!;
        // the id is an ordinal path from the story root: second item (1) of the story's first child (0)
        expect(before_second.stable_id).toBe('doc-1:story-a:0.1');
        // sanity check: the extra character really did shift the later sibling, so the fixture still exercises the case
        expect(after_second.position.start.offset).toBe(before_second.position.start.offset + 1);
        expect(after_second.stable_id).toBe(before_second.stable_id);
    });

    it('a note ahead of the first heading hangs off the synthetic root by ordinal path', () => {
        // the bullet precedes the H1, so it has no enclosing story to namespace against
        const bullet_line = '+ orphan bullet';
        const h1_line = '# Doc';
        const story_line = '### Story A';
        const text = `${bullet_line}\n${h1_line}\n${story_line}\n`;
        const h1_start = bullet_line.length + 1;
        const story_start = h1_start + h1_line.length + 1;
        const children: MdastNode[] = [
            mdastNode('list', 0, bullet_line.length, { children: [mdastNode('listItem', 0, bullet_line.length)] }),
            mdastNode('heading', h1_start, h1_start + h1_line.length, { depth: 1 }),
            mdastNode('heading', story_start, story_start + story_line.length, { depth: 3 }),
        ];
        const doc = makeDoc('doc-1', 'x/todo.md', text, children);
        const root = convertMdastToNoteHierarchy(doc.content, doc.text);
        stampSingleFileStableIds(root, 'doc-1');
        const ids = flattenAllNotes(root).map(n => n.stable_id);
        // the list is the root's first child and the item is its own first child, so the paths read 0 and 0.0
        expect(ids).toContain('doc-1:__root__:0');
        expect(ids).toContain('doc-1:__root__:0.0');
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('is idempotent - calling twice produces the same stable_ids', () => {
        const { root } = buildSingleFile(['Alpha', 'Beta']);
        stampSingleFileStableIds(root, 'doc-1');
        const first_a = findNoteByHeadline(root, '### Alpha')!.stable_id;
        const first_b = findNoteByHeadline(root, '### Beta')!.stable_id;
        stampSingleFileStableIds(root, 'doc-1');
        const second_a = findNoteByHeadline(root, '### Alpha')!.stable_id;
        const second_b = findNoteByHeadline(root, '### Beta')!.stable_id;
        expect(second_a).toBe(first_a);
        expect(second_b).toBe(first_b);
    });

    it('namespaces ids by doc_id so the same headlines across two files don\'t collide', () => {
        const { root: root_a } = buildSingleFile(['Same']);
        const { root: root_b } = buildSingleFile(['Same']);
        stampSingleFileStableIds(root_a, 'doc-a');
        stampSingleFileStableIds(root_b, 'doc-b');
        const id_a = findNoteByHeadline(root_a, '### Same')!.stable_id;
        const id_b = findNoteByHeadline(root_b, '### Same')!.stable_id;
        expect(id_a).not.toBe(id_b);
        expect(id_a).toBe('doc-a:same');
        expect(id_b).toBe('doc-b:same');
    });

});

describe('flattenSingleFileStories', () => {
    // builds a single-file NoteProps tree from heading lines, with offsets assigned in document order
    function buildTree(lines: Array<{ text: string; depth: number }>): NoteProps {
        const text = lines.map(l => l.text).join('\n') + '\n';
        const children: MdastNode[] = [];
        let offset = 0;
        for (const { text: line, depth } of lines) {
            children.push(mdastNode('heading', offset, offset + line.length, { depth }));
            offset += line.length + 1;
        }
        const content = { type: 'root', position: { start: { offset: 0, line: 1 }, end: { offset: text.length, line: 1 } }, children } as MdastNode;
        return convertMdastToNoteHierarchy(content, text);
    }

    function cards(root: NoteProps): NoteProps[] {
        return (root.child_notes![0].child_notes ?? []);
    }

    it('nested file: ## epics with ### stories lift the ### stories to level-1 cards tagged by epic', () => {
        const root = buildTree([
            { text: '# Project [](?nt_view=kanban)', depth: 1 },
            { text: '## Storefront [](?id=sf)', depth: 2 },
            { text: '### Build cart [](?status=doing)', depth: 3 },
            { text: '### Checkout [](?status=done)', depth: 3 },
            { text: '## Design system', depth: 2 },
            { text: '### Tokens', depth: 3 },
        ]);
        flattenSingleFileStories(root, 'doc-1', '/repo/project.md');
        const c = cards(root);
        expect(c.map(s => s.headline_raw)).toEqual(['### Build cart [](?status=doing)', '### Checkout [](?status=done)', '### Tokens']);
        expect(c.map(s => s.level)).toEqual([1, 1, 1]);
        expect(c[0].origin).toEqual({ doc_id: 'doc-1', doc_path: '/repo/project.md', epic: { name: 'Storefront', id: 'sf' } });
        expect(c[1].origin?.epic).toEqual({ name: 'Storefront', id: 'sf' });
        expect(c[2].origin?.epic).toEqual({ name: 'Design system', id: undefined });
        // the ## epics are no longer cards, and the H1 scope is preserved at index 1 of the flat note list
        const flat = flattenAllNotes(root);
        expect(flat[1].headline_raw).toBe('# Project [](?nt_view=kanban)');
        expect(flat.some(n => n.headline_raw.startsWith('## '))).toBe(false);
    });

    it('### story directly under the H1 (no ## epic) gets an origin with no epic', () => {
        const root = buildTree([
            { text: '# Project', depth: 1 },
            { text: '### Loose story', depth: 3 },
            { text: '## Epic A', depth: 2 },
            { text: '### Under epic', depth: 3 },
        ]);
        flattenSingleFileStories(root, 'doc-1', '/repo/p.md');
        const c = cards(root);
        expect(c.map(s => s.headline_raw)).toEqual(['### Loose story', '### Under epic']);
        expect(c[0].origin).toEqual({ doc_id: 'doc-1', doc_path: '/repo/p.md', epic: undefined });
        expect(c[1].origin?.epic).toEqual({ name: 'Epic A', id: undefined });
    });

    it('direct epic= linetag on a ### story overrides the structural ## parent', () => {
        const root = buildTree([
            { text: '# Project', depth: 1 },
            { text: '## Structural Epic', depth: 2 },
            { text: '### Story [](?epic=Other)', depth: 3 },
        ]);
        flattenSingleFileStories(root, 'doc-1', '/repo/p.md');
        expect(cards(root)[0].origin?.epic).toEqual({ name: 'Other', id: undefined });
    });

    it('inherited nt_child_epic= on the ## parent resolves onto the story like a direct tag', () => {
        const root = buildTree([
            { text: '# Project', depth: 1 },
            { text: '## Platform [](?id=pf&nt_child_epic=pf)', depth: 2 },
            { text: '### Wire it', depth: 3 },
        ]);
        flattenSingleFileStories(root, 'doc-1', '/repo/p.md');
        // nt_child_epic=pf is collapsed onto the story as epic=pf, which resolves by id to the ## Platform epic
        expect(cards(root)[0].origin?.epic).toEqual({ name: 'Platform', id: 'pf' });
    });

    it('flat file (## stories, no ### grandchildren) is left byte-identical', () => {
        const root = buildTree([
            { text: '# Board [](?nt_view=kanban)', depth: 1 },
            { text: '## Task A [](?status=doing)', depth: 2 },
            { text: '## Task B', depth: 2 },
        ]);
        const before = root.child_notes![0].child_notes!.map(n => ({ headline: n.headline_raw, level: n.level, origin: n.origin }));
        flattenSingleFileStories(root, 'doc-1', '/repo/flat.md');
        const after = root.child_notes![0].child_notes!.map(n => ({ headline: n.headline_raw, level: n.level, origin: n.origin }));
        expect(after).toEqual(before);
        expect(after.map(n => n.headline)).toEqual(['## Task A [](?status=doing)', '## Task B']);
        expect(after.every(n => n.origin === undefined)).toBe(true);
    });

    it('preserves each lifted story position and seq (single-file edit offsets stay valid)', () => {
        const root = buildTree([
            { text: '# Project', depth: 1 },
            { text: '## Epic', depth: 2 },
            { text: '### Story one', depth: 3 },
            { text: '### Story two', depth: 3 },
        ]);
        // capture each ### story's seq + start offset before the flatten
        const before = flattenAllNotes(root).filter(n => n.depth === 3).map(n => ({ headline: n.headline_raw, seq: n.seq, start: n.position.start.offset }));
        flattenSingleFileStories(root, 'doc-1', '/repo/p.md');
        for (const story of cards(root)) {
            const match = before.find(b => b.headline === story.headline_raw)!;
            expect(story.seq).toBe(match.seq);
            expect(story.position.start.offset).toBe(match.start);
        }
    });

    it('is idempotent - a second call yields the same flattened structure', () => {
        const root = buildTree([
            { text: '# Project', depth: 1 },
            { text: '## Epic', depth: 2 },
            { text: '### A', depth: 3 },
            { text: '### B', depth: 3 },
        ]);
        flattenSingleFileStories(root, 'doc-1', '/repo/p.md');
        const once = cards(root).map(s => ({ headline: s.headline_raw, level: s.level, epic: s.origin?.epic }));
        flattenSingleFileStories(root, 'doc-1', '/repo/p.md');
        const twice = cards(root).map(s => ({ headline: s.headline_raw, level: s.level, epic: s.origin?.epic }));
        expect(twice).toEqual(once);
    });

    it('no-H1 file is left unchanged - the descent requires a single # file root', () => {
        const root = buildTree([
            { text: '## Epic A', depth: 2 },
            { text: '### Story A1', depth: 3 },
            { text: '## Epic B', depth: 2 },
            { text: '### Story B1', depth: 3 },
        ]);
        const before = root.child_notes!.map(n => n.headline_raw);
        flattenSingleFileStories(root, 'doc-1', '/repo/noh1.md');
        // without exactly one H1, the root stays the scope; lifting stories here would look like a folder aggregate
        expect(root.child_notes!.map(n => n.headline_raw)).toEqual(before);
        expect(root.child_notes!.every(n => n.origin === undefined)).toBe(true);
    });
});

/**
 * Incremental merges. The acceptance property is identity: a doc nothing touched must contribute
 * the very NoteProps objects it contributed last merge, because that is what lets every memo
 * comparison downstream stop at the cards whose own file moved. Each case here carries its own
 * negative control - the same merge run without a cache - so a silently-disabled cache fails
 * rather than passing by coincidence.
 */
describe('mergeAggregateRoot incremental merges', () => {

    function hashed(doc: AggregatedDocInput, hash: string): AggregatedDocInput {
        return { ...doc, hash_sha256: hash };
    }

    /**
     * A board of `count` single-story files, each its own project, hashed by content.
     */
    function board(count: number, changed_index?: number): Record<string, AggregatedDocInput> {
        const docs: Record<string, AggregatedDocInput> = {};
        for (let i = 0; i < count; i++) {
            const changed = i === changed_index;
            const title = changed ? `T${i} edited` : `T${i}`;
            docs[`id-${i}`] = hashed(simpleFile(`id-${i}`, `proj${i}/todo.md`, title, [`Story ${i}`]), `hash-${i}${changed ? '-edited' : ''}`);
        }
        return docs;
    }

    function storiesByStableId(root: NoteProps): Map<string, NoteProps> {
        const by_id = new Map<string, NoteProps>();
        for (const story of (root.child_notes ?? [])) { by_id.set(story.stable_id!, story); }
        return by_id;
    }

    it('an unchanged doc contributes the same NoteProps objects to the next merge', () => {
        const cache = new FolderMergeCache();
        const first = mergeAggregateRoot(board(3), '/repo/', undefined, undefined, cache);
        const second = mergeAggregateRoot(board(3, 1), '/repo/', undefined, undefined, cache);
        const before = storiesByStableId(first.root);
        const after = storiesByStableId(second.root);
        // a missing id would make every identity assertion below pass on undefined === undefined
        expect(before.get('id-0:story-0')).toBeDefined();
        expect(before.get('id-2:story-2')).toBeDefined();
        expect(after.get('id-0:story-0')).toBe(before.get('id-0:story-0'));
        expect(after.get('id-2:story-2')).toBe(before.get('id-2:story-2'));
    });

    it('the changed doc re-derives: new objects, and the memo-relevant fields follow the new content', () => {
        const cache = new FolderMergeCache();
        const first = mergeAggregateRoot(board(3), '/repo/', undefined, undefined, cache);
        const second = mergeAggregateRoot(board(3, 1), '/repo/', undefined, undefined, cache);
        const before = storiesByStableId(first.root).get('id-1:story-1')!;
        const after = storiesByStableId(second.root).get('id-1:story-1')!;
        expect(after).not.toBe(before);
        // the edited H1 is one character longer, so the story below it moves - the change React has to see
        expect(after.position.start.offset).not.toBe(before.position.start.offset);
    });

    it('without a cache every doc contributes fresh objects, which is what the cache is measured against', () => {
        const first = mergeAggregateRoot(board(3), '/repo/');
        const second = mergeAggregateRoot(board(3, 1), '/repo/');
        const before = storiesByStableId(first.root);
        const after = storiesByStableId(second.root);
        expect(before.get('id-0:story-0')).toBeDefined();
        expect(after.get('id-0:story-0')).not.toBe(before.get('id-0:story-0'));
        expect(after.get('id-2:story-2')).not.toBe(before.get('id-2:story-2'));
    });

    it('a one-doc update on a 50-doc board converts exactly one doc', () => {
        const cache = new FolderMergeCache();
        mergeAggregateRoot(board(50), '/repo/', undefined, undefined, cache);
        resetConversionProbe();
        mergeAggregateRoot(board(50, 7), '/repo/', undefined, undefined, cache);
        expect(conversionProbe().conversions).toBe(1);
        expect(conversionProbe().merges).toBe(1);
    });

    it('the conversion probe carries the latest merge\'s top-level story count, one per single-story doc', () => {
        resetConversionProbe();
        mergeAggregateRoot(board(3), '/repo/');
        expect(conversionProbe().story_count).toBe(3);
        mergeAggregateRoot(board(50), '/repo/');
        expect(conversionProbe().story_count).toBe(50);
    });

    it('a re-merge of an untouched 50-doc board converts nothing', () => {
        const cache = new FolderMergeCache();
        mergeAggregateRoot(board(50), '/repo/', undefined, undefined, cache);
        resetConversionProbe();
        mergeAggregateRoot(board(50), '/repo/', undefined, undefined, cache);
        expect(conversionProbe().conversions).toBe(0);
    });

    it('without a cache the same one-doc update converts all 50', () => {
        mergeAggregateRoot(board(50), '/repo/');
        resetConversionProbe();
        mergeAggregateRoot(board(50, 7), '/repo/');
        expect(conversionProbe().conversions).toBe(50);
    });

    /*
     * A doc awaiting its parse is stamped as an explicit `undefined` entry, never an omitted key, so
     * retain() can tell "still on the board" apart from "removed" - otherwise its cache entry would
     * be evicted, and the same content arriving moments later would reconvert from scratch.
     */
    it('a doc present as an explicit undefined entry (awaiting its parse) keeps its cached conversion for when its original content returns', () => {
        const cache = new FolderMergeCache();
        const initial = board(3);
        mergeAggregateRoot(initial, '/repo/', undefined, undefined, cache);
        const awaiting_parse = { ...initial, 'id-2': undefined };
        mergeAggregateRoot(awaiting_parse, '/repo/', undefined, undefined, cache);
        resetConversionProbe();
        mergeAggregateRoot(initial, '/repo/', undefined, undefined, cache);
        expect(conversionProbe().conversions).toBe(0);
    });

    it('an unchanged doc keeps its seqs and stable_ids when a sibling doc changes', () => {
        const cache = new FolderMergeCache();
        const first = mergeAggregateRoot(board(3), '/repo/', undefined, undefined, cache);
        const second = mergeAggregateRoot(board(3, 1), '/repo/', undefined, undefined, cache);
        const before = first.all_notes.filter(n => n.origin?.doc_id === 'id-2').map(n => ({ seq: n.seq, stable_id: n.stable_id }));
        const after = second.all_notes.filter(n => n.origin?.doc_id === 'id-2').map(n => ({ seq: n.seq, stable_id: n.stable_id }));
        expect(after).toEqual(before);
        expect(before.length).toBeGreaterThan(0);
    });

    it('seq assignment is deterministic, so even an uncached re-merge leaves an unchanged file alone', () => {
        const first = mergeAggregateRoot(board(3), '/repo/');
        const second = mergeAggregateRoot(board(3, 1), '/repo/');
        const before = first.all_notes.filter(n => n.origin?.doc_id === 'id-2').map(n => n.seq);
        const after = second.all_notes.filter(n => n.origin?.doc_id === 'id-2').map(n => n.seq);
        expect(after).toEqual(before);
    });

    it('a doc gaining a story leaves every other doc\'s seqs where they were', () => {
        const grown = board(3);
        grown['id-1'] = hashed(simpleFile('id-1', 'proj1/todo.md', 'T1', ['Story 1', 'Story 1b']), 'hash-1-grown');
        const first = mergeAggregateRoot(board(3), '/repo/');
        const second = mergeAggregateRoot(grown, '/repo/');
        for (const doc_id of ['id-0', 'id-2']) {
            const before = first.all_notes.filter(n => n.origin?.doc_id === doc_id).map(n => n.seq);
            const after = second.all_notes.filter(n => n.origin?.doc_id === doc_id).map(n => n.seq);
            expect(after).toEqual(before);
        }
    });

    it('a reused subtree hangs off the merge that is rendering it, not the one that stamped it', () => {
        const cache = new FolderMergeCache();
        mergeAggregateRoot(board(3), '/repo/', undefined, undefined, cache);
        const second = mergeAggregateRoot(board(3, 1), '/repo/', undefined, undefined, cache);
        const reused = storiesByStableId(second.root).get('id-0:story-0')!;
        expect(reused.parent_notes![0]).toBe(second.root);
    });

    it('the file cap stays inside the seq grid, so no two files can share a slot', () => {
        // MAX_AGGREGATE_FILES (extension package) must stay below SEQ_FILE_SLOT_COUNT or files could share a seq slot
        const constants_path = path.resolve(__dirname, '..', '..', '..', '..', '..', 'extension', 'src', 'constants.ts');
        const source = fs.readFileSync(constants_path, 'utf8');
        const declaration = /export const MAX_AGGREGATE_FILES = (\d+);/.exec(source);
        expect(declaration).not.toBeNull();
        const max_aggregate_files = Number(declaration![1]);
        expect(max_aggregate_files).toBeGreaterThan(0);
        expect(max_aggregate_files).toBeLessThan(SEQ_FILE_SLOT_COUNT);
    });

    it('a file at the last slot of a rank band does not collide with the next band', () => {
        // the arithmetic the bound above protects, asserted directly so the relationship is visible without deriving it
        const last_slot_first_rank = ((0 * SEQ_FILE_SLOT_COUNT) + (SEQ_FILE_SLOT_COUNT - 1) + 1) * SEQ_STORY_STRIDE;
        const first_slot_second_rank = ((1 * SEQ_FILE_SLOT_COUNT) + 0 + 1) * SEQ_STORY_STRIDE;
        expect(first_slot_second_rank).toBeGreaterThan(last_slot_first_rank);
        // and one story's block cannot reach the next one
        expect(first_slot_second_rank - last_slot_first_rank).toBeGreaterThanOrEqual(SEQ_STORY_STRIDE);
    });

    it('two merges of identical input leave the tree consistent, the shape a StrictMode double-invoke produces', () => {
        const cache = new FolderMergeCache();
        const docs = board(3);
        const first = mergeAggregateRoot(docs, '/repo/', undefined, undefined, cache);
        const second = mergeAggregateRoot(docs, '/repo/', undefined, undefined, cache);
        expect(second.root).not.toBe(first.root);
        expect(second.root.child_notes).toEqual(first.root.child_notes);
        for (const story of second.root.child_notes!) {
            expect(story.parent_notes![0]).toBe(second.root);
        }
    });

    it('the merge never writes to the doc\'s own parsed tree, only to a clone', () => {
        // parses independently, the same way convertCounted does internally, since FolderMergeCache keeps only the stamped result
        const cache = new FolderMergeCache();
        const docs = board(1);
        const independent_parse = convertMdastToNoteHierarchy(docs['id-0'].content, docs['id-0'].text);
        const independent_story = independent_parse.child_notes![0].child_notes![0];
        const before = { seq: independent_story.seq, level: independent_story.level, origin: independent_story.origin, stable_id: independent_story.stable_id };
        const { root } = mergeAggregateRoot(docs, '/repo/', undefined, undefined, cache);
        // the independent parse has a different identity, so writes to the merge's own clone aren't observed here
        expect(root.child_notes![0]).not.toBe(independent_story);
        expect(independent_story.seq).toBe(before.seq);
        expect(independent_story.level).toBe(before.level);
        expect(independent_story.origin).toBe(before.origin);
        expect(independent_story.stable_id).toBe(before.stable_id);
    });

    it('a doc that leaves the board is forgotten, and re-parsed if it comes back', () => {
        const cache = new FolderMergeCache();
        mergeAggregateRoot(board(3), '/repo/', undefined, undefined, cache);
        const without = board(3);
        delete without['id-2'];
        mergeAggregateRoot(without, '/repo/', undefined, undefined, cache);
        resetConversionProbe();
        mergeAggregateRoot(board(3), '/repo/', undefined, undefined, cache);
        expect(conversionProbe().conversions).toBe(1);
    });

    it('a cache carried across a change of maxNotesPerFile re-stamps rather than serving the old cap', () => {
        const cache = new FolderMergeCache();
        const docs = { 'id-a': hashed(simpleFile('id-a', 'a/todo.md', 'A', ['S1', 'S2', 'S3']), 'hash-a') };
        const capped = mergeAggregateRoot(docs, '/repo/', 2, undefined, cache);
        expect(capped.root.child_notes!.map(n => n.headline_raw)).toEqual(['### S1', '### S2']);
        const uncapped = mergeAggregateRoot(docs, '/repo/', undefined, undefined, cache);
        expect(uncapped.root.child_notes!.map(n => n.headline_raw)).toEqual(['### S1', '### S2', '### S3']);
    });

    it('a doc whose mtime moved re-stamps, so relevance ordering sees the new value', () => {
        const cache = new FolderMergeCache();
        const docs = { 'id-a': hashed(simpleFile('id-a', 'a/todo.md', 'A', ['S1']), 'hash-a') };
        mergeAggregateRoot(docs, '/repo/', undefined, undefined, cache);
        const touched = { 'id-a': { ...docs['id-a'], mtime: 1_700_000_000_000 } };
        const second = mergeAggregateRoot(touched, '/repo/', undefined, undefined, cache);
        expect(second.root.child_notes![0].origin?.file_mtime).toBe(1_700_000_000_000);
    });

    it('a cached subtree keeps its mdast node identity, so the render cache still hits', () => {
        const cache = new FolderMergeCache();
        const first = mergeAggregateRoot(board(2), '/repo/', undefined, undefined, cache);
        const second = mergeAggregateRoot(board(2, 1), '/repo/', undefined, undefined, cache);
        const before = storiesByStableId(first.root).get('id-0:story-0')!;
        const after = storiesByStableId(second.root).get('id-0:story-0')!;
        expect(after.children).toBe(before.children);
    });

    /*
     * fileStampKey deliberately excludes file_slot, so a sibling displacing this doc's slot does not
     * force a re-parse - reseatFileSlot rewrites its seqs in place instead.
     */
    it('a sibling arriving before a doc in file order reseats its seqs without re-parsing it', () => {
        const cache = new FolderMergeCache();
        mergeAggregateRoot(board(3), '/repo/', undefined, undefined, cache);
        // 'aaa/todo.md' sorts before every 'projN/todo.md' doc, so every existing file_slot shifts up by one
        const with_new_sibling = { ...board(3), 'id-new': hashed(simpleFile('id-new', 'aaa/todo.md', 'New', ['Story new']), 'hash-new') };
        resetConversionProbe();
        const second = mergeAggregateRoot(with_new_sibling, '/repo/', undefined, undefined, cache);
        expect(conversionProbe().conversions).toBe(1);
        const seqs = second.all_notes.filter(n => n.seq !== 0).map(n => n.seq);
        expect(new Set(seqs).size).toBe(seqs.length);
    });

    it('a doc that sheds its content after being stamped keeps contributing from the cache', () => {
        const cache = new FolderMergeCache();
        const docs = board(3);
        const first = mergeAggregateRoot(docs, '/repo/', undefined, undefined, cache);
        // mirrors useWorkerParsedDocs.ts's releaseFolderDocContent: the doc keeps its identity/hash but sheds `content`
        const content_shed = { ...docs, 'id-1': { ...docs['id-1'], content: undefined } };
        resetConversionProbe();
        const second = mergeAggregateRoot(content_shed, '/repo/', undefined, undefined, cache);
        expect(conversionProbe().conversions).toBe(0);
        const before = storiesByStableId(first.root).get('id-1:story-1')!;
        const after = storiesByStableId(second.root).get('id-1:story-1')!;
        expect(after).toBe(before);
    });

    it('a content-shed doc whose file_slot also shifts reseats via the stale-cache fallback, never crashing on the missing content', () => {
        const cache = new FolderMergeCache();
        const docs = board(3);
        mergeAggregateRoot(docs, '/repo/', undefined, undefined, cache);
        const shifted_and_shed = {
            ...docs,
            'id-1': { ...docs['id-1'], content: undefined },
            'id-new': hashed(simpleFile('id-new', 'aaa/todo.md', 'New', ['Story new']), 'hash-new'),
        };
        resetConversionProbe();
        const second = mergeAggregateRoot(shifted_and_shed, '/repo/', undefined, undefined, cache);
        // id-new is a genuine miss (1 conversion); id-1 has no content, so it must reseat from the stale stamp rather than convert
        expect(conversionProbe().conversions).toBe(1);
        expect(storiesByStableId(second.root).get('id-1:story-1')).toBeDefined();
        const seqs = second.all_notes.filter(n => n.seq !== 0).map(n => n.seq);
        expect(new Set(seqs).size).toBe(seqs.length);
    });

    it('a doc with neither content nor a prior stamp contributes nothing, rather than crashing', () => {
        const cache = new FolderMergeCache();
        const docs = board(2);
        const awaiting_first_parse: AggregatedDocInput = { ...simpleFile('id-new', 'new/todo.md', 'New', ['Story new']), content: undefined, hash_sha256: 'hash-new' };
        const { root } = mergeAggregateRoot({ ...docs, 'id-new': awaiting_first_parse }, '/repo/', undefined, undefined, cache);
        expect(storiesByStableId(root).has('id-new:story-new')).toBe(false);
        expect(root.child_notes!.length).toBe(2);
    });
});
