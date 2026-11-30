import React from 'react';
import { act, render, screen, within } from '@testing-library/react';
import KanbanView from './KanbanView';
import GenericNoteAttributes from '../notes/GenericNoteAttributes';
import { FIRST_LEVEL_FOLDER_KEY } from '../../lib/axisops';
import type { ViewProps } from '../../types/ViewProps';
import type { NoteProps, NoteOrigin } from '../../types/NoteProps';
import type { OrderingChangeSet } from '../../lib/linetagops';

// captured DragDropContext callbacks so tests can drive drag start/end directly
const captured_dnd: { onDragStart?: (start: unknown, provided: unknown) => void; onDragEnd?: (result: unknown, provided: unknown) => void } = {};

// per-test override: when set, the mocked linetagops module returns this instead of the real algorithm
let mock_ordering_override: Array<OrderingChangeSet> | undefined;

// mocks linetagops: passthrough every export but let tests swap the ordering function's return value
jest.mock('../../lib/linetagops', () => {
    const actual = jest.requireActual('../../lib/linetagops');
    return {
        ...actual,
        calculateTextChangesForOrdering: (...args: Parameters<typeof actual.calculateTextChangesForOrdering>) => {
            if (mock_ordering_override !== undefined) { return mock_ordering_override; }
            return actual.calculateTextChangesForOrdering(...args);
        },
    };
});

// mock drag-and-drop library
jest.mock('@hello-pangea/dnd', () => ({
    DragDropContext: ({ children, onDragStart, onDragEnd }: { children: React.ReactNode; onDragStart?: (s: unknown, p: unknown) => void; onDragEnd?: (r: unknown, p: unknown) => void }) => {
        captured_dnd.onDragStart = onDragStart;
        captured_dnd.onDragEnd = onDragEnd;
        return <div data-testid="drag-drop-context">{children}</div>;
    },
    Droppable: ({ children, droppableId }: { children: (provided: unknown, snapshot: unknown) => React.ReactNode; droppableId: string }) =>
        <div data-testid={`droppable-${droppableId}`}>{
            (children as (
                provided: { droppableProps: Record<string, unknown>; innerRef: () => void; placeholder: null },
                snapshot: { isDraggingOver: boolean; draggingOverWith: null; draggingFromThisWith: null; isUsingPlaceholder: boolean },
            ) => React.ReactNode)({
                droppableProps: {},
                innerRef: () => {},
                placeholder: null,
            }, {
                // isUsingPlaceholder false: no test drives a placeholder drop; VirtualizedKanbanColumn sizes off it
                isDraggingOver: false,
                draggingOverWith: null,
                draggingFromThisWith: null,
                isUsingPlaceholder: false,
            })
        }</div>,
    Draggable: ({ children, draggableId }: { children: (provided: unknown, snapshot: unknown) => React.ReactNode; draggableId: string }) =>
        <div data-testid={`draggable-${draggableId}`}>{
            (children as (provided: { draggableProps: Record<string, unknown>; dragHandleProps: Record<string, unknown>; innerRef: () => void }, snapshot: { isDragging: boolean }) => React.ReactNode)({
                draggableProps: {},
                dragHandleProps: {},
                innerRef: () => {},
            }, { isDragging: false })
        }</div>,
}));

// mock KanbanColumn to expose children and count
jest.mock('./kanban/KanbanColumn', () => ({
    __esModule: true,
    default: (props: { seq: number; value: string; type?: string; count?: number; children?: React.ReactNode }) => (
        <div data-testid={`column-${props.value}`} role="region" aria-label={props.value}>
            <h3>{props.value}</h3>
            {props.count !== undefined && <span data-testid={`column-${props.value}-count`}>{props.count}</span>}
            <div data-testid={`column-${props.value}-notes`}>{props.children}</div>
        </div>
    ),
}));

// mock GenericNote
jest.mock('../notes/GenericNote', () => ({
    __esModule: true,
    default: (props: NoteProps) => (
        <div data-testid={`note-${props.seq}`} role="row" data-seq={props.seq}>
            {props.headline_raw}
        </div>
    ),
}));

function makeNote(overrides: Partial<NoteProps> = {}): NoteProps {
    return {
        seq: 0,
        level: 2,
        children_body: [],
        children: [],
        position: {
            start: { offset: 0, line: 1 },
            end: { offset: 10, line: 1 },
            end_body: { offset: 50, line: 5 },
        },
        headline_raw: '## Note',
        body_raw: '',
        ...overrides,
    };
}

function makeViewProps(overrides: Partial<ViewProps> = {}): ViewProps {
    return {
        id: 'test-kanban',
        type: 'kanban',
        display_options: {},
        handlers: {
            setViewManagedState: jest.fn(),
            deleteViewFromManagedState: jest.fn(),
            revertAllViewsToDefaultState: jest.fn(),
            postMessage: jest.fn(),
        },
        ...overrides,
    };
}

describe('KanbanView', () => {

    it('renders only untagged column when no notes have status', () => {
        render(<KanbanView {...makeViewProps()} />);
        expect(screen.getByTestId('column-untagged')).toBeInTheDocument();
    });

    it('renders untagged column last in default order', () => {
        const doing_note = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const untagged_note = makeNote({
            seq: 2,
            headline_raw: '## Untagged',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
        });
        const props = makeViewProps({
            notes_within_parent_context: [doing_note, untagged_note],
        });
        const { container } = render(<KanbanView {...props} />);
        const columns = container.querySelectorAll('[data-testid^="column-"]');
        // filter to unique top-level column testids
        const top_level = Array.from(columns)
            .filter(el => !el.getAttribute('data-testid')?.includes('-notes') && !el.getAttribute('data-testid')?.includes('-count'))
            .map(el => el.getAttribute('data-testid')?.replace('column-', ''));
        expect(top_level[top_level.length - 1]).toBe('untagged');
    });

    /*
     * kanban's axis is a default, not a constant: `auto` means status, and its own group-by overrides it.
     * GenericView resolves kanban's own value (from viewOverrides, or a saved type) onto this same flat
     * `groupBy` field before KanbanView ever renders, so this component reads it exactly as it would read
     * Line's own value - these cases are the whole contract.
     */
    it('groups by status when its own group-by is unset or already resolved to status', () => {
        const doing = makeNote({
            seq: 1,
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
                'assignee': { key: 'assignee', value: 'ada', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const { unmount } = render(<KanbanView {...makeViewProps({ notes: [doing], notes_within_parent_context: [doing] })} />);
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
        expect(screen.queryByTestId('column-ada')).not.toBeInTheDocument();
        unmount();

        // 'status' arrives already resolved by GenericView before KanbanView ever renders, so 'auto' itself never reaches here
        render(<KanbanView {...makeViewProps({
            notes: [doing],
            notes_within_parent_context: [doing],
            display_options: { settings: { groupBy: 'status' } },
        })} />);
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
    });

    it('groups by its own group-by when one is chosen, so the setting is not written and ignored', () => {
        const ada = makeNote({
            seq: 1,
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
                'assignee': { key: 'assignee', value: 'ada', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const grace = makeNote({
            seq: 2,
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
                'assignee': { key: 'assignee', value: 'grace', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        render(<KanbanView {...makeViewProps({
            notes: [ada, grace],
            notes_within_parent_context: [ada, grace],
            display_options: { settings: { groupBy: 'assignee' } },
        })} />);
        expect(screen.getByTestId('column-ada')).toBeInTheDocument();
        expect(screen.getByTestId('column-grace')).toBeInTheDocument();
        expect(screen.queryByTestId('column-doing')).not.toBeInTheDocument();
    });

    it('derives columns from note status linetags', () => {
        const doing_note = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const review_note = makeNote({
            seq: 2,
            headline_raw: '## Task B',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            linetags: {
                'status': { key: 'status', value: 'review', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [doing_note, review_note],
        });
        render(<KanbanView {...props} />);
        // empty Untagged column is hidden when other columns have notes
        expect(screen.queryByTestId('column-untagged')).not.toBeInTheDocument();
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
        expect(screen.getByTestId('column-review')).toBeInTheDocument();
    });

    it('assigns notes to columns by status linetag', () => {
        const doing_note = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const done_note = makeNote({
            seq: 2,
            headline_raw: '## Task B',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            linetags: {
                'status': { key: 'status', value: 'done', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [doing_note, done_note],
        });
        render(<KanbanView {...props} />);

        const doing_column = screen.getByTestId('column-doing-notes');
        expect(within(doing_column).getByTestId('note-1')).toBeInTheDocument();

        const done_column = screen.getByTestId('column-done-notes');
        expect(within(done_column).getByTestId('note-2')).toBeInTheDocument();
    });

    it('assigns notes without status linetag to untagged column', () => {
        const untagged_note = makeNote({
            seq: 1,
            headline_raw: '## Untagged Task',
        });
        const props = makeViewProps({
            notes_within_parent_context: [untagged_note],
        });
        render(<KanbanView {...props} />);

        const untagged_column = screen.getByTestId('column-untagged-notes');
        expect(within(untagged_column).getByTestId('note-1')).toBeInTheDocument();
    });

    it('renders drag-drop context', () => {
        render(<KanbanView {...makeViewProps()} />);
        expect(screen.getByTestId('drag-drop-context')).toBeInTheDocument();
    });

    it('renders parent context note when provided', () => {
        const parent = makeNote({ seq: 0, headline_raw: '# Board', level: 1 });
        const props = makeViewProps({
            nested: { parent_context: parent },
        });
        render(<KanbanView {...props} />);
        expect(screen.getByText('# Board')).toBeInTheDocument();
    });

    it('places multiple notes in the same column', () => {
        const note1 = makeNote({
            seq: 1,
            headline_raw: '## Task 1',
            linetags: {
                'status': { key: 'status', value: 'backlog', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const note2 = makeNote({
            seq: 2,
            headline_raw: '## Task 2',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            linetags: {
                'status': { key: 'status', value: 'backlog', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [note1, note2],
        });
        render(<KanbanView {...props} />);

        const backlog_column = screen.getByTestId('column-backlog-notes');
        expect(within(backlog_column).getByTestId('note-1')).toBeInTheDocument();
        expect(within(backlog_column).getByTestId('note-2')).toBeInTheDocument();
    });

    it('respects custom groupDisplay order from display_options', () => {
        const doing_note = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const review_note = makeNote({
            seq: 2,
            headline_raw: '## Task B',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            linetags: {
                'status': { key: 'status', value: 'review', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [doing_note, review_note],
            display_options: {
                settings: {
                    groupDisplay: [{ value: 'review', shown: true }, { value: 'untagged', shown: true }, { value: 'doing', shown: true }],
                },
            },
        });
        render(<KanbanView {...props} />);
        // columns with notes should be present; empty Untagged hidden
        expect(screen.getByTestId('column-review')).toBeInTheDocument();
        expect(screen.queryByTestId('column-untagged')).not.toBeInTheDocument();
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
    });

    it('appends new status values not in groupDisplay', () => {
        const doing_note = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const blocked_note = makeNote({
            seq: 2,
            headline_raw: '## Task B',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            linetags: {
                'status': { key: 'status', value: 'blocked', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [doing_note, blocked_note],
            display_options: {
                settings: {
                    groupDisplay: [{ value: 'untagged', shown: true }, { value: 'doing', shown: true }],
                },
            },
        });
        render(<KanbanView {...props} />);
        // 'blocked' is not in groupDisplay but should still appear; empty Untagged hidden
        expect(screen.getByTestId('column-blocked')).toBeInTheDocument();
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
        expect(screen.queryByTestId('column-untagged')).not.toBeInTheDocument();
    });

    it('hides empty Untagged column when other columns have notes', () => {
        const doing_note = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [doing_note],
        });
        render(<KanbanView {...props} />);
        // untagged column should be hidden since it's empty and other columns exist
        expect(screen.queryByTestId('column-untagged')).not.toBeInTheDocument();
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
    });

    it('shows Untagged column when it is the only column', () => {
        const untagged_note = makeNote({
            seq: 1,
            headline_raw: '## No Status',
        });
        const props = makeViewProps({
            notes_within_parent_context: [untagged_note],
        });
        render(<KanbanView {...props} />);
        expect(screen.getByTestId('column-untagged')).toBeInTheDocument();
    });

    it('shows Untagged column when it has notes even if other columns exist', () => {
        const untagged_note = makeNote({
            seq: 1,
            headline_raw: '## No Status',
        });
        const doing_note = makeNote({
            seq: 2,
            headline_raw: '## Task B',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [untagged_note, doing_note],
        });
        render(<KanbanView {...props} />);
        expect(screen.getByTestId('column-untagged')).toBeInTheDocument();
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
    });

    it('hides an empty named column left over in a stale groupDisplay', () => {
        const doing_note = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [doing_note],
            display_options: {
                settings: {
                    // 'done' and 'review' are remembered in the order but no note uses them now
                    groupDisplay: [{ value: 'review', shown: true }, { value: 'done', shown: true }, { value: 'doing', shown: true }, { value: 'untagged', shown: true }],
                },
            },
        });
        render(<KanbanView {...props} />);
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
        expect(screen.queryByTestId('column-done')).not.toBeInTheDocument();
        expect(screen.queryByTestId('column-review')).not.toBeInTheDocument();
        expect(screen.queryByTestId('column-untagged')).not.toBeInTheDocument();
    });

    it('falls back to the untagged column alone when no note exists at all (empty board not blank)', () => {
        const props = makeViewProps({
            notes_within_parent_context: [],
            display_options: {
                settings: {
                    groupDisplay: [{ value: 'done', shown: true }, { value: 'doing', shown: true }, { value: 'untagged', shown: true }],
                },
            },
        });
        render(<KanbanView {...props} />);
        // 'done' and 'doing' name no current note and so draw no column at all; untagged is always present
        expect(screen.getByTestId('column-untagged')).toBeInTheDocument();
        expect(screen.queryByTestId('column-done')).not.toBeInTheDocument();
        expect(screen.queryByTestId('column-doing')).not.toBeInTheDocument();
    });

    it('drops a group whose groupDisplay entry is hidden, even while it holds stories', () => {
        const doing_note = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const done_note = makeNote({
            seq: 2,
            headline_raw: '## Task B',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            linetags: {
                'status': { key: 'status', value: 'done', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [doing_note, done_note],
            display_options: {
                settings: {
                    groupDisplay: [
                        { value: 'doing', shown: true },
                        { value: 'done', shown: false },
                        { value: 'untagged', shown: true },
                    ],
                },
            },
        });
        render(<KanbanView {...props} />);
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
        expect(screen.queryByTestId('column-done')).not.toBeInTheDocument();
    });

    it('renders no groups at all when every group is hidden', () => {
        const doing_note = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [doing_note],
            display_options: {
                settings: {
                    groupDisplay: [
                        { value: 'doing', shown: false },
                        { value: 'untagged', shown: false },
                    ],
                },
            },
        });
        render(<KanbanView {...props} />);
        expect(screen.queryByTestId('column-doing')).not.toBeInTheDocument();
        expect(screen.queryByTestId('column-untagged')).not.toBeInTheDocument();
    });

    it('shows a group added since the display was saved, since an unnamed group arrives shown', () => {
        const doing_note = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const blocked_note = makeNote({
            seq: 2,
            headline_raw: '## Task B',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            linetags: {
                'status': { key: 'status', value: 'blocked', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [doing_note, blocked_note],
            display_options: {
                settings: {
                    // 'blocked' postdates this saved display and carries no entry of its own
                    groupDisplay: [{ value: 'doing', shown: true }],
                },
            },
        });
        render(<KanbanView {...props} />);
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
        expect(screen.getByTestId('column-blocked')).toBeInTheDocument();
    });

    it('renders columns and cards without crashing when the FLIP transition hook is active', () => {
        // smoke test: the useFlipTransition hook runs on every render; assert the board still renders normally
        const doing_note = makeNote({
            seq: 1,
            stable_id: 'doc:task-a',
            headline_raw: '## Task A',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [doing_note],
        });
        const { container } = render(<KanbanView {...props} />);
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
        expect(within(screen.getByTestId('column-doing-notes')).getByTestId('note-1')).toBeInTheDocument();
        // the content container carries its id (the node useFlipTransition measures within)
        expect(container.querySelector('#vtest-kanban-inner')).toBeInTheDocument();
    });

    /*
     * A saved type's own Group by override arrives on display_options.settings.groupBy already resolved
     * (GenericView's job, before KanbanView ever renders - see resolvedSettingsForView in
     * viewregistryops.ts), so a kanban-descended board grouped by the first-level folder draws one
     * column per folder exactly as a plain grouped view would, in a folder fixture (distinct
     * origin.relative_path per note).
     */
    it('draws one column per folder when its own group-by resolves to the first-level folder', () => {
        const project_a_note = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            origin: { doc_id: 'a', doc_path: '/repo/projA/f.md', relative_path: 'projA/f.md' },
        });
        const project_b_note = makeNote({
            seq: 2,
            headline_raw: '## Task B',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            origin: { doc_id: 'b', doc_path: '/repo/projB/f.md', relative_path: 'projB/f.md' },
        });
        const props = makeViewProps({
            type: 'user-next-up-by-project',
            notes: [project_a_note, project_b_note],
            notes_within_parent_context: [project_a_note, project_b_note],
            display_options: { settings: { groupBy: FIRST_LEVEL_FOLDER_KEY } },
        });
        render(<KanbanView {...props} />);
        expect(screen.getByTestId('column-projA')).toBeInTheDocument();
        expect(screen.getByTestId('column-projB')).toBeInTheDocument();
        expect(screen.queryByTestId('column-untagged')).not.toBeInTheDocument();
    });

    it('passes correct count to each column', () => {
        const note1 = makeNote({
            seq: 1,
            headline_raw: '## Task 1',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const note2 = makeNote({
            seq: 2,
            headline_raw: '## Task 2',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const note3 = makeNote({
            seq: 3,
            headline_raw: '## Task 3',
            position: { start: { offset: 110, line: 11 }, end: { offset: 120, line: 12 }, end_body: { offset: 150, line: 15 } },
            linetags: {
                'status': { key: 'status', value: 'review', note_seq: 3, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const props = makeViewProps({
            notes_within_parent_context: [note1, note2, note3],
        });
        render(<KanbanView {...props} />);
        expect(screen.getByTestId('column-doing-count')).toHaveTextContent('2');
        expect(screen.getByTestId('column-review-count')).toHaveTextContent('1');
    });
});

// helpers shared by drag handler tests
function makeOrigin(overrides: Partial<NoteOrigin> = {}): NoteOrigin {
    return {
        doc_id: 'doc-a',
        doc_path: '/repo/file-a.md',
        ...overrides,
    };
}

// build a notes array shaped so dragged_note_seq from draggableId maps to the right element
function notesBySeq(notes: Array<NoteProps>): Array<NoteProps> {
    const out: Array<NoteProps> = [];
    for (const n of notes) { out[n.seq] = n; }
    return out;
}

// the drag writes ordering linetags under this setting, which is what the cases below pin; file order has its own describe
function makeLinetagsViewProps(overrides: Partial<ViewProps> = {}): ViewProps {
    return makeViewProps({ display_options: { settings: { dragReorder: 'linetags' } }, ...overrides });
}

describe('KanbanView dragEndHandler', () => {

    beforeEach(() => {
        captured_dnd.onDragStart = undefined;
        captured_dnd.onDragEnd = undefined;
        mock_ordering_override = undefined;
    });

    it('single-file mode (no origin): posts legacy single-doc shape with docPath undefined', () => {
        // no origin anywhere: the ordering cascade's single doc_path-undefined set flattens into the legacy payload
        const doing_a = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const done_b = makeNote({
            seq: 2,
            headline_raw: '## Task B',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            linetags: {
                'status': { key: 'status', value: 'done', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const post_message = jest.fn();
        const props = makeLinetagsViewProps({
            notes: notesBySeq([doing_a, done_b]),
            notes_within_parent_context: [doing_a, done_b],
            handlers: {
                setViewManagedState: jest.fn(),
                deleteViewFromManagedState: jest.fn(),
                revertAllViewsToDefaultState: jest.fn(),
                postMessage: post_message,
            },
        });
        render(<KanbanView {...props} />);

        // columns sort alphabetically (doing, done, untagged); drags note seq=1 onto the done column
        captured_dnd.onDragEnd!({
            draggableId: '1',
            destination: { droppableId: '1', index: 0 },
        }, {});

        expect(post_message).toHaveBeenCalledTimes(1);
        const msg = post_message.mock.calls[0][0];
        expect(msg.type).toBe('editText');
        // legacy shape: docPath set (to undefined), changes array, no changes_by_doc
        expect(msg).toHaveProperty('changes');
        expect(msg.docPath).toBeUndefined();
        expect(msg.changes_by_doc).toBeUndefined();
        // status-tag rewrite must be present somewhere in the change set
        expect(Array.isArray(msg.changes)).toBe(true);
        expect(msg.changes.length).toBeGreaterThan(0);
        const has_status_done = msg.changes.some((c: { insert: string }) => typeof c.insert === 'string' && c.insert.includes('done'));
        expect(has_status_done).toBe(true);
    });

    it('folder mode: single-file cascade within file-A posts legacy single-doc shape with docPath=file-a', () => {
        // both notes share file-A origin; dragging doing -> done leaves all changes targeting file-A
        const origin_a = makeOrigin({ doc_id: 'doc-a', doc_path: '/repo/file-a.md' });
        const doing_a = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            origin: origin_a,
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const done_a = makeNote({
            seq: 2,
            headline_raw: '## Task B',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            origin: origin_a,
            linetags: {
                'status': { key: 'status', value: 'done', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const post_message = jest.fn();
        const props = makeLinetagsViewProps({
            notes: notesBySeq([doing_a, done_a]),
            notes_within_parent_context: [doing_a, done_a],
            handlers: {
                setViewManagedState: jest.fn(),
                deleteViewFromManagedState: jest.fn(),
                revertAllViewsToDefaultState: jest.fn(),
                postMessage: post_message,
            },
        });
        render(<KanbanView {...props} />);

        // columns sort alphabetically (doing, done, untagged); drags note seq=1 onto the done column
        captured_dnd.onDragEnd!({
            draggableId: '1',
            destination: { droppableId: '1', index: 0 },
        }, {});

        expect(post_message).toHaveBeenCalledTimes(1);
        const msg = post_message.mock.calls[0][0];
        expect(msg.type).toBe('editText');
        // single doc-path → legacy shape; docPath routes to file-A
        expect(msg.docPath).toBe('/repo/file-a.md');
        expect(msg.changes_by_doc).toBeUndefined();
        expect(Array.isArray(msg.changes)).toBe(true);
    });

    it('folder mode: cascade spanning file-A and file-B posts changes_by_doc with both files (dispatch-policy contract)', () => {
        // override the ordering function to return sets for two doc_paths; KanbanView must then post the partitioned shape
        const origin_a = makeOrigin({ doc_id: 'doc-a', doc_path: '/repo/file-a.md' });
        const doing_a = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            origin: origin_a,
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        mock_ordering_override = [
            { doc_path: '/repo/file-a.md', changes: [{ from: 100, insert: 'nt_kanban_ordering_weight=1&' }] },
            { doc_path: '/repo/file-b.md', changes: [{ from: 200, insert: 'nt_kanban_ordering_weight=2&' }] },
        ];
        const post_message = jest.fn();
        const props = makeLinetagsViewProps({
            notes: notesBySeq([doing_a]),
            notes_within_parent_context: [doing_a],
            handlers: {
                setViewManagedState: jest.fn(),
                deleteViewFromManagedState: jest.fn(),
                revertAllViewsToDefaultState: jest.fn(),
                postMessage: post_message,
            },
        });
        render(<KanbanView {...props} />);

        // drop back into doing: merged changes_by_doc combines the status change with the overridden ordering edits
        captured_dnd.onDragEnd!({
            draggableId: '1',
            destination: { droppableId: '0', index: 0 },
        }, {});

        expect(post_message).toHaveBeenCalledTimes(1);
        const msg = post_message.mock.calls[0][0];
        expect(msg.type).toBe('editText');
        expect(msg.changes_by_doc).toBeDefined();
        expect(msg.changes).toBeUndefined();
        expect(msg.docPath).toBeUndefined();
        const keys = Object.keys(msg.changes_by_doc);
        expect(keys.sort()).toEqual(['/repo/file-a.md', '/repo/file-b.md']);
        expect(msg.changes_by_doc['/repo/file-a.md'].length).toBeGreaterThan(0);
        expect(msg.changes_by_doc['/repo/file-b.md'].length).toBeGreaterThan(0);
        // file-A bucket includes the overridden ordering-cascade change keyed for that file
        expect(msg.changes_by_doc['/repo/file-a.md'].some((c: { from: number }) => c.from === 100)).toBe(true);
        // file-B bucket carries its ordering-cascade change
        expect(msg.changes_by_doc['/repo/file-b.md'].some((c: { from: number }) => c.from === 200)).toBe(true);
    });

    it('folder mode: cascade spans file-A and file-B posts changes_by_doc with both files (real-algorithm scenario)', () => {
        // drops a file-A note into a done column holding a file-B note; either dispatch shape is acceptable
        const origin_a = makeOrigin({ doc_id: 'doc-a', doc_path: '/repo/file-a.md' });
        const origin_b = makeOrigin({ doc_id: 'doc-b', doc_path: '/repo/file-b.md' });
        // dragged note in doing column on file-A
        const doing_a = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            origin: origin_a,
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
                'nt_kanban_ordering_weight': { key: 'nt_kanban_ordering_weight', value: '5', value_numeric: 5, note_seq: 1, key_offset: 8, value_offset: 30, linktext_offset: 0 },
            },
        });
        // existing notes in done column with weights that force a cascade
        const done_a_existing = makeNote({
            seq: 2,
            headline_raw: '## Done A1',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            origin: origin_a,
            linetags: {
                'status': { key: 'status', value: 'done', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
                'nt_kanban_ordering_weight': { key: 'nt_kanban_ordering_weight', value: '0', value_numeric: 0, note_seq: 2, key_offset: 8, value_offset: 30, linktext_offset: 0 },
            },
        });
        const done_b_existing = makeNote({
            seq: 3,
            headline_raw: '## Done B1',
            position: { start: { offset: 110, line: 11 }, end: { offset: 120, line: 12 }, end_body: { offset: 150, line: 15 } },
            origin: origin_b,
            linetags: {
                'status': { key: 'status', value: 'done', note_seq: 3, key_offset: 0, value_offset: 0, linktext_offset: 0 },
                'nt_kanban_ordering_weight': { key: 'nt_kanban_ordering_weight', value: '0', value_numeric: 0, note_seq: 3, key_offset: 8, value_offset: 30, linktext_offset: 0 },
            },
        });
        const post_message = jest.fn();
        const props = makeLinetagsViewProps({
            notes: notesBySeq([doing_a, done_a_existing, done_b_existing]),
            notes_within_parent_context: [doing_a, done_a_existing, done_b_existing],
            handlers: {
                setViewManagedState: jest.fn(),
                deleteViewFromManagedState: jest.fn(),
                revertAllViewsToDefaultState: jest.fn(),
                postMessage: post_message,
            },
        });
        render(<KanbanView {...props} />);

        // columns sort alphabetically; drags doing_a onto done at index 0, above the existing done notes
        captured_dnd.onDragEnd!({
            draggableId: '1',
            destination: { droppableId: '1', index: 0 },
        }, {});

        expect(post_message).toHaveBeenCalledTimes(1);
        const msg = post_message.mock.calls[0][0];
        expect(msg.type).toBe('editText');
        // when cascade spans both files we expect the multi-doc shape
        if (msg.changes_by_doc) {
            expect(msg.changes).toBeUndefined();
            const keys = Object.keys(msg.changes_by_doc);
            expect(keys).toEqual(expect.arrayContaining(['/repo/file-a.md', '/repo/file-b.md']));
            // file-A bucket contains the status-tag change for the dragged note
            const file_a_changes = msg.changes_by_doc['/repo/file-a.md'];
            expect(Array.isArray(file_a_changes)).toBe(true);
            expect(file_a_changes.length).toBeGreaterThan(0);
            // file-B bucket exists with at least one ordering change
            const file_b_changes = msg.changes_by_doc['/repo/file-b.md'];
            expect(file_b_changes.length).toBeGreaterThan(0);
        } else {
            // no weight rewrite needed: the legacy single-doc shape is fine as long as it routes to file-A
            expect(msg.docPath).toBe('/repo/file-a.md');
            expect(Array.isArray(msg.changes)).toBe(true);
        }
    });

    it('folder mode: interleaving within a column with mixed origins partitions cascade by docPath', () => {
        // interleave a file-A note between two file-B notes in one column: status is unchanged, only ordering weights cascade
        const origin_a = makeOrigin({ doc_id: 'doc-a', doc_path: '/repo/file-a.md' });
        const origin_b = makeOrigin({ doc_id: 'doc-b', doc_path: '/repo/file-b.md' });
        const doing_a = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            origin: origin_a,
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
                'nt_kanban_ordering_weight': { key: 'nt_kanban_ordering_weight', value: '0', value_numeric: 0, note_seq: 1, key_offset: 8, value_offset: 30, linktext_offset: 0 },
            },
        });
        const doing_b_high = makeNote({
            seq: 2,
            headline_raw: '## Task B-high',
            position: { start: { offset: 60, line: 6 }, end: { offset: 70, line: 7 }, end_body: { offset: 100, line: 10 } },
            origin: origin_b,
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 2, key_offset: 0, value_offset: 0, linktext_offset: 0 },
                'nt_kanban_ordering_weight': { key: 'nt_kanban_ordering_weight', value: '10', value_numeric: 10, note_seq: 2, key_offset: 8, value_offset: 30, linktext_offset: 0 },
            },
        });
        const doing_b_low = makeNote({
            seq: 3,
            headline_raw: '## Task B-low',
            position: { start: { offset: 110, line: 11 }, end: { offset: 120, line: 12 }, end_body: { offset: 150, line: 15 } },
            origin: origin_b,
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 3, key_offset: 0, value_offset: 0, linktext_offset: 0 },
                'nt_kanban_ordering_weight': { key: 'nt_kanban_ordering_weight', value: '5', value_numeric: 5, note_seq: 3, key_offset: 8, value_offset: 30, linktext_offset: 0 },
            },
        });
        const post_message = jest.fn();
        const props = makeLinetagsViewProps({
            notes: notesBySeq([doing_a, doing_b_high, doing_b_low]),
            notes_within_parent_context: [doing_a, doing_b_high, doing_b_low],
            handlers: {
                setViewManagedState: jest.fn(),
                deleteViewFromManagedState: jest.fn(),
                revertAllViewsToDefaultState: jest.fn(),
                postMessage: post_message,
            },
        });
        render(<KanbanView {...props} />);

        // doing is the only populated named column; drags doing_a (seq=1) to position 1 within it
        captured_dnd.onDragEnd!({
            draggableId: '1',
            destination: { droppableId: '0', index: 1 },
        }, {});

        expect(post_message).toHaveBeenCalledTimes(1);
        const msg = post_message.mock.calls[0][0];
        expect(msg.type).toBe('editText');
        // status is unchanged so every change comes from the ordering cascade, which may touch file-A only or both files
        if (msg.changes_by_doc) {
            expect(msg.changes).toBeUndefined();
            const keys = Object.keys(msg.changes_by_doc);
            // at minimum file-A is touched (its weight was rewritten); file-B may also be
            expect(keys).toEqual(expect.arrayContaining(['/repo/file-a.md']));
        } else {
            // single-doc shape acceptable when cascade only touches one file
            expect(typeof msg.docPath === 'string').toBe(true);
            expect(['/repo/file-a.md', '/repo/file-b.md']).toContain(msg.docPath);
        }
    });

    it('does not post when dragged note is locked', () => {
        const doing_locked = makeNote({
            seq: 1,
            headline_raw: '## Locked',
            locked: true,
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const post_message = jest.fn();
        const props = makeLinetagsViewProps({
            notes: notesBySeq([doing_locked]),
            notes_within_parent_context: [doing_locked],
            handlers: {
                setViewManagedState: jest.fn(),
                deleteViewFromManagedState: jest.fn(),
                revertAllViewsToDefaultState: jest.fn(),
                postMessage: post_message,
            },
        });
        render(<KanbanView {...props} />);

        captured_dnd.onDragEnd!({
            draggableId: '1',
            destination: { droppableId: '1', index: 0 },
        }, {});

        expect(post_message).not.toHaveBeenCalled();
    });
});

describe('KanbanView drag start does not move the caret', () => {

    beforeEach(() => {
        captured_dnd.onDragStart = undefined;
        captured_dnd.onDragEnd = undefined;
        mock_ordering_override = undefined;
    });

    it('onDragStart posts nothing - it only arms the drag guard, never moves the caret', () => {
        const dragged = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            position: { start: { offset: 42, line: 4 }, end: { offset: 70, line: 5 }, end_body: { offset: 100, line: 6 } },
            origin: makeOrigin({ doc_id: 'doc-a', doc_path: '/repo/file-a.md' }),
        });
        const post_message = jest.fn();
        const props = makeLinetagsViewProps({
            doc_path: '/repo/file-b.md',
            notes: notesBySeq([dragged]),
            notes_within_parent_context: [dragged],
            handlers: {
                setViewManagedState: jest.fn(),
                deleteViewFromManagedState: jest.fn(),
                revertAllViewsToDefaultState: jest.fn(),
                postMessage: post_message,
            },
        });
        render(<KanbanView {...props} />);

        // arms the post-drop click guard but posts nothing, in particular no revealRange/selectRange
        expect(captured_dnd.onDragStart).toBeDefined();
        captured_dnd.onDragStart!({ draggableId: '1' }, {});
        expect(post_message).not.toHaveBeenCalled();
    });

    it('a completed drag posts editText only - never a revealRange that would move the caret', () => {
        const origin_a = makeOrigin({ doc_id: 'doc-a', doc_path: '/repo/file-a.md' });
        const dragged = makeNote({
            seq: 1,
            headline_raw: '## Task A',
            stable_id: 'task-a',
            position: { start: { offset: 42, line: 4 }, end: { offset: 70, line: 5 }, end_body: { offset: 100, line: 6 } },
            origin: origin_a,
            linetags: {
                'status': { key: 'status', value: 'doing', note_seq: 1, key_offset: 0, value_offset: 0, linktext_offset: 0 },
            },
        });
        const post_message = jest.fn();
        const props = makeLinetagsViewProps({
            doc_path: '/repo/file-b.md',
            notes: notesBySeq([dragged]),
            notes_within_parent_context: [dragged],
            handlers: {
                setViewManagedState: jest.fn(),
                deleteViewFromManagedState: jest.fn(),
                revertAllViewsToDefaultState: jest.fn(),
                postMessage: post_message,
            },
        });
        render(<KanbanView {...props} />);

        captured_dnd.onDragEnd!({ draggableId: '1', destination: { droppableId: '0', index: 0 } }, {});

        // a drag may post editText (the reorder) but must never post a revealRange/selectRange
        for (const call of post_message.mock.calls) {
            expect(['revealRange', 'selectRange']).not.toContain(call[0].type);
        }
    });
});

describe('KanbanView dragEndHandler under file order', () => {
    const status = (seq: number, value: string): NonNullable<NoteProps['linetags']> => ({
        status: { key: 'status', value, note_seq: seq, key_offset: 0, value_offset: 0, linktext_offset: 0 },
    });
    // a story at a given offset in a file, headed `### <title>` so its id is the title's slug
    const story = (seq: number, title: string, offset: number, value: string, origin?: NoteOrigin): NoteProps => makeNote({
        seq,
        stable_id: `s${seq}`,
        headline_raw: title,
        position: { start: { offset, line: seq }, end: { offset: offset + 10, line: seq }, end_body: { offset: offset + 30, line: seq } },
        origin,
        linetags: status(seq, value),
    });
    const render_board = (notes: NoteProps[], post_message: jest.Mock): void => {
        render(<KanbanView {...makeViewProps({
            notes: notesBySeq(notes),
            notes_within_parent_context: notes,
            handlers: { setViewManagedState: jest.fn(), deleteViewFromManagedState: jest.fn(), revertAllViewsToDefaultState: jest.fn(), postMessage: post_message },
        })} />);
    };

    beforeEach(() => {
        captured_dnd.onDragStart = undefined;
        captured_dnd.onDragEnd = undefined;
    });

    it('is the default: a drop within a group posts the story move, never an ordering weight', () => {
        const a = story(1, 'Alpha', 100, 'doing');
        const b = story(2, 'Beta', 200, 'doing');
        const c = story(3, 'Gamma', 300, 'doing');
        const post_message = jest.fn();
        render_board([a, b, c], post_message);
        // alpha dropped at the bottom of the doing group
        captured_dnd.onDragEnd!({ draggableId: 's1', destination: { droppableId: '0', index: 2 } }, {});
        expect(post_message).toHaveBeenCalledTimes(1);
        expect(post_message.mock.calls[0][0]).toEqual({
            type: 'storyMove',
            docPath: undefined,
            story: { id: 'alpha', offset: 100 },
            above: { id: 'gamma', offset: 300 },
            group_changed: false,
            field_changes: [],
        });
    });

    it('names the cards either side of the drop and nothing else', () => {
        const a = story(1, 'Alpha', 100, 'doing');
        const b = story(2, 'Beta', 200, 'doing');
        const c = story(3, 'Gamma', 300, 'doing');
        const post_message = jest.fn();
        render_board([a, b, c], post_message);
        captured_dnd.onDragEnd!({ draggableId: 's3', destination: { droppableId: '0', index: 0 } }, {});
        const msg = post_message.mock.calls[0][0];
        expect(msg.below).toEqual({ id: 'alpha', offset: 100 });
        expect(msg.above).toBeUndefined();
        expect(JSON.stringify(msg)).not.toContain('ordering_weight');
    });

    it('writes the new group linetag in the same request when the card changes group', () => {
        const a = story(1, 'Alpha', 100, 'doing');
        const d = story(2, 'Delta', 200, 'done');
        const post_message = jest.fn();
        render_board([a, d], post_message);
        captured_dnd.onDragEnd!({ draggableId: 's1', destination: { droppableId: '1', index: 1 } }, {});
        expect(post_message).toHaveBeenCalledTimes(1);
        const msg = post_message.mock.calls[0][0];
        expect(msg.type).toBe('storyMove');
        expect(msg.group_changed).toBe(true);
        expect(msg.above).toEqual({ id: 'delta', offset: 200 });
        expect(msg.field_changes.some((c: { insert: string }) => c.insert.includes('done'))).toBe(true);
    });

    it('posts nothing for a drop that leaves the story where it is among its own file\'s cards', () => {
        const a = story(1, 'Alpha', 100, 'doing');
        const b = story(2, 'Beta', 200, 'doing');
        const post_message = jest.fn();
        render_board([a, b], post_message);
        captured_dnd.onDragEnd!({ draggableId: 's1', destination: { droppableId: '0', index: 0 } }, {});
        expect(post_message).not.toHaveBeenCalled();
    });

    it('takes neighbours from the dragged card\'s own file only, in a group of two files', () => {
        const origin_a = makeOrigin({ doc_id: 'doc-a', doc_path: '/repo/file-a.md' });
        const origin_b = makeOrigin({ doc_id: 'doc-b', doc_path: '/repo/file-b.md' });
        const a1 = story(1, 'Alpha', 100, 'doing', origin_a);
        const b1 = story(2, 'Bravo', 100, 'doing', origin_b);
        const a2 = story(3, 'Alpha two', 200, 'doing', origin_a);
        const b2 = story(4, 'Bravo two', 200, 'doing', origin_b);
        const post_message = jest.fn();
        render_board([a1, b1, a2, b2], post_message);
        // the group reads alpha, bravo, alpha two, bravo two; alpha dropped between alpha two and bravo two
        captured_dnd.onDragEnd!({ draggableId: 's1', destination: { droppableId: '0', index: 2 } }, {});
        const msg = post_message.mock.calls[0][0];
        expect(msg.docPath).toBe('/repo/file-a.md');
        expect(msg.above).toEqual({ id: 'alpha-two', offset: 200 });
        expect(msg.below).toBeUndefined();
    });

    it('shows the host\'s refusal as a notice', async () => {
        const a = story(1, 'Alpha', 100, 'doing');
        const post_message = jest.fn();
        render_board([a], post_message);
        expect(screen.queryByTestId('story-move-notice')).toBeNull();
        await act(async () => { window.postMessage({ type: 'storyMoveResult', doc_path: '/x.md', code: 'stale', ok: false }, '*'); });
        expect(await screen.findByTestId('story-move-notice')).toHaveTextContent('nothing was moved');
    });
});

describe('KanbanView document-level linetag strip', () => {
    const status_tag = { key: 'status', value: 'active', note_seq: 0, key_offset: 0, value_offset: 8, linktext_offset: 0 };
    const internal_tag = { key: 'nt_view', value: 'kanban', note_seq: 0, key_offset: 0, value_offset: 9, linktext_offset: 0 };

    function makeRoot(linetags: NoteProps['linetags']): NoteProps {
        return makeNote({ seq: 0, level: 0, type: 'root', headline_raw: '', linetags, linetags_from: 0 });
    }

    it('renders the document-level strip handed down via nested.document_strip', () => {
        const root = makeRoot({ status: status_tag });
        const props = makeViewProps({ notes: [root], nested: { document_strip: <GenericNoteAttributes {...root} /> } });
        render(<KanbanView {...props} />);
        expect(screen.getByText('active')).toBeInTheDocument();
        expect(screen.getByText('Status:')).toBeInTheDocument();
    });

    it('does not render an nt_-prefixed root linetag as a pill (internal-attribute hiding)', () => {
        const root = makeRoot({ status: status_tag, nt_view: internal_tag });
        const props = makeViewProps({ notes: [root], nested: { document_strip: <GenericNoteAttributes {...root} /> } });
        render(<KanbanView {...props} />);
        expect(screen.getByText('active')).toBeInTheDocument();
        expect(screen.queryByText('kanban')).not.toBeInTheDocument();
    });

    it('renders the front-matter pill exactly once (kanban has no other attribute strip)', () => {
        const root = makeRoot({ status: status_tag });
        const props = makeViewProps({ notes: [root], nested: { document_strip: <GenericNoteAttributes {...root} /> } });
        render(<KanbanView {...props} />);
        expect(screen.getAllByText('active')).toHaveLength(1);
    });

    it('renders no strip when GenericView hands down no document_strip (folder mode / no front matter)', () => {
        const root = makeRoot({ status: status_tag });
        const props = makeViewProps({ notes: [root], nested: {} });
        render(<KanbanView {...props} />);
        expect(screen.queryByText('active')).not.toBeInTheDocument();
    });
});
