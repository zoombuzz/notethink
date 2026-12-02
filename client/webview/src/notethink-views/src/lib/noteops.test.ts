import {
    arraysEqual,
    dispatchNoteExpanded,
    isNoteManuallyExpanded,
    deriveNaturalColumnOrder,
    mergeSavedGroupDisplay,
    splitGroupDisplayByPresence,
    recombineGroupDisplay,
    groupDisplayForAxis,
    replaceGroupDisplayForAxis,
    moveInOrder,
    toggleShownInDisplay,
    withinNoteHeadlineOrBody,
    withinNoteHeadlineOrBodyUpTo,
    findDeepestNote,
    findDeepestNoteByOriginPosition,
    findSelectedNotes,
    findSelectedNotesByOriginPosition,
    flattenAllNotes,
    isAggregateRoot,
    majorityCardType,
    majorityGroupBy,
    majorityNgView,
    navigateToNeighbour,
    resolveFocusedNote,
    selectionSpans,
    aggregateNoteLinetags,
    noteIsVisible,
    resolveCaretPosition,
    findBodyItemElement,
    calculateTextChangesForCheckbox,
    standardNoteOrder,
    focusedChainIdsFor,
    kanbanFileNoteOrder,
    kanbanNoteOrder,
    kanbanColumnValue,
    notesInKanbanColumn,
    kanbanDraggableId,
    cardIsDraggable,
    noteOrder,
    findFirstIncompleteTaskSeq,
    formatColumnLabel,
    findStableIdCollisions,
    collisionNoteLocation,
    hasVisibleCard,
    breadcrumbNoteForLabel,
    findNoteBySeq,
    resolveParentContextNote,
    titleEndOffset,
    isInnermostHighlighted,
} from './noteops';
import { makeVirtualNote } from './virtualnoteops';
import type { NoteProps, NoteOrigin, TextSelection, LineTag } from '../types/NoteProps';

function makeNote(overrides: Partial<NoteProps> = {}): NoteProps {
    return {
        seq: 1,
        level: 1,
        children_body: [],
        position: {
            start: { offset: 0, line: 1 },
            end: { offset: 10, line: 1 },
            end_body: { offset: 50, line: 5 },
        },
        children: [],
        headline_raw: '# Test',
        body_raw: 'body text',
        ...overrides,
    };
}

describe('breadcrumbNoteForLabel', () => {
    // the matching paragraph (seq 1) precedes the matching heading (seq 2), so the heading-only guard is load-bearing
    const notes: NoteProps[] = [
        makeNote({ seq: 0, type: 'root', headline_raw: '' }),
        makeNote({ seq: 1, type: 'paragraph', headline_raw: 'Backend' }),
        makeNote({ seq: 2, type: 'heading', headline_raw: '## Backend [](?id=be)' }),
        makeNote({ seq: 3, type: 'heading', headline_raw: '### Wire alerts' }),
    ];

    it('returns the heading whose stripped headline matches the label', () => {
        expect(breadcrumbNoteForLabel('Backend', notes)?.seq).toBe(2);
        expect(breadcrumbNoteForLabel('Wire alerts', notes)?.seq).toBe(3);
    });

    it('ignores non-heading notes that happen to match (heading at seq 2 wins over paragraph at seq 1)', () => {
        expect(breadcrumbNoteForLabel('Backend', notes)?.seq).toBe(2);
    });

    it('returns undefined for an unmatched label, empty label, or empty list', () => {
        expect(breadcrumbNoteForLabel('Missing', notes)).toBeUndefined();
        expect(breadcrumbNoteForLabel('', notes)).toBeUndefined();
        expect(breadcrumbNoteForLabel('Backend', undefined)).toBeUndefined();
    });
});

describe('findNoteBySeq', () => {
    // flattenSingleFileStories drops the epic heading without renumbering, so notes after it sit one index below their seq
    const gapped: NoteProps[] = [
        makeNote({ seq: 0, type: 'root', headline_raw: '' }),
        makeNote({ seq: 2, type: 'heading', headline_raw: '### Story A' }),
        makeNote({ seq: 5, type: 'heading', headline_raw: '### Story B' }),
    ];

    it('matches on seq rather than position, so a gapped list still resolves', () => {
        expect(findNoteBySeq(gapped, 5)?.headline_raw).toBe('### Story B');
        // what notes.at(5) would have done instead
        expect(gapped.at(5)).toBeUndefined();
    });

    it('returns undefined for an unmatched seq or an empty list', () => {
        expect(findNoteBySeq(gapped, 4)).toBeUndefined();
        expect(findNoteBySeq(undefined, 0)).toBeUndefined();
    });
});

describe('resolveParentContextNote', () => {
    const notes: NoteProps[] = [
        makeNote({ seq: 0, type: 'root', headline_raw: '' }),
        makeNote({ seq: 1, type: 'heading', stable_id: 'doc:backend', headline_raw: '## Backend' }),
        makeNote({ seq: 2, type: 'heading', stable_id: 'doc:wire-alerts', headline_raw: '### Wire alerts' }),
    ];

    it('resolves a stable_id to the note holding it in this parse', () => {
        expect(resolveParentContextNote('doc:wire-alerts', notes)?.seq).toBe(2);
    });

    // the persisted id addresses the note, so a renumber moving it from seq 2 to seq 7 must follow it
    it('follows the note when a re-parse renumbers it', () => {
        const renumbered: NoteProps[] = [
            makeNote({ seq: 0, type: 'root', headline_raw: '' }),
            ...Array.from({ length: 6 }, (_unused, i) => makeNote({ seq: i + 1, type: 'heading', stable_id: `doc:filler-${i}`, headline_raw: `## Filler ${i}` })),
            makeNote({ seq: 7, type: 'heading', stable_id: 'doc:wire-alerts', headline_raw: '### Wire alerts' }),
        ];
        expect(resolveParentContextNote('doc:wire-alerts', renumbered)?.seq).toBe(7);
    });

    it('falls back to the authored nt_breadcrumb_last headline label when no stable_id matches', () => {
        expect(resolveParentContextNote('Backend', notes)?.seq).toBe(1);
    });

    it('returns undefined when the id matches nothing, rather than whatever inherited the number', () => {
        expect(resolveParentContextNote('doc:deleted-story', notes)).toBeUndefined();
    });

    it('returns undefined for an absent id or an empty note list', () => {
        expect(resolveParentContextNote(undefined, notes)).toBeUndefined();
        expect(resolveParentContextNote('doc:backend', undefined)).toBeUndefined();
    });
});

describe('withinNoteHeadlineOrBody', () => {
    it('returns true for position within note', () => {
        const note = makeNote();
        expect(withinNoteHeadlineOrBody(5, note)).toBe(true);
        expect(withinNoteHeadlineOrBody(25, note)).toBe(true);
    });

    it('returns false for position outside note', () => {
        const note = makeNote();
        expect(withinNoteHeadlineOrBody(51, note)).toBe(false);
    });

    it('returns false for undefined position', () => {
        const note = makeNote();
        expect(withinNoteHeadlineOrBody(undefined, note)).toBe(false);
    });
});

describe('withinNoteHeadlineOrBodyUpTo', () => {
    it('returns true for position within limited range', () => {
        const note = makeNote();
        expect(withinNoteHeadlineOrBodyUpTo(5, note, 20)).toBe(true);
    });

    it('returns false for position beyond limit', () => {
        const note = makeNote();
        expect(withinNoteHeadlineOrBodyUpTo(25, note, 20)).toBe(false);
    });
});

describe('findDeepestNote', () => {
    it('finds the deepest note at a position', () => {
        const parent = makeNote({ seq: 1, level: 1 });
        const child = makeNote({
            seq: 2, level: 2,
            position: {
                start: { offset: 10, line: 2 },
                end: { offset: 20, line: 3 },
                end_body: { offset: 40, line: 4 },
            },
        });
        const result = findDeepestNote([parent, child], 15);
        expect(result?.seq).toBe(2);
    });

    it('returns undefined when no note contains position', () => {
        const note = makeNote();
        expect(findDeepestNote([note], 100)).toBeUndefined();
    });

    it('finds note when position equals end_body offset (inclusive boundary)', () => {
        const note = makeNote({
            seq: 1,
            position: {
                start: { offset: 0, line: 1 },
                end: { offset: 10, line: 1 },
                end_body: { offset: 50, line: 5 },
            },
        });
        expect(findDeepestNote([note], 50)?.seq).toBe(1);
    });

    it('returns undefined when position is one past end_body offset', () => {
        const note = makeNote({
            seq: 1,
            position: {
                start: { offset: 0, line: 1 },
                end: { offset: 10, line: 1 },
                end_body: { offset: 50, line: 5 },
            },
        });
        expect(findDeepestNote([note], 51)).toBeUndefined();
    });
});

describe('findSelectedNotes', () => {
    it('finds notes spanned by selection', () => {
        const note = makeNote({
            position: {
                start: { offset: 10, line: 2 },
                end: { offset: 20, line: 3 },
                end_body: { offset: 50, line: 5 },
            },
        });
        const selection = { main: { head: 60, anchor: 0 } };
        const result = findSelectedNotes([note], selection);
        expect(result).toHaveLength(1);
    });

    it('excludes notes not fully spanned', () => {
        const note = makeNote({
            position: {
                start: { offset: 10, line: 2 },
                end: { offset: 20, line: 3 },
                end_body: { offset: 50, line: 5 },
            },
        });
        const selection = { main: { head: 30, anchor: 15 } };
        const result = findSelectedNotes([note], selection);
        expect(result).toHaveLength(0);
    });
});

describe('aggregateNoteLinetags', () => {
    it('aggregates linetags from ancestor chain', () => {
        const parent = makeNote({
            seq: 1,
            linetags: {
                'ng_view': { key: 'ng_view', value: 'kanban', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const child = makeNote({
            seq: 2,
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const result = aggregateNoteLinetags([parent, child]);
        expect(result['ng_view']?.value).toBe('kanban');
        expect(result['status']?.value).toBe('doing');
    });
});

describe('resolveCaretPosition', () => {
    it('returns the from position', () => {
        const ncp = { from: 42, to: 50, selection_from: undefined, selection_to: undefined, type: 'note_headline' };
        expect(resolveCaretPosition(ncp)).toBe(42);
    });
});

describe('standardNoteOrder', () => {
    it('sorts by seq primarily (the canonical reading / interleave order)', () => {
        // a has the LARGER document offset but the SMALLER seq - seq must win
        const a = makeNote({ seq: 1, position: { start: { offset: 900, line: 90 }, end: { offset: 910, line: 91 } } });
        const b = makeNote({ seq: 2, position: { start: { offset: 5, line: 1 }, end: { offset: 15, line: 2 } } });
        expect(standardNoteOrder(a, b)).toBeLessThan(0);
        expect(standardNoteOrder(b, a)).toBeGreaterThan(0);
    });

    it('tie-breaks on document offset when seqs are equal', () => {
        const a = makeNote({ seq: 4, position: { start: { offset: 10, line: 1 }, end: { offset: 20, line: 2 } } });
        const b = makeNote({ seq: 4, position: { start: { offset: 5, line: 1 }, end: { offset: 15, line: 2 } } });
        expect(standardNoteOrder(a, b)).toBeGreaterThan(0);
    });
});

describe('kanbanFileNoteOrder', () => {
    const weight = (value: number, seq: number) => ({
        nt_kanban_ordering_weight: { key: 'nt_kanban_ordering_weight', value: String(value), value_numeric: value, note_seq: seq, key_offset: 0, value_offset: 0, linktext_offset: 0 },
    });

    it('ignores ordering weights written in the file, so the order is the file\'s own', () => {
        const first = makeNote({ seq: 1, linetags: weight(9, 1) });
        const second = makeNote({ seq: 2, linetags: weight(1, 2) });
        expect(kanbanNoteOrder(first, second)).toBeGreaterThan(0);
        expect(kanbanFileNoteOrder(first, second)).toBeLessThan(0);
        expect(notesInKanbanColumn([second, first], 'untagged', 'status', 'fileOrder').map(note => note.seq)).toEqual([1, 2]);
        expect(notesInKanbanColumn([first, second], 'untagged', 'status', 'linetags').map(note => note.seq)).toEqual([2, 1]);
    });

    it('lets a drop\'s projected rank decide between two cards that both carry one', () => {
        const rank = (value: number, seq: number) => ({
            nt_kanban_projected_rank: { key: 'nt_kanban_projected_rank', value: String(value), value_numeric: value, note_seq: seq, key_offset: 0, value_offset: 0, linktext_offset: 0 },
        });
        const first = makeNote({ seq: 1, linetags: rank(2, 1) });
        const second = makeNote({ seq: 2, linetags: rank(1, 2) });
        expect(kanbanFileNoteOrder(first, second)).toBeGreaterThan(0);
    });
});

describe('kanbanNoteOrder', () => {
    it('sorts by ordering weight when present', () => {
        const a = makeNote({
            seq: 1,
            linetags: {
                'nt_kanban_ordering_weight': { key: 'nt_kanban_ordering_weight', value: '2', value_numeric: 2, note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const b = makeNote({
            seq: 2,
            linetags: {
                'nt_kanban_ordering_weight': { key: 'nt_kanban_ordering_weight', value: '1', value_numeric: 1, note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        expect(kanbanNoteOrder(a, b)).toBeGreaterThan(0);
    });

    it('falls back to merged seq (not document offset) when no weights', () => {
        // a has the larger document offset but the smaller merged seq; seq must win so the newest story sorts first
        const a = makeNote({ seq: 1, position: { start: { offset: 900, line: 90 }, end: { offset: 920, line: 91 } } });
        const b = makeNote({ seq: 2, position: { start: { offset: 5, line: 1 }, end: { offset: 15, line: 2 } } });
        expect(kanbanNoteOrder(a, b)).toBeLessThan(0);
        expect(kanbanNoteOrder(b, a)).toBeGreaterThan(0);
    });

    it('orders unweighted cards by ascending seq', () => {
        const first = makeNote({ seq: 3 });
        const second = makeNote({ seq: 7 });
        expect(kanbanNoteOrder(first, second)).toBeLessThan(0);
        const column = [makeNote({ seq: 7 }), makeNote({ seq: 2 }), makeNote({ seq: 5 })];
        expect(column.slice().sort(kanbanNoteOrder).map(n => n.seq)).toEqual([2, 5, 7]);
    });

    it('tie-breaks on document offset when seqs are equal', () => {
        const a = makeNote({ seq: 4, position: { start: { offset: 30, line: 3 }, end: { offset: 40, line: 4 } } });
        const b = makeNote({ seq: 4, position: { start: { offset: 10, line: 1 }, end: { offset: 20, line: 2 } } });
        expect(kanbanNoteOrder(a, b)).toBeGreaterThan(0);
    });

    it('sorts note with weight after note without weight', () => {
        const a = makeNote({
            seq: 1,
            linetags: {
                'nt_kanban_ordering_weight': { key: 'nt_kanban_ordering_weight', value: '1', value_numeric: 1, note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const b = makeNote({ seq: 2 });
        expect(kanbanNoteOrder(a, b)).toBeGreaterThan(0);
    });

    it('sorts note without weight before note with weight', () => {
        const a = makeNote({ seq: 1 });
        const b = makeNote({
            seq: 2,
            linetags: {
                'nt_kanban_ordering_weight': { key: 'nt_kanban_ordering_weight', value: '1', value_numeric: 1, note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        expect(kanbanNoteOrder(a, b)).toBeLessThan(0);
    });

    it('uses seq as tiebreaker when weights are equal', () => {
        const a = makeNote({
            seq: 1,
            linetags: {
                'nt_kanban_ordering_weight': { key: 'nt_kanban_ordering_weight', value: '5', value_numeric: 5, note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const b = makeNote({
            seq: 2,
            linetags: {
                'nt_kanban_ordering_weight': { key: 'nt_kanban_ordering_weight', value: '5', value_numeric: 5, note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        expect(kanbanNoteOrder(a, b)).toBeLessThan(0);
    });
});

describe('kanbanColumnValue', () => {
    it('returns the status linetag value when present', () => {
        const note = makeNote({
            linetags: { 'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 } },
        });
        expect(kanbanColumnValue(note)).toBe('doing');
    });

    it('returns untagged when the note has no status linetag', () => {
        expect(kanbanColumnValue(makeNote())).toBe('untagged');
    });

    it('treats an empty status value as untagged', () => {
        const note = makeNote({
            linetags: { 'status': { key: 'status', value: '', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 } },
        });
        expect(kanbanColumnValue(note)).toBe('untagged');
    });
});

describe('notesInKanbanColumn', () => {
    function statusNote(seq: number, value: string, weight?: number): NoteProps {
        const linetags: NoteProps['linetags'] = {
            'status': { key: 'status', value, note_seq: seq, key_offset: 0, value_offset: 0, linktext_offset: 0 },
        };
        if (weight !== undefined) {
            linetags['nt_kanban_ordering_weight'] = { key: 'nt_kanban_ordering_weight', value: String(weight), value_numeric: weight, note_seq: seq, key_offset: 0, value_offset: 0, linktext_offset: 0 };
        }
        return makeNote({ seq, linetags });
    }

    it('selects only notes in the requested column', () => {
        const notes = [statusNote(1, 'doing'), statusNote(2, 'done'), statusNote(3, 'doing')];
        const result = notesInKanbanColumn(notes, 'doing');
        expect(result.map(n => n.seq)).toEqual([1, 3]);
    });

    it('puts notes with no status into the untagged column', () => {
        const notes = [makeNote({ seq: 1 }), statusNote(2, 'done')];
        expect(notesInKanbanColumn(notes, 'untagged').map(n => n.seq)).toEqual([1]);
    });

    it('orders members by kanbanNoteOrder (weights decisive)', () => {
        const notes = [statusNote(1, 'done', 2), statusNote(2, 'done', 1)];
        expect(notesInKanbanColumn(notes, 'done').map(n => n.seq)).toEqual([2, 1]);
    });
});

describe('kanbanDraggableId', () => {
    it('prefers stable_id when present', () => {
        const note = makeNote({ seq: 7, stable_id: 'doc-1:my-story' });
        expect(kanbanDraggableId(note)).toBe('doc-1:my-story');
    });

    it('falls back to the seq string when stable_id is absent', () => {
        const note = makeNote({ seq: 7 });
        expect(kanbanDraggableId(note)).toBe('7');
    });
});

describe('noteOrder (relevance)', () => {
    function ranked(seq: number, doc_path: string, file_rank: number, file_mtime?: number): NoteProps {
        return makeNote({
            seq,
            // distinct offsets so a pure offset/seq order would keep doc-order
            position: { start: { offset: seq * 100, line: seq }, end: { offset: seq * 100 + 10, line: seq } },
            origin: { doc_id: doc_path, doc_path, relative_path: doc_path, file_rank, file_mtime },
        });
    }

    it('without file_mtime behaves exactly like standardNoteOrder', () => {
        const a = ranked(2, 'b/todo.md', 0);
        const b = ranked(1, 'a/todo.md', 0);
        expect(noteOrder(a, b)).toBe(standardNoteOrder(a, b));
        expect(noteOrder(b, a)).toBe(standardNoteOrder(b, a));
    });

    it('within equal rank, the more recently modified file sorts first', () => {
        // same rank 0, different files; stable seq order would put a/ before b/
        const a = ranked(1, 'a/todo.md', 0, 1_000);
        const b = ranked(2, 'b/todo.md', 0, 2_000);
        // b (newer mtime) first
        expect(noteOrder(a, b)).toBeGreaterThan(0);
        expect(noteOrder(b, a)).toBeLessThan(0);
    });

    it('does not lift a newer-mtime story above one with a better (lower) rank', () => {
        const older_rank0 = ranked(1, 'a/todo.md', 0, 1_000);
        const newer_rank1 = ranked(2, 'b/todo.md', 1, 9_000);
        // rank decides first: rank-0 beats rank-1 regardless of mtime
        expect(noteOrder(older_rank0, newer_rank1)).toBeLessThan(0);
        expect(noteOrder(newer_rank1, older_rank0)).toBeGreaterThan(0);
    });

    it('falls back to stable seq order when both mtimes are equal', () => {
        const a = ranked(1, 'a/todo.md', 0, 5_000);
        const b = ranked(2, 'b/todo.md', 0, 5_000);
        expect(noteOrder(a, b)).toBe(standardNoteOrder(a, b));
    });

    it('falls back to stable seq order when only one story has an mtime', () => {
        const a = ranked(1, 'a/todo.md', 0, 5_000);
        const b = ranked(2, 'b/todo.md', 0);
        expect(noteOrder(a, b)).toBe(standardNoteOrder(a, b));
    });
});

describe('kanbanNoteOrder cross-file', () => {
    function makeCrossFileNote(seq: number, doc_path: string, file_rank: number, file_mtime?: number, weight?: number): NoteProps {
        return makeNote({
            seq,
            position: { start: { offset: seq * 100, line: seq }, end: { offset: seq * 100 + 10, line: seq } },
            origin: { doc_id: doc_path, doc_path, relative_path: doc_path, file_rank, file_mtime },
            linetags: weight === undefined ? undefined : {
                'nt_kanban_ordering_weight': {
                    key: 'nt_kanban_ordering_weight', value: `${weight}`, value_numeric: weight,
                    note_seq: seq, key_offset: 0, value_offset: 0, linktext_offset: 0,
                },
            },
        });
    }

    it('(weighted, weighted) across two origins: weight is decisive', () => {
        // a has weight 1 on file-a, b has weight 2 on file-b; weight-1 sorts first regardless of file rank or mtime
        const a = makeCrossFileNote(5, 'a.md', 5, 1_000, 1);
        const b = makeCrossFileNote(1, 'b.md', 0, 9_000, 2);
        expect(kanbanNoteOrder(a, b)).toBeLessThan(0);
        expect(kanbanNoteOrder(b, a)).toBeGreaterThan(0);
    });

    it('(weighted, weighted) ties broken by seq only - file_rank/file_mtime ignored', () => {
        // same weight, different origins; a has worse rank and older mtime but smaller seq → a wins
        const a = makeCrossFileNote(1, 'a.md', 5, 1_000, 7);
        const b = makeCrossFileNote(2, 'b.md', 0, 9_000, 7);
        expect(kanbanNoteOrder(a, b)).toBeLessThan(0);
        expect(kanbanNoteOrder(b, a)).toBeGreaterThan(0);
    });

    it('(weighted, unweighted) across origins: unweighted sorts before weighted', () => {
        const weighted = makeCrossFileNote(1, 'a.md', 0, 9_000, 5);
        const unweighted = makeCrossFileNote(2, 'b.md', 5, 1_000);
        expect(kanbanNoteOrder(weighted, unweighted)).toBeGreaterThan(0);
        expect(kanbanNoteOrder(unweighted, weighted)).toBeLessThan(0);
    });

    it('(unweighted, weighted) across origins: unweighted sorts before weighted', () => {
        const unweighted = makeCrossFileNote(1, 'a.md', 5, 1_000);
        const weighted = makeCrossFileNote(2, 'b.md', 0, 9_000, 5);
        expect(kanbanNoteOrder(unweighted, weighted)).toBeLessThan(0);
        expect(kanbanNoteOrder(weighted, unweighted)).toBeGreaterThan(0);
    });

    it('(unweighted, unweighted) across origins: falls through to noteOrder', () => {
        // same rank → newer mtime first
        const older = makeCrossFileNote(1, 'a.md', 0, 1_000);
        const newer = makeCrossFileNote(2, 'b.md', 0, 9_000);
        expect(kanbanNoteOrder(older, newer)).toBeGreaterThan(0);
        expect(kanbanNoteOrder(newer, older)).toBeLessThan(0);

        // same rank, same mtime → seq decides
        const first = makeCrossFileNote(1, 'a.md', 0, 5_000);
        const second = makeCrossFileNote(2, 'b.md', 0, 5_000);
        expect(kanbanNoteOrder(first, second)).toBeLessThan(0);
        expect(kanbanNoteOrder(second, first)).toBeGreaterThan(0);

        // rank only gates the mtime tiebreak; when ranks differ noteOrder falls through to seq order
        const seq1_rank5 = makeCrossFileNote(1, 'a.md', 5);
        const seq2_rank0 = makeCrossFileNote(2, 'b.md', 0);
        expect(kanbanNoteOrder(seq1_rank5, seq2_rank0)).toBeLessThan(0);
        expect(kanbanNoteOrder(seq2_rank0, seq1_rank5)).toBeGreaterThan(0);
    });

    it('weight value (not seq) determines order when both are weighted across files', () => {
        // smaller seq but larger weight: the LARGER weight sorts LATER (i.e. b sorts later)
        const a = makeCrossFileNote(1, 'a.md', 0, 5_000, 50);
        const b = makeCrossFileNote(2, 'b.md', 0, 5_000, 10);
        // b has smaller weight → b sorts first
        expect(kanbanNoteOrder(a, b)).toBeGreaterThan(0);
        expect(kanbanNoteOrder(b, a)).toBeLessThan(0);
    });
});

describe('kanbanNoteOrder (relevance + weights)', () => {
    function ranked(seq: number, doc_path: string, file_rank: number, file_mtime?: number, weight?: number): NoteProps {
        return makeNote({
            seq,
            position: { start: { offset: seq * 100, line: seq }, end: { offset: seq * 100 + 10, line: seq } },
            origin: { doc_id: doc_path, doc_path, relative_path: doc_path, file_rank, file_mtime },
            linetags: weight === undefined ? undefined : {
                'nt_kanban_ordering_weight': {
                    key: 'nt_kanban_ordering_weight', value: `${weight}`, value_numeric: weight,
                    note_seq: seq, key_offset: 0, value_offset: 0, linktext_offset: 0,
                },
            },
        });
    }

    it('explicit weight still wins over relevance', () => {
        const weighted_older = ranked(1, 'a/todo.md', 0, 1_000, 1);
        const unweighted_newer = ranked(2, 'b/todo.md', 0, 9_000);
        // unweighted sorts before weighted regardless of relevance/rank
        expect(kanbanNoteOrder(unweighted_newer, weighted_older)).toBeLessThan(0);
        expect(kanbanNoteOrder(weighted_older, unweighted_newer)).toBeGreaterThan(0);
    });

    it('among unweighted same-rank cards the more recently modified file sorts first', () => {
        const a = ranked(1, 'a/todo.md', 0, 1_000);
        const b = ranked(2, 'b/todo.md', 0, 9_000);
        expect(kanbanNoteOrder(a, b)).toBeGreaterThan(0);
        expect([a, b].slice().sort(kanbanNoteOrder).map(n => n.origin?.doc_path)).toEqual(['b/todo.md', 'a/todo.md']);
    });
});

describe('selectionSpans', () => {
    it('returns true when forward selection fully spans range', () => {
        const selection: TextSelection = { main: { anchor: 0, head: 100 } };
        expect(selectionSpans(selection, 10, 50)).toBe(true);
    });

    it('returns true when reverse selection fully spans range', () => {
        const selection: TextSelection = { main: { anchor: 100, head: 0 } };
        expect(selectionSpans(selection, 10, 50)).toBe(true);
    });

    it('returns false when selection only partially covers range', () => {
        const selection: TextSelection = { main: { anchor: 20, head: 40 } };
        expect(selectionSpans(selection, 10, 50)).toBe(false);
    });

    it('returns false for undefined selection', () => {
        expect(selectionSpans(undefined, 10, 50)).toBe(false);
    });

    it('returns false for undefined from or to', () => {
        const selection: TextSelection = { main: { anchor: 0, head: 100 } };
        expect(selectionSpans(selection, undefined, 50)).toBe(false);
        expect(selectionSpans(selection, 10, undefined)).toBe(false);
    });
});

describe('noteIsVisible', () => {
    function mockElement(rect: { top: number; bottom: number; left: number; right: number }): HTMLElement {
        return {
            getBoundingClientRect: () => rect,
        } as unknown as HTMLElement;
    }

    it('returns true for partially visible element (default)', () => {
        const note = mockElement({ top: 50, bottom: 150, left: 0, right: 100 });
        const view = mockElement({ top: 100, bottom: 300, left: 0, right: 200 });
        expect(noteIsVisible(note, view)).toBe(true);
    });

    it('returns false for element fully above the view', () => {
        const note = mockElement({ top: 0, bottom: 50, left: 0, right: 100 });
        const view = mockElement({ top: 100, bottom: 300, left: 0, right: 200 });
        expect(noteIsVisible(note, view)).toBe(false);
    });

    it('returns false for element fully below the view', () => {
        const note = mockElement({ top: 400, bottom: 500, left: 0, right: 100 });
        const view = mockElement({ top: 100, bottom: 300, left: 0, right: 200 });
        expect(noteIsVisible(note, view)).toBe(false);
    });

    it('returns true for fully visible element with partial_visibility=false', () => {
        const note = mockElement({ top: 110, bottom: 200, left: 10, right: 100 });
        const view = mockElement({ top: 100, bottom: 300, left: 0, right: 200 });
        expect(noteIsVisible(note, view, false)).toBe(true);
    });

    it('returns false for partially visible element with partial_visibility=false', () => {
        const note = mockElement({ top: 50, bottom: 150, left: 0, right: 100 });
        const view = mockElement({ top: 100, bottom: 300, left: 0, right: 200 });
        expect(noteIsVisible(note, view, false)).toBe(false);
    });
});

describe('calculateTextChangesForCheckbox', () => {
    it('generates change to check a checkbox', () => {
        const note = makeNote({
            body_raw: '- [ ] buy milk\n- [ ] buy eggs',
            position: {
                start: { offset: 0, line: 1 },
                end: { offset: 10, line: 1 },
                end_body: { offset: 40, line: 3 },
            },
        });
        const changes = calculateTextChangesForCheckbox(note, true, ' buy milk', []);
        expect(changes).toHaveLength(1);
        expect(changes[0].insert).toBe('X');
    });

    it('generates change to uncheck a checkbox', () => {
        const note = makeNote({
            body_raw: '- [x] buy milk\n- [ ] buy eggs',
            position: {
                start: { offset: 0, line: 1 },
                end: { offset: 10, line: 1 },
                end_body: { offset: 40, line: 3 },
            },
        });
        const changes = calculateTextChangesForCheckbox(note, false, ' buy milk', []);
        expect(changes).toHaveLength(1);
        expect(changes[0].insert).toBe(' ');
    });

    it('returns empty array when checkbox text not found', () => {
        const note = makeNote({
            body_raw: '- [ ] buy milk',
            position: {
                start: { offset: 0, line: 1 },
                end: { offset: 10, line: 1 },
                end_body: { offset: 25, line: 2 },
            },
        });
        const changes = calculateTextChangesForCheckbox(note, true, ' nonexistent', []);
        expect(changes).toHaveLength(0);
    });

    it('matches a + bullet task (regression: repo todo files use + markers)', () => {
        const note = makeNote({
            body_raw: '+ [ ] buy milk\n+ [ ] buy eggs',
            position: {
                start: { offset: 0, line: 1 },
                end: { offset: 10, line: 1 },
                end_body: { offset: 40, line: 3 },
            },
        });
        const changes = calculateTextChangesForCheckbox(note, true, ' buy milk', []);
        expect(changes).toHaveLength(1);
        expect(changes[0].insert).toBe('X');
        // content_start (end=10) + '[' index (2) + 1 => state char at offset 13
        expect(changes[0]).toEqual({ from: 13, to: 14, insert: 'X' });
    });

    it('matches a * bullet task', () => {
        const note = makeNote({
            body_raw: '* [x] buy milk',
            position: {
                start: { offset: 0, line: 1 },
                end: { offset: 10, line: 1 },
                end_body: { offset: 25, line: 2 },
            },
        });
        const changes = calculateTextChangesForCheckbox(note, false, ' buy milk', []);
        expect(changes).toEqual([{ from: 13, to: 14, insert: ' ' }]);
    });
});

describe('findBodyItemElement', () => {
    function makeContainer(): HTMLDivElement {
        const container = document.createElement('div');
        const item1 = document.createElement('div');
        item1.dataset.offsetStart = '10';
        item1.dataset.offsetEnd = '50';
        const item2 = document.createElement('div');
        item2.dataset.offsetStart = '55';
        item2.dataset.offsetEnd = '120';
        container.appendChild(item1);
        container.appendChild(item2);
        return container;
    }

    it('returns the element whose offset range contains the caret', () => {
        const container = makeContainer();
        const result = findBodyItemElement(container, 30);
        expect(result).toBeTruthy();
        expect(result?.dataset.offsetStart).toBe('10');
    });

    it('returns the second element when caret is in that range', () => {
        const container = makeContainer();
        const result = findBodyItemElement(container, 80);
        expect(result).toBeTruthy();
        expect(result?.dataset.offsetStart).toBe('55');
    });

    it('returns undefined when caret is outside all ranges', () => {
        const container = makeContainer();
        expect(findBodyItemElement(container, 5)).toBeUndefined();
        expect(findBodyItemElement(container, 200)).toBeUndefined();
    });

    it('returns the element when caret is at boundary (start)', () => {
        const container = makeContainer();
        const result = findBodyItemElement(container, 10);
        expect(result?.dataset.offsetStart).toBe('10');
    });

    it('returns the element when caret is at boundary (end)', () => {
        const container = makeContainer();
        const result = findBodyItemElement(container, 50);
        expect(result?.dataset.offsetStart).toBe('10');
    });

    it('returns undefined for an empty container', () => {
        const container = document.createElement('div');
        expect(findBodyItemElement(container, 10)).toBeUndefined();
    });
});

describe('findFirstIncompleteTaskSeq', () => {
    function makeListItem(seq: number, checked: boolean | undefined): NoteProps {
        return makeNote({ seq, type: 'listItem', checked, children_body: [] });
    }

    function makeList(seq: number, items: NoteProps[]): NoteProps {
        return makeNote({ seq, type: 'list', children_body: items });
    }

    it('returns undefined for empty children_body', () => {
        expect(findFirstIncompleteTaskSeq([])).toBeUndefined();
    });

    it('returns undefined when no tasks exist', () => {
        const items = [makeNote({ seq: 1, type: 'paragraph', children_body: [] })];
        expect(findFirstIncompleteTaskSeq(items)).toBeUndefined();
    });

    it('returns undefined when all tasks are complete', () => {
        const list = makeList(1, [
            makeListItem(2, true),
            makeListItem(3, true),
        ]);
        expect(findFirstIncompleteTaskSeq([list])).toBeUndefined();
    });

    it('returns seq of first incomplete task', () => {
        const list = makeList(1, [
            makeListItem(2, true),
            makeListItem(3, false),
            makeListItem(4, false),
        ]);
        expect(findFirstIncompleteTaskSeq([list])).toBe(3);
    });

    it('returns seq of first incomplete when all are incomplete', () => {
        const list = makeList(1, [
            makeListItem(2, false),
            makeListItem(3, false),
        ]);
        expect(findFirstIncompleteTaskSeq([list])).toBe(2);
    });

    it('finds incomplete task in nested lists', () => {
        const inner_list = makeList(3, [
            makeListItem(4, true),
            makeListItem(5, false),
        ]);
        const outer_list = makeList(1, [
            makeListItem(2, true),
            makeNote({ seq: 6, type: 'listItem', checked: true, children_body: [inner_list] }),
        ]);
        expect(findFirstIncompleteTaskSeq([outer_list])).toBe(5);
    });

    it('skips MdastNode items without seq', () => {
        const mdast_node = { type: 'paragraph', position: { start: { offset: 0, line: 1 }, end: { offset: 10, line: 1 } }, children: [] };
        const list = makeList(1, [makeListItem(2, false)]);
        expect(findFirstIncompleteTaskSeq([mdast_node as never, list])).toBe(2);
    });

    it('skips listItems without checked property', () => {
        const list = makeList(1, [
            makeListItem(2, undefined),
            makeListItem(3, false),
        ]);
        expect(findFirstIncompleteTaskSeq([list])).toBe(3);
    });
});

describe('formatColumnLabel', () => {
    it('replaces dashes with spaces and title-cases each word', () => {
        expect(formatColumnLabel('code-review')).toBe('Code Review');
    });

    it('handles single-word slugs', () => {
        expect(formatColumnLabel('todo')).toBe('Todo');
        expect(formatColumnLabel('done')).toBe('Done');
    });

    it('handles multi-dash slugs', () => {
        expect(formatColumnLabel('in-progress-review')).toBe('In Progress Review');
    });

    it('preserves existing spaces and title-cases each word', () => {
        expect(formatColumnLabel('code review')).toBe('Code Review');
    });

    it('mixes dashes and spaces', () => {
        expect(formatColumnLabel('blocked on-customer')).toBe('Blocked On Customer');
    });

    it('returns empty string for empty input', () => {
        expect(formatColumnLabel('')).toBe('');
    });

    it('collapses repeated dashes into single-space-separated words', () => {
        expect(formatColumnLabel('foo--bar')).toBe('Foo Bar');
    });

    it('leaves an already-title-cased string title-cased', () => {
        expect(formatColumnLabel('Done')).toBe('Done');
    });

    it('preserves the canonical "untagged" bucket label as Untagged', () => {
        expect(formatColumnLabel('untagged')).toBe('Untagged');
    });
});

describe('findDeepestNoteByOriginPosition', () => {
    function noteWithOrigin(seq: number, doc_path: string, sp_start: number, sp_end: number, sp_end_body?: number): NoteProps {
        const origin: NoteOrigin = {
            doc_id: doc_path,
            doc_path,
            source_position: {
                start: { offset: sp_start, line: 1 },
                end: { offset: sp_end, line: 2 },
                end_body: sp_end_body === undefined ? undefined : { offset: sp_end_body, line: 3 },
            },
        };
        return makeNote({ seq, origin });
    }

    it('returns the deepest (latest-start) same-doc note that contains the caret', () => {
        const outer = noteWithOrigin(1, '/repo/a.md', 0, 20, 100);
        const inner = noteWithOrigin(2, '/repo/a.md', 30, 40, 80);
        const result = findDeepestNoteByOriginPosition([outer, inner], '/repo/a.md', 35);
        expect(result?.seq).toBe(2);
    });

    it('returns undefined when no same-doc note has source_position', () => {
        const note = makeNote({ seq: 1 });
        expect(findDeepestNoteByOriginPosition([note], '/repo/a.md', 5)).toBeUndefined();
    });

    it('returns undefined when the active doc does not match any note origin', () => {
        const note = noteWithOrigin(1, '/repo/a.md', 0, 20, 50);
        expect(findDeepestNoteByOriginPosition([note], '/repo/b.md', 10)).toBeUndefined();
    });

    it('falls back to end.offset when end_body is absent', () => {
        const note = noteWithOrigin(1, '/repo/a.md', 0, 20);
        expect(findDeepestNoteByOriginPosition([note], '/repo/a.md', 15)?.seq).toBe(1);
        expect(findDeepestNoteByOriginPosition([note], '/repo/a.md', 25)).toBeUndefined();
    });
});

describe('findSelectedNotesByOriginPosition', () => {
    function noteWithOrigin(seq: number, doc_path: string, sp_start: number, sp_end_body: number): NoteProps {
        return makeNote({
            seq,
            origin: {
                doc_id: doc_path,
                doc_path,
                source_position: {
                    start: { offset: sp_start, line: 1 },
                    end: { offset: sp_end_body, line: 2 },
                    end_body: { offset: sp_end_body, line: 2 },
                },
            },
        });
    }

    it('returns notes whose source_position is fully spanned by the selection', () => {
        const a = noteWithOrigin(1, '/repo/a.md', 10, 50);
        const b = noteWithOrigin(2, '/repo/a.md', 60, 90);
        const result = findSelectedNotesByOriginPosition([a, b], '/repo/a.md', 0, 100);
        expect(result.map(n => n.seq).sort()).toEqual([1, 2]);
    });

    it('handles reverse selection (head before anchor)', () => {
        const a = noteWithOrigin(1, '/repo/a.md', 10, 50);
        const result = findSelectedNotesByOriginPosition([a], '/repo/a.md', 100, 0);
        expect(result).toHaveLength(1);
    });

    it('excludes notes only partially covered by the selection', () => {
        const a = noteWithOrigin(1, '/repo/a.md', 10, 50);
        const result = findSelectedNotesByOriginPosition([a], '/repo/a.md', 20, 40);
        expect(result).toHaveLength(0);
    });

    it('excludes notes from other docs', () => {
        const a = noteWithOrigin(1, '/repo/a.md', 10, 50);
        const b = noteWithOrigin(2, '/repo/b.md', 10, 50);
        const result = findSelectedNotesByOriginPosition([a, b], '/repo/a.md', 0, 100);
        expect(result.map(n => n.seq)).toEqual([1]);
    });

    it('falls back to in-tree position check for notes without source_position', () => {
        const in_tree = makeNote({
            seq: 1,
            position: { start: { offset: 10, line: 1 }, end: { offset: 30, line: 2 }, end_body: { offset: 50, line: 3 } },
        });
        const result = findSelectedNotesByOriginPosition([in_tree], '/repo/a.md', 20, 40);
        expect(result).toHaveLength(1);
    });
});

describe('focusedChainIdsFor', () => {
    it('returns parents stable_ids followed by the note own stable_id, root-to-leaf', () => {
        const grandparent = makeNote({ seq: 1, stable_id: 'doc:gp' });
        const parent = makeNote({ seq: 2, stable_id: 'doc:p' });
        const note = makeNote({ seq: 3, stable_id: 'doc:n', parent_notes: [grandparent, parent] });
        expect(focusedChainIdsFor(note)).toEqual(['doc:gp', 'doc:p', 'doc:n']);
    });

    it('returns just the note stable_id when it has no parents', () => {
        const note = makeNote({ seq: 1, stable_id: 'doc:solo' });
        expect(focusedChainIdsFor(note)).toEqual(['doc:solo']);
    });

    it('drops undefined stable_ids from parents and self', () => {
        const parent_with_id = makeNote({ seq: 1, stable_id: 'doc:p' });
        const parent_without_id = makeNote({ seq: 2, stable_id: undefined });
        const note = makeNote({ seq: 3, stable_id: undefined, parent_notes: [parent_with_id, parent_without_id] });
        expect(focusedChainIdsFor(note)).toEqual(['doc:p']);
    });
});

describe('resolveFocusedNote', () => {
    it('prefers editor-derived match over view-driven ids', () => {
        const editor_match = makeNote({ seq: 1, stable_id: 'doc:a' });
        const other = makeNote({ seq: 2, stable_id: 'doc:b' });
        const result = resolveFocusedNote(['doc:b'], [editor_match, other], editor_match);
        expect(result?.stable_id).toBe('doc:a');
    });

    it('falls back to view-driven ids when editor has no match', () => {
        const note_a = makeNote({ seq: 1, stable_id: 'doc:a' });
        const note_b = makeNote({ seq: 2, stable_id: 'doc:b' });
        const result = resolveFocusedNote(['doc:b'], [note_a, note_b], undefined);
        expect(result?.stable_id).toBe('doc:b');
    });

    it('returns undefined when neither source produces a match', () => {
        const note = makeNote({ seq: 1, stable_id: 'doc:a' });
        expect(resolveFocusedNote(undefined, [note], undefined)).toBeUndefined();
        expect(resolveFocusedNote([], [note], undefined)).toBeUndefined();
    });

    it('returns undefined when view_focused_ids points at a missing id and the editor has no match', () => {
        const note = makeNote({ seq: 1, stable_id: 'doc:a' });
        expect(resolveFocusedNote(['doc:absent'], [note], undefined)).toBeUndefined();
    });

    it('does not fall back to view_caret when the focused id no longer resolves', () => {
        const other_file_note = makeNote({ seq: 5, stable_id: 'other:story', position: { start: { line: 1, column: 1, offset: 40 }, end: { line: 3, column: 1, offset: 90 } } });
        expect(resolveFocusedNote(['doc:renamed-away'], [other_file_note], undefined, 50)).toBeUndefined();
    });

    it('still resolves view_caret when no focused id was recorded', () => {
        const note = makeNote({ seq: 5, stable_id: 'doc:a', position: { start: { line: 1, column: 1, offset: 40 }, end: { line: 3, column: 1, offset: 90 } } });
        expect(resolveFocusedNote(undefined, [note], undefined, 50)?.stable_id).toBe('doc:a');
    });

    it('uses the last id in the chain as the deepest focused note', () => {
        const parent = makeNote({ seq: 1, stable_id: 'doc:p' });
        const child = makeNote({ seq: 2, stable_id: 'doc:c' });
        const result = resolveFocusedNote(['doc:p', 'doc:c'], [parent, child], undefined);
        expect(result?.stable_id).toBe('doc:c');
    });
});

describe('isAggregateRoot', () => {
    function rootWithChildren(seq: number, headline_raw: string, children: NoteProps[]): NoteProps {
        return makeNote({ seq, headline_raw, child_notes: children });
    }

    it('returns true when children carry two or more distinct doc_ids', () => {
        const child_a = makeNote({ seq: 1, origin: { doc_id: 'a', doc_path: '/repo/a.md' } });
        const child_b = makeNote({ seq: 2, origin: { doc_id: 'b', doc_path: '/repo/b.md' } });
        const root = rootWithChildren(0, '', [child_a, child_b]);
        expect(isAggregateRoot(root)).toBe(true);
    });

    it('returns true for a single-origin synthetic seq-0 root with empty headline', () => {
        const child = makeNote({ seq: 1, origin: { doc_id: 'a', doc_path: '/repo/a.md' } });
        const root = rootWithChildren(0, '', [child]);
        expect(isAggregateRoot(root)).toBe(true);
    });

    it('returns false for a single-origin root with a real headline', () => {
        const child = makeNote({ seq: 1, origin: { doc_id: 'a', doc_path: '/repo/a.md' } });
        const root = rootWithChildren(0, '# Real headline', [child]);
        expect(isAggregateRoot(root)).toBe(false);
    });

    it('returns false when children have no origins', () => {
        const root = rootWithChildren(0, '', [makeNote({ seq: 1 })]);
        expect(isAggregateRoot(root)).toBe(false);
    });

    it('returns false for undefined parent_context', () => {
        expect(isAggregateRoot(undefined)).toBe(false);
    });
});

describe('majorityNgView', () => {
    function noteFrom(seq: number, doc_id: string, view: string | undefined): NoteProps {
        return makeNote({ seq, origin: { doc_id, doc_path: doc_id, file_view_type: view } });
    }

    it('returns the majority winner across distinct files', () => {
        const notes = [
            noteFrom(1, 'a', 'kanban'),
            noteFrom(2, 'b', 'kanban'),
            noteFrom(3, 'c', 'document'),
        ];
        expect(majorityNgView(notes)).toBe('kanban');
    });

    it('returns undefined on a tie', () => {
        const notes = [
            noteFrom(1, 'a', 'kanban'),
            noteFrom(2, 'b', 'document'),
        ];
        expect(majorityNgView(notes)).toBeUndefined();
    });

    it('returns undefined when no note has a file_view_type', () => {
        const notes = [noteFrom(1, 'a', undefined), noteFrom(2, 'b', undefined)];
        expect(majorityNgView(notes)).toBeUndefined();
    });

    it('counts one vote per file even when many notes share a doc_id', () => {
        const notes = [
            noteFrom(1, 'a', 'kanban'),
            noteFrom(2, 'a', 'kanban'),
            noteFrom(3, 'a', 'kanban'),
            noteFrom(4, 'b', 'document'),
        ];
        // a votes kanban once, b votes document once → tie → undefined
        expect(majorityNgView(notes)).toBeUndefined();
    });

    it('returns undefined for empty or missing input', () => {
        expect(majorityNgView([])).toBeUndefined();
        expect(majorityNgView(undefined)).toBeUndefined();
    });
});

describe('majorityGroupBy', () => {
    function noteFrom(seq: number, doc_id: string, group_by: string | undefined): NoteProps {
        return makeNote({ seq, origin: { doc_id, doc_path: doc_id, file_group_by: group_by } });
    }

    it('returns the majority nt_group_by winner across distinct files', () => {
        const notes = [
            noteFrom(1, 'a', 'assignee'),
            noteFrom(2, 'b', 'assignee'),
            noteFrom(3, 'c', 'priority'),
        ];
        expect(majorityGroupBy(notes)).toBe('assignee');
    });

    it('returns undefined on a tie so the caller falls back to the default', () => {
        const notes = [noteFrom(1, 'a', 'assignee'), noteFrom(2, 'b', 'priority')];
        expect(majorityGroupBy(notes)).toBeUndefined();
    });

    it('counts one vote per file and ignores notes without a file_group_by', () => {
        const notes = [
            noteFrom(1, 'a', 'assignee'),
            noteFrom(2, 'a', 'assignee'),
            noteFrom(3, 'b', undefined),
        ];
        expect(majorityGroupBy(notes)).toBe('assignee');
    });
});

describe('majorityCardType', () => {
    function noteFrom(seq: number, doc_id: string, card_type: string | undefined): NoteProps {
        return makeNote({ seq, origin: { doc_id, doc_path: doc_id, file_card_type: card_type } });
    }

    it('returns the majority nt_card winner across distinct files', () => {
        const notes = [
            noteFrom(1, 'a', 'sticky'),
            noteFrom(2, 'b', 'sticky'),
            noteFrom(3, 'c', 'card'),
        ];
        expect(majorityCardType(notes)).toBe('sticky');
    });

    it('returns undefined on a tie so the caller falls back to the view default', () => {
        const notes = [noteFrom(1, 'a', 'sticky'), noteFrom(2, 'b', 'card')];
        expect(majorityCardType(notes)).toBeUndefined();
    });

    it('counts one vote per file and ignores notes without a file_card_type', () => {
        const notes = [
            noteFrom(1, 'a', 'sticky'),
            noteFrom(2, 'a', 'sticky'),
            noteFrom(3, 'b', undefined),
        ];
        expect(majorityCardType(notes)).toBe('sticky');
    });

    it('votes independently of the view axis on the same notes', () => {
        const notes = [
            makeNote({ seq: 1, origin: { doc_id: 'a', doc_path: 'a', file_view_type: 'kanban', file_card_type: 'sticky' } }),
            makeNote({ seq: 2, origin: { doc_id: 'b', doc_path: 'b', file_view_type: 'kanban', file_card_type: 'sticky' } }),
        ];
        expect(majorityNgView(notes)).toBe('kanban');
        expect(majorityCardType(notes)).toBe('sticky');
    });

    it('returns undefined for empty or missing input', () => {
        expect(majorityCardType([])).toBeUndefined();
        expect(majorityCardType(undefined)).toBeUndefined();
    });
});

describe('navigateToNeighbour', () => {
    const a = makeNote({ seq: 1 });
    const b = makeNote({ seq: 2 });
    const c = makeNote({ seq: 3 });

    it('returns the previous note when direction is -1', () => {
        expect(navigateToNeighbour([a, b, c], [2], -1)?.seq).toBe(1);
    });

    it('returns the next note when direction is +1', () => {
        expect(navigateToNeighbour([a, b, c], [2], 1)?.seq).toBe(3);
    });

    it('clamps at the first element when stepping back from the first', () => {
        expect(navigateToNeighbour([a, b, c], [1], -1)?.seq).toBe(1);
    });

    it('clamps at the last element when stepping forward from the last', () => {
        expect(navigateToNeighbour([a, b, c], [3], 1)?.seq).toBe(3);
    });

    it('treats a missing focused seq as before-the-first (up → first, down → first)', () => {
        // current_index = -1; up → max(-1, 0) = 0; down → -1 + 1 = 0
        expect(navigateToNeighbour([a, b, c], [99], -1)?.seq).toBe(1);
        expect(navigateToNeighbour([a, b, c], [99], 1)?.seq).toBe(1);
    });

    it('returns undefined for an empty notes list', () => {
        expect(navigateToNeighbour([], [1], -1)).toBeUndefined();
        expect(navigateToNeighbour([], undefined, 1)).toBeUndefined();
    });

    it('uses the last seq in focused_seqs (the deepest focused note)', () => {
        // chain [1, 2] - deepest is seq 2; down → seq 3
        expect(navigateToNeighbour([a, b, c], [1, 2], 1)?.seq).toBe(3);
    });
});

describe('flattenAllNotes', () => {
    it('produces a flat array with the root at index 0', () => {
        const root = makeNote({ seq: 0, children_body: [] });
        expect(flattenAllNotes(root)).toEqual([root]);
    });

    it('descends children_body in order, skipping seq-0 entries (root only)', () => {
        const child_1 = makeNote({ seq: 1, children_body: [] });
        const child_2 = makeNote({ seq: 2, children_body: [] });
        const root = makeNote({ seq: 0, children_body: [child_1, child_2] });
        expect(flattenAllNotes(root).map(n => n.seq)).toEqual([0, 1, 2]);
    });

    it('walks nested children_body recursively', () => {
        const grandchild = makeNote({ seq: 3, children_body: [] });
        const child = makeNote({ seq: 2, children_body: [grandchild] });
        const root = makeNote({ seq: 0, children_body: [child] });
        expect(flattenAllNotes(root).map(n => n.seq)).toEqual([0, 2, 3]);
    });

    it('skips children without a positive numeric seq (mdast leaves)', () => {
        const mdast_leaf = { type: 'paragraph', children: [], position: { start: { offset: 0, line: 1 }, end: { offset: 10, line: 1 } } };
        const real_child = makeNote({ seq: 5, children_body: [] });
        const root = makeNote({ seq: 0, children_body: [mdast_leaf as never, real_child] });
        expect(flattenAllNotes(root).map(n => n.seq)).toEqual([0, 5]);
    });
});

describe('note manual expansion', () => {
    const note = { seq: 1, stable_id: 'doc:a' } as NoteProps;

    it('reads a note as expanded only when its own stable_id is in the view list', () => {
        expect(isNoteManuallyExpanded({ ...note, display_options: { view_expanded_ids: ['doc:a'] } })).toBe(true);
        expect(isNoteManuallyExpanded({ ...note, display_options: { view_expanded_ids: ['doc:b'] } })).toBe(false);
        expect(isNoteManuallyExpanded({ ...note, stable_id: undefined, display_options: { view_expanded_ids: ['doc:a'] } })).toBe(false);
    });

    it('dispatches expand and collapse to the view on the note stable_id, and nothing for a note without one', () => {
        const setNoteExpanded = jest.fn();
        dispatchNoteExpanded({ ...note, handlers: { setNoteExpanded } }, true);
        dispatchNoteExpanded({ ...note, handlers: { setNoteExpanded } }, false);
        dispatchNoteExpanded({ ...note, stable_id: undefined, handlers: { setNoteExpanded } }, true);
        expect(setNoteExpanded.mock.calls).toEqual([['doc:a', true], ['doc:a', false]]);
    });
});

describe('arraysEqual', () => {

    it('treats two undefineds as equal', () => {
        expect(arraysEqual(undefined, undefined)).toBe(true);
    });

    it('returns false when only one side is undefined', () => {
        expect(arraysEqual([1, 2], undefined)).toBe(false);
        expect(arraysEqual(undefined, [1, 2])).toBe(false);
    });

    it('treats two empty arrays as equal', () => {
        expect(arraysEqual([], [])).toBe(true);
    });

    it('compares equal number arrays element-wise', () => {
        expect(arraysEqual([1, 2, 3], [1, 2, 3])).toBe(true);
    });

    it('compares equal string arrays element-wise', () => {
        expect(arraysEqual(['a', 'b'], ['a', 'b'])).toBe(true);
    });

    it('short-circuits on same reference', () => {
        const a = [1, 2, 3];
        expect(arraysEqual(a, a)).toBe(true);
    });

    it('returns false for different lengths', () => {
        expect(arraysEqual([1, 2], [1, 2, 3])).toBe(false);
        expect(arraysEqual([1, 2, 3], [1, 2])).toBe(false);
    });

    it('returns false when number elements differ', () => {
        expect(arraysEqual([1, 2, 3], [1, 2, 4])).toBe(false);
    });

    it('returns false when string elements differ', () => {
        expect(arraysEqual(['a', 'b'], ['a', 'c'])).toBe(false);
    });

    it('is order-sensitive', () => {
        expect(arraysEqual([1, 2, 3], [3, 2, 1])).toBe(false);
    });
});

describe('mergeSavedGroupDisplay', () => {

    it('falls through to the natural order, every group shown, when nothing is saved', () => {
        expect(mergeSavedGroupDisplay(undefined, ['doing', 'done'])).toEqual([{ value: 'doing', shown: true }, { value: 'done', shown: true }]);
        expect(mergeSavedGroupDisplay([], ['doing', 'done'])).toEqual([{ value: 'doing', shown: true }, { value: 'done', shown: true }]);
    });

    it('leads with the saved entries and appends a group the saved display never named, shown', () => {
        const saved = [{ value: 'done', shown: false }, { value: 'doing', shown: true }];
        expect(mergeSavedGroupDisplay(saved, ['doing', 'done', 'untagged']))
            .toEqual([{ value: 'done', shown: false }, { value: 'doing', shown: true }, { value: 'untagged', shown: true }]);
    });

    it('drops a saved entry for a value no note currently uses, listing present groups only', () => {
        const saved = [{ value: 'done', shown: true }, { value: 'blocked', shown: false }];
        expect(mergeSavedGroupDisplay(saved, ['done', 'untagged']))
            .toEqual([{ value: 'done', shown: true }, { value: 'untagged', shown: true }]);
    });

    it('lists a dropped entry again, in its stored position and shown state, once a note carries the value again', () => {
        const saved = [{ value: 'done', shown: true }, { value: 'blocked', shown: false }];
        expect(mergeSavedGroupDisplay(saved, ['blocked', 'done', 'untagged']))
            .toEqual([{ value: 'done', shown: true }, { value: 'blocked', shown: false }, { value: 'untagged', shown: true }]);
    });

    it('with no live axis to filter against (an empty natural), lists every saved entry unfiltered', () => {
        const saved = [{ value: 'done', shown: true }, { value: 'blocked', shown: false }];
        expect(mergeSavedGroupDisplay(saved, [])).toEqual(saved);
    });
});

describe('splitGroupDisplayByPresence', () => {

    it('splits entries into those naming a value in natural and those that do not', () => {
        const entries = [{ value: 'done', shown: true }, { value: 'blocked', shown: false }, { value: 'doing', shown: true }];
        expect(splitGroupDisplayByPresence(entries, ['done', 'doing', 'untagged'])).toEqual({
            present: [{ value: 'done', shown: true }, { value: 'doing', shown: true }],
            absent: [{ value: 'blocked', shown: false }],
        });
    });

    it('treats every entry as present when natural is empty (no live axis to filter against)', () => {
        const entries = [{ value: 'done', shown: true }, { value: 'blocked', shown: false }];
        expect(splitGroupDisplayByPresence(entries, [])).toEqual({ present: entries, absent: [] });
    });
});

describe('recombineGroupDisplay', () => {

    it('appends the absent tail after the edited present entries, in the order each list already holds', () => {
        const edited_present = [{ value: 'done', shown: false }, { value: 'doing', shown: true }];
        const absent = [{ value: 'blocked', shown: false }, { value: 'archived', shown: true }];
        expect(recombineGroupDisplay(edited_present, absent)).toEqual([...edited_present, ...absent]);
    });
});

describe('groupDisplayForAxis', () => {

    const STORED = [
        { value: 'untagged', shown: false },
        { value: 'doing', shown: true },
        { value: 'calfam', shown: true, axis: 'nt_first_level_folder' },
        { value: 'untagged', shown: true, axis: 'nt_first_level_folder' },
    ];

    it('reads an entry with no axis as a status entry, so an older list and the default stay the status display', () => {
        expect(groupDisplayForAxis(STORED, 'status')).toEqual([{ value: 'untagged', shown: false }, { value: 'doing', shown: true }]);
    });

    it('gives another axis only the entries written under it, with its own shown flags', () => {
        expect(groupDisplayForAxis(STORED, 'nt_first_level_folder').map(entry => [entry.value, entry.shown]))
            .toEqual([['calfam', true], ['untagged', true]]);
    });

    it('returns nothing for an axis with no stored entries, or no list at all', () => {
        expect(groupDisplayForAxis(STORED, 'priority')).toEqual([]);
        expect(groupDisplayForAxis(undefined, 'status')).toEqual([]);
    });
});

describe('replaceGroupDisplayForAxis', () => {

    it('replaces one axis\'s entries, tags them with that axis, and keeps every other axis\'s entries', () => {
        const stored = [{ value: 'doing', shown: true }, { value: 'calfam', shown: true, axis: 'nt_first_level_folder' }];
        expect(replaceGroupDisplayForAxis(stored, 'nt_first_level_folder', [{ value: 'calfam', shown: false }]))
            .toEqual([{ value: 'calfam', shown: false, axis: 'nt_first_level_folder' }, { value: 'doing', shown: true }]);
    });

    it('writes status entries without an axis, so the status display keeps the default\'s shape', () => {
        const stored = [{ value: 'calfam', shown: true, axis: 'nt_first_level_folder' }];
        expect(replaceGroupDisplayForAxis(stored, 'status', [{ value: 'done', shown: false, axis: 'status' }]))
            .toEqual([{ value: 'done', shown: false }, { value: 'calfam', shown: true, axis: 'nt_first_level_folder' }]);
    });
});

describe('toggleShownInDisplay', () => {

    it('flips the named group\'s shown flag and leaves the rest untouched', () => {
        const entries = [{ value: 'doing', shown: true }, { value: 'done', shown: true }];
        expect(toggleShownInDisplay(entries, 'done')).toEqual([{ value: 'doing', shown: true }, { value: 'done', shown: false }]);
    });

    it('flips false back to true', () => {
        const entries = [{ value: 'doing', shown: false }];
        expect(toggleShownInDisplay(entries, 'doing')).toEqual([{ value: 'doing', shown: true }]);
    });

    it('leaves the list unchanged when the named group is absent', () => {
        const entries = [{ value: 'doing', shown: true }];
        expect(toggleShownInDisplay(entries, 'done')).toEqual(entries);
    });
});


describe('moveInOrder', () => {

    it('moves an entry later, closing the gap it left', () => {
        expect(moveInOrder(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    });

    it('moves an entry earlier', () => {
        expect(moveInOrder(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    });

    it('returns the same array identity when the move is a no-op, so a caller can skip the write', () => {
        const order = ['a', 'b', 'c'];
        expect(moveInOrder(order, 1, 1)).toBe(order);
    });

    it('returns the order untouched for an index outside the list', () => {
        const order = ['a', 'b', 'c'];
        expect(moveInOrder(order, -1, 1)).toBe(order);
        expect(moveInOrder(order, 0, 3)).toBe(order);
    });
});


describe('deriveNaturalColumnOrder', () => {

    function makeStatusNote(seq: number, status: string | undefined): NoteProps {
        const note: NoteProps = {
            seq, level: 1, children_body: [], children: [],
            position: { start: { offset: 0, line: 1 }, end: { offset: 10, line: 1 } },
            headline_raw: '', body_raw: '',
        };
        if (status !== undefined) {
            note.linetags = { status: { key: 'status', key_offset: 0, value: status, value_offset: 0, linktext_offset: 0, note_seq: seq } };
        }
        return note;
    }

    it('returns just [untagged] for an empty notes list', () => {
        expect(deriveNaturalColumnOrder([])).toEqual(['untagged']);
    });

    it('handles undefined input as empty', () => {
        expect(deriveNaturalColumnOrder(undefined as unknown as NoteProps[])).toEqual(['untagged']);
    });

    it('returns alphabetical status values with untagged appended', () => {
        const notes = [
            makeStatusNote(1, 'doing'),
            makeStatusNote(2, 'backlog'),
            makeStatusNote(3, 'done'),
        ];
        expect(deriveNaturalColumnOrder(notes)).toEqual(['backlog', 'doing', 'done', 'untagged']);
    });

    it('deduplicates repeated status values', () => {
        const notes = [
            makeStatusNote(1, 'doing'),
            makeStatusNote(2, 'doing'),
            makeStatusNote(3, 'done'),
            makeStatusNote(4, 'doing'),
        ];
        expect(deriveNaturalColumnOrder(notes)).toEqual(['doing', 'done', 'untagged']);
    });

    it('treats notes with no status linetag as belonging to untagged (not synthesised into the status list)', () => {
        const notes = [
            makeStatusNote(1, 'doing'),
            makeStatusNote(2, undefined),
        ];
        expect(deriveNaturalColumnOrder(notes)).toEqual(['doing', 'untagged']);
    });

    it('places untagged last even when a real status sorts after it alphabetically', () => {
        // 'untagged' alphabetically sorts before 'z*' but the rule pins it last regardless
        const notes = [
            makeStatusNote(1, 'zeta'),
            makeStatusNote(2, 'alpha'),
        ];
        expect(deriveNaturalColumnOrder(notes)).toEqual(['alpha', 'zeta', 'untagged']);
    });
});

function makeStoryNote(overrides: Partial<NoteProps> = {}): NoteProps {
    return {
        seq: 1,
        level: 3,
        type: 'heading',
        depth: 3,
        children_body: [],
        position: {
            start: { offset: 0, line: 1 },
            end: { offset: 10, line: 1 },
            end_body: { offset: 50, line: 5 },
        },
        children: [],
        headline_raw: '### Test',
        body_raw: 'body text',
        ...overrides,
    };
}

function idLinetag(value: string): { [key: string]: LineTag } {
    return {
        id: {
            key: 'id',
            key_offset: 0,
            value,
            value_offset: 0,
            linktext_offset: 0,
            note_seq: 0,
        },
    };
}

function originFor(doc_path: string, relative_path: string | undefined, line: number): NoteOrigin {
    return {
        doc_id: doc_path,
        doc_path,
        relative_path,
        source_position: {
            start: { offset: 0, line },
            end: { offset: 10, line },
        },
    };
}

describe('findStableIdCollisions', () => {
    it('groups two notes with the same headline in the same file', () => {
        const a = makeStoryNote({ seq: 1, headline_raw: '### Login flow' });
        const b = makeStoryNote({ seq: 2, headline_raw: '### Login flow' });
        const collisions = findStableIdCollisions([a, b]);
        expect(collisions).toHaveLength(1);
        expect(collisions[0].slug).toBe('login-flow');
        expect(collisions[0].notes).toEqual([a, b]);
    });

    it('returns empty when all headlines are unique', () => {
        const a = makeStoryNote({ seq: 1, headline_raw: '### Alpha' });
        const b = makeStoryNote({ seq: 2, headline_raw: '### Beta' });
        expect(findStableIdCollisions([a, b])).toEqual([]);
    });

    it('groups the same headline across two different files', () => {
        const a = makeStoryNote({ seq: 1, headline_raw: '### Setup', origin: originFor('one.md', 'one.md', 3) });
        const b = makeStoryNote({ seq: 2, headline_raw: '### Setup', origin: originFor('two.md', 'two.md', 7) });
        const collisions = findStableIdCollisions([a, b]);
        expect(collisions).toHaveLength(1);
        expect(collisions[0].slug).toBe('setup');
        expect(collisions[0].notes).toEqual([a, b]);
    });

    it('groups two notes carrying the same explicit id linetag', () => {
        const a = makeStoryNote({ seq: 1, headline_raw: '### One title', linetags: idLinetag('foo') });
        const b = makeStoryNote({ seq: 2, headline_raw: '### Another title', linetags: idLinetag('foo') });
        const collisions = findStableIdCollisions([a, b]);
        expect(collisions).toHaveLength(1);
        expect(collisions[0].slug).toBe('foo');
        expect(collisions[0].notes).toEqual([a, b]);
    });

    it('groups an explicit id against a sibling whose headline derives the same slug', () => {
        const explicit = makeStoryNote({ seq: 1, headline_raw: '### Anything', linetags: idLinetag('shared-thing') });
        const derived = makeStoryNote({ seq: 2, headline_raw: '### Shared thing' });
        const collisions = findStableIdCollisions([explicit, derived]);
        expect(collisions).toHaveLength(1);
        expect(collisions[0].slug).toBe('shared-thing');
        expect(collisions[0].notes).toEqual([explicit, derived]);
    });

    it('excludes the synthetic root and non-heading notes', () => {
        const root = makeStoryNote({ seq: 0, level: 0, type: 'root', headline_raw: '' });
        const list_item = makeStoryNote({ seq: 1, type: 'listItem', headline_raw: 'Repeated body', depth: undefined });
        const list_item_dup = makeStoryNote({ seq: 2, type: 'listItem', headline_raw: 'Repeated body', depth: undefined });
        expect(findStableIdCollisions([root, list_item, list_item_dup])).toEqual([]);
    });

    it('excludes agent virtual notes even when several sessions share one self-description', () => {
        // seq stamped past the highest parsed seq, matching what admitVirtualNotes would assign
        const a = { ...makeVirtualNote({ namespace: 'agent', key: 'repo-a/session-1', headline: 'grok in active_development' }), seq: 1 };
        const b = { ...makeVirtualNote({ namespace: 'agent', key: 'repo-b/session-2', headline: 'grok in active_development' }), seq: 2 };
        expect(findStableIdCollisions([a, b])).toEqual([]);
    });

    it('orders groups by first-occurrence seq; notes within a group fall back to seq when source lines tie', () => {
        const later_a = makeStoryNote({ seq: 10, headline_raw: '### Later' });
        const earlier_b = makeStoryNote({ seq: 2, headline_raw: '### Earlier' });
        const earlier_a = makeStoryNote({ seq: 1, headline_raw: '### Earlier' });
        const later_b = makeStoryNote({ seq: 5, headline_raw: '### Later' });
        const collisions = findStableIdCollisions([later_a, earlier_b, earlier_a, later_b]);
        expect(collisions.map(c => c.slug)).toEqual(['earlier', 'later']);
        expect(collisions[0].notes).toEqual([earlier_a, earlier_b]);
        expect(collisions[1].notes).toEqual([later_b, later_a]);
    });

    it('orders notes within a group by source line even when merged seq diverges', () => {
        // folder-mode: a has the earlier merged seq but sits lower in its source file; b is later seq but higher in the file
        const a_lower = makeStoryNote({ seq: 1, headline_raw: '### Dup', origin: originFor('f.md', 'f.md', 50) });
        const b_higher = makeStoryNote({ seq: 2, headline_raw: '### Dup', origin: originFor('f.md', 'f.md', 10) });
        const collisions = findStableIdCollisions([a_lower, b_higher]);
        expect(collisions).toHaveLength(1);
        // ascending source line → line 10 (b) before line 50 (a), regardless of seq
        expect(collisions[0].notes).toEqual([b_higher, a_lower]);
    });
});

describe('collisionNoteLocation', () => {
    it('uses folder-mode source_position line and relative_path when origin present', () => {
        const note = makeStoryNote({ headline_raw: '### Build [](?id=build)', origin: originFor('proj/done.md', 'proj/done.md', 42) });
        expect(collisionNoteLocation(note)).toEqual({
            headline: 'Build',
            relative_path: 'proj/done.md',
            line: 42,
        });
    });

    it('falls back to position line and empty path in single-file mode', () => {
        const note = makeStoryNote({
            headline_raw: '### Single file note',
            position: { start: { offset: 0, line: 9 }, end: { offset: 10, line: 9 } },
        });
        expect(collisionNoteLocation(note)).toEqual({
            headline: 'Single file note',
            relative_path: '',
            line: 9,
        });
    });
});

describe('hasVisibleCard', () => {
    function statusNote(value: string): NoteProps {
        return makeNote({
            linetags: { 'status': { key: 'status', value, note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 } },
        });
    }

    it('returns false for an empty note list, grouped or not', () => {
        expect(hasVisibleCard([], true, 'status', undefined)).toBe(false);
        expect(hasVisibleCard([], false, 'status', undefined)).toBe(false);
    });

    it('counts any note as visible in a non-grouped (document) view', () => {
        expect(hasVisibleCard([statusNote('doing')], false, 'status', [{ value: 'doing', shown: false }])).toBe(true);
    });

    it('counts a note as visible in a grouped view when nothing is hidden', () => {
        expect(hasVisibleCard([statusNote('doing')], true, 'status', undefined)).toBe(true);
        expect(hasVisibleCard([statusNote('doing')], true, 'status', [])).toBe(true);
    });

    it('does not count a note whose only group the group-display hides', () => {
        const hidden = [{ value: 'doing', shown: false }];
        expect(hasVisibleCard([statusNote('doing')], true, 'status', hidden)).toBe(false);
    });

    it('counts a note once any note sits in a group the group-display does not hide', () => {
        const hidden = [{ value: 'doing', shown: false }];
        expect(hasVisibleCard([statusNote('doing'), statusNote('done')], true, 'status', hidden)).toBe(true);
    });

    it('reads only the entries belonging to the live axis, ignoring another axis\'s hidden groups', () => {
        const other_axis_hidden = [{ value: 'doing', shown: false, axis: 'nt_first_level_folder' }];
        expect(hasVisibleCard([statusNote('doing')], true, 'status', other_axis_hidden)).toBe(true);
    });
});

describe('titleEndOffset', () => {
    it('ends a plain title at the end of the headline line', () => {
        const note = makeNote({ headline_raw: '### Alpha story', position: { start: { offset: 100, line: 5 }, end: { offset: 115, line: 5 } } });
        expect(titleEndOffset(note)).toBe(115);
    });

    it('trims trailing spaces from the title', () => {
        const note = makeNote({ headline_raw: '### Alpha story   ', position: { start: { offset: 0, line: 1 }, end: { offset: 18, line: 1 } } });
        expect(titleEndOffset(note)).toBe(15);
    });

    it('ends a title before its linetags, with the space before them trimmed', () => {
        const headline_raw = '### Alpha story [](?id=alpha&status=doing)';
        const note = makeNote({ headline_raw, linetags_from: 100 + '### Alpha story '.length, position: { start: { offset: 100, line: 5 }, end: { offset: 100 + headline_raw.length, line: 5 } } });
        expect(titleEndOffset(note)).toBe(100 + '### Alpha story'.length);
    });

    it('answers in the source file\'s coordinates in a folder view, not the merged tree\'s', () => {
        const origin: NoteOrigin = { doc_id: 'd', doc_path: '/ws/a.md', source_position: { start: { offset: 40, line: 3 }, end: { offset: 55, line: 3 } } };
        const note = makeNote({ headline_raw: '### Alpha story', origin, position: { start: { offset: 9000, line: 300 }, end: { offset: 9015, line: 300 } } });
        expect(titleEndOffset(note)).toBe(55);
    });

    it('keeps an ordinary link in the title and ends it before the linetags', () => {
        const headline_raw = '### Read [guide](guide.md) first [](?id=a)';
        const linetags_from = 100 + '### Read [guide](guide.md) first '.length;
        const note = makeNote({ headline_raw, linetags_from, position: { start: { offset: 100, line: 5 }, end: { offset: 100 + headline_raw.length, line: 5 } } });
        expect(titleEndOffset(note)).toBe(100 + '### Read [guide](guide.md) first'.length);
    });

    it('ends a title that is only linetags at its start', () => {
        const note = makeNote({ headline_raw: '[](?id=a)', linetags_from: 7, position: { start: { offset: 7, line: 1 }, end: { offset: 16, line: 1 } } });
        expect(titleEndOffset(note)).toBe(7);
    });
});

describe('isInnermostHighlighted', () => {
    const outer = makeNote({ seq: 1, focused: true });
    it('is false for a note that is neither focused nor selected', () => {
        expect(isInnermostHighlighted(makeNote({ seq: 4 }))).toBe(false);
    });

    it('is true for the last note of the focused chain, and false for an outer one', () => {
        const display_options = { id: 'v', cropped_focused_seqs: [1, 2] };
        expect(isInnermostHighlighted({ ...outer, display_options })).toBe(false);
        expect(isInnermostHighlighted(makeNote({ seq: 2, focused: true, display_options }))).toBe(true);
    });

    it('reads the cropped chain, so a story stays the target while the caret is in a child below it', () => {
        expect(isInnermostHighlighted(makeNote({ seq: 1, focused: true, display_options: { id: 'v', focused_seqs: [1, 2, 3], cropped_focused_seqs: [1] } }))).toBe(true);
    });

    it('is true for a selected note unless a selected note inside it is also drawn', () => {
        const child = makeNote({ seq: 2, selected: true, parent_notes: [makeNote({ seq: 1 })] });
        const display_options = { id: 'v', cropped_selected_seqs: [1, 2], selected_notes: [makeNote({ seq: 1 }), child] };
        expect(isInnermostHighlighted(makeNote({ seq: 1, selected: true, display_options }))).toBe(false);
        expect(isInnermostHighlighted({ ...child, display_options })).toBe(true);
        expect(isInnermostHighlighted(makeNote({ seq: 1, selected: true, display_options: { id: 'v', cropped_selected_seqs: [1], selected_notes: [makeNote({ seq: 1 })] } }))).toBe(true);
    });
});

describe('cardIsDraggable', () => {
    it('is true for a story card and false for a virtual session card', () => {
        expect(cardIsDraggable(makeNote())).toBe(true);
        expect(cardIsDraggable(makeVirtualNote({ namespace: 'agent', key: 'k', headline: 'session' }))).toBe(false);
    });
});
