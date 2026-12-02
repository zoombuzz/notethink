import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { makeVirtualNote } from '../../lib/virtualnoteops';
import { enumerateGroupByCandidates } from '../../lib/groupbyops';
import LineView from './LineView';
import KanbanView from './KanbanView';
import type { ViewProps } from '../../types/ViewProps';
import type { NoteProps, NoteOrigin, LineTag } from '../../types/NoteProps';

// the drop responder the board handed the drag context, so a test can release a card where it likes
const captured_dnd: { onDragEnd?: (result: unknown, provided: unknown) => void } = {};

// mock drag-and-drop library so the board renders in jsdom without the real dnd
jest.mock('@hello-pangea/dnd', () => ({
    DragDropContext: ({ children, onDragEnd }: { children: React.ReactNode; onDragEnd?: (r: unknown, p: unknown) => void }) => {
        captured_dnd.onDragEnd = onDragEnd;
        return <div data-testid="drag-drop-context">{children}</div>;
    },
    Droppable: ({ children, droppableId, type }: { children: (provided: unknown, snapshot: unknown) => React.ReactNode; droppableId: string; type?: string }) =>
        <div data-testid={`droppable-${droppableId}`} data-droppable-type={type ?? ''}>{
            (children as (
                provided: { droppableProps: Record<string, unknown>; innerRef: () => void; placeholder: null },
                snapshot: { isDraggingOver: boolean; draggingOverWith: null; draggingFromThisWith: null; isUsingPlaceholder: boolean },
            ) => React.ReactNode)({
                droppableProps: {},
                innerRef: () => {},
                placeholder: null,
            }, {
                isDraggingOver: false,
                draggingOverWith: null,
                draggingFromThisWith: null,
                isUsingPlaceholder: false,
            })
        }</div>,
    Draggable: ({ children, draggableId, isDragDisabled }: { children: (provided: unknown, snapshot: unknown) => React.ReactNode; draggableId: string; isDragDisabled?: boolean }) =>
        <div data-testid={`draggable-${draggableId}`} data-drag-disabled={String(!!isDragDisabled)}>{
            (children as (provided: { draggableProps: Record<string, unknown>; dragHandleProps: Record<string, unknown>; innerRef: () => void }, snapshot: { isDragging: boolean }) => React.ReactNode)({
                draggableProps: {},
                dragHandleProps: {},
                innerRef: () => {},
            }, { isDragging: false })
        }</div>,
}));

// mock KanbanColumn to expose each group's value + its notes
jest.mock('./kanban/KanbanColumn', () => ({
    __esModule: true,
    default: (props: { seq: number; value: string; type?: string; count?: number; children?: React.ReactNode }) => (
        <div data-testid={`column-${props.value}`} role="region" aria-label={props.value}>
            <div data-testid={`column-${props.value}-notes`}>{props.children}</div>
        </div>
    ),
}));

// handlers each rendered card received, keyed by seq, so a test can assert the view threaded them down
const mock_note_handlers: Record<number, NoteProps['handlers']> = {};

// mock GenericNote to expose each note by seq
jest.mock('../notes/GenericNote', () => ({
    __esModule: true,
    default: (props: NoteProps) => {
        mock_note_handlers[props.seq] = props.handlers;
        return <div data-testid={`note-${props.seq}`} data-seq={props.seq}>{props.headline_raw}</div>;
    },
}));

function tag(key: string, value: string, note_seq: number): LineTag {
    return { key, value, note_seq, key_offset: 0, value_offset: 0, linktext_offset: 0 };
}

function makeNote(seq: number, offset: number, linetags?: Record<string, LineTag>, origin?: NoteOrigin): NoteProps {
    return {
        seq,
        level: 2,
        children_body: [],
        children: [],
        position: { start: { offset, line: 1 }, end: { offset: offset + 10, line: 1 }, end_body: { offset: offset + 40, line: 5 } },
        headline_raw: `## Note ${seq}`,
        body_raw: '',
        linetags,
        origin,
    };
}

function makeViewProps(notes: NoteProps[], overrides: Partial<ViewProps> = {}): ViewProps {
    return {
        id: 'test-line',
        type: 'line',
        display_options: {},
        notes,
        notes_within_parent_context: notes,
        handlers: {
            setViewManagedState: jest.fn(),
            deleteViewFromManagedState: jest.fn(),
            revertAllViewsToDefaultState: jest.fn(),
            postMessage: jest.fn(),
        },
        ...overrides,
    };
}

describe('LineView group derivation under an axis', () => {
    it('groups notes into the same group shape as kanban when the axis is status', () => {
        const doing = makeNote(1, 0, { status: tag('status', 'doing', 1) });
        const untagged = makeNote(2, 60);
        render(<LineView {...makeViewProps([doing, untagged])} axis="status" />);
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
        expect(screen.getByTestId('column-untagged')).toBeInTheDocument();
        expect(within(screen.getByTestId('column-doing-notes')).getByTestId('note-1')).toBeInTheDocument();
    });

    it('groups notes into groups on an arbitrary categorical attribute axis', () => {
        const high = makeNote(1, 0, { priority: tag('priority', 'high', 1) });
        const low = makeNote(2, 60, { priority: tag('priority', 'low', 2) });
        render(<LineView {...makeViewProps([high, low])} axis="priority" />);
        expect(screen.getByTestId('column-high')).toBeInTheDocument();
        expect(screen.getByTestId('column-low')).toBeInTheDocument();
        expect(within(screen.getByTestId('column-high-notes')).getByTestId('note-1')).toBeInTheDocument();
        expect(within(screen.getByTestId('column-low-notes')).getByTestId('note-2')).toBeInTheDocument();
    });

    it('collects notes lacking the axis field into the absent-value bucket for a non-status axis', () => {
        const high = makeNote(1, 0, { priority: tag('priority', 'high', 1) });
        const no_priority = makeNote(2, 60, { status: tag('status', 'doing', 2) });
        render(<LineView {...makeViewProps([high, no_priority])} axis="priority" />);
        expect(within(screen.getByTestId('column-untagged-notes')).getByTestId('note-2')).toBeInTheDocument();
        expect(within(screen.getByTestId('column-high-notes')).getByTestId('note-1')).toBeInTheDocument();
    });
});

describe('LineView group-display is scoped to the active axis', () => {
    it('hiding a group on one axis does not hide the same-named group on another axis', () => {
        const doing = makeNote(1, 0, { status: tag('status', 'doing', 1) });
        const high_priority = makeNote(2, 60, { priority: tag('priority', 'high', 2) });
        const notes = [doing, high_priority];
        const group_display = [
            { value: 'untagged', shown: false },
            { value: 'untagged', shown: true, axis: 'priority' },
        ];

        const status_view = render(<LineView {...makeViewProps(notes, { display_options: { settings: { groupDisplay: group_display } } })} axis="status" />);
        // the status axis's own entry hides its untagged group (high_priority carries no status tag)
        expect(screen.queryByTestId('column-untagged')).not.toBeInTheDocument();
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
        status_view.unmount();

        render(<LineView {...makeViewProps(notes, { display_options: { settings: { groupDisplay: group_display } } })} axis="priority" />);
        // the priority axis's own entry leaves its untagged group shown (doing carries no priority tag)
        expect(screen.getByTestId('column-untagged')).toBeInTheDocument();
        expect(screen.getByTestId('column-high')).toBeInTheDocument();
    });
});

describe('LineView group order drops a stored entry no note carries', () => {
    it('does not draw a group for a groupDisplay entry whose value no note carries', () => {
        const doing = makeNote(1, 0, { status: tag('status', 'doing', 1) });
        const group_display = [{ value: 'doing', shown: true }, { value: 'archived', shown: true }];
        render(<LineView {...makeViewProps([doing], { display_options: { settings: { groupDisplay: group_display } } })} axis="status" />);
        expect(screen.getByTestId('column-doing')).toBeInTheDocument();
        expect(screen.queryByTestId('column-archived')).not.toBeInTheDocument();
    });
});

describe('LineView orientation', () => {
    function groupNames(container: HTMLElement): string[] {
        return Array.from(container.querySelectorAll('[data-testid^="column-"]'))
            .map(el => el.getAttribute('data-testid') || '')
            .filter(id => !id.endsWith('-notes'))
            .map(id => id.replace('column-', ''));
    }

    it('flips the board direction to rows without changing group membership', () => {
        const doing = makeNote(1, 0, { status: tag('status', 'doing', 1) });
        const done = makeNote(2, 60, { status: tag('status', 'done', 2) });
        const notes = [doing, done];

        const columns_view = render(<LineView {...makeViewProps(notes, { display_options: { settings: { orientation: 'columns' } } })} axis="status" />);
        const columns_board = columns_view.container.querySelector('[data-flip-root]');
        expect(columns_board?.getAttribute('data-orientation')).toBe('columns');
        const columns_groups = groupNames(columns_view.container);
        columns_view.unmount();

        const rows_view = render(<LineView {...makeViewProps(notes, { display_options: { settings: { orientation: 'rows' } } })} axis="status" />);
        const rows_board = rows_view.container.querySelector('[data-flip-root]');
        expect(rows_board?.getAttribute('data-orientation')).toBe('rows');
        const rows_groups = groupNames(rows_view.container);

        // membership is identical between orientations - only the flex direction differs
        expect(rows_groups).toEqual(columns_groups);
        expect(within(rows_view.container.querySelector('[data-testid="column-doing-notes"]') as HTMLElement).getByTestId('note-1')).toBeInTheDocument();
    });

    it('defaults to columns orientation when unset (kanban default)', () => {
        const doing = makeNote(1, 0, { status: tag('status', 'doing', 1) });
        const { container } = render(<LineView {...makeViewProps([doing])} axis="status" />);
        expect(container.querySelector('[data-flip-root]')?.getAttribute('data-orientation')).toBe('columns');
    });
});

describe('LineView group-by resolution (no axis preset)', () => {
    function fileNote(seq: number, offset: number, folder: string, doc_id: string): NoteProps {
        return makeNote(seq, offset, undefined, { doc_id, doc_path: `/${folder}/f.md`, relative_path: `${folder}/f.md` });
    }

    it('defaults to first-level-folder groups and keeps the cards draggable, each group on its own drag type (read-only key)', () => {
        const a = fileNote(1, 0, 'projA', 'a');
        const b = fileNote(2, 60, 'projB', 'b');
        const { container } = render(<LineView {...makeViewProps([a, b], { type: 'line' })} />);
        expect(screen.getByTestId('column-projA')).toBeInTheDocument();
        expect(screen.getByTestId('column-projB')).toBeInTheDocument();
        // the first level folder is read-only, so a card drags but only within its own group: the groups take distinct types
        const cards = container.querySelectorAll('[data-testid^="draggable-"]');
        expect(cards.length).toBeGreaterThan(0);
        cards.forEach(card => expect(card.getAttribute('data-drag-disabled')).toBe('false'));
        const types = Array.from(container.querySelectorAll('[data-testid^="droppable-"]')).map(el => el.getAttribute('data-droppable-type'));
        expect(types).toHaveLength(2);
        expect(types.every(type => type !== '')).toBe(true);
        expect(new Set(types).size).toBe(2);
    });

    it('leaves every group on the shared drag type on a writable axis', () => {
        const high = makeNote(1, 0, { priority: tag('priority', 'high', 1) });
        const low = makeNote(2, 60, { priority: tag('priority', 'low', 2) });
        const { container } = render(<LineView {...makeViewProps([high, low], { type: 'line', display_options: { settings: { groupBy: 'priority' } } })} />);
        const types = Array.from(container.querySelectorAll('[data-testid^="droppable-"]')).map(el => el.getAttribute('data-droppable-type'));
        expect(types).toEqual(['', '']);
    });

    it('groups by an explicit group-by selection and keeps the cards draggable (authored, writable)', () => {
        const high = makeNote(1, 0, { priority: tag('priority', 'high', 1) });
        const low = makeNote(2, 60, { priority: tag('priority', 'low', 2) });
        const props = makeViewProps([high, low], { type: 'line', display_options: { settings: { groupBy: 'priority' } } });
        const { container } = render(<LineView {...props} />);
        expect(screen.getByTestId('column-high')).toBeInTheDocument();
        expect(screen.getByTestId('column-low')).toBeInTheDocument();
        const cards = container.querySelectorAll('[data-testid^="draggable-"]');
        cards.forEach(card => expect(card.getAttribute('data-drag-disabled')).toBe('false'));
    });
});

describe('LineView note handlers', () => {
    it('threads setNoteExpanded to the parent-context card so its manual expansion reaches the view', () => {
        // each of the three views builds its own note-handler bag, so this must be pinned separately in each
        const parent_context = makeNote(9, 0);
        const setNoteExpanded = jest.fn();
        const props = makeViewProps([makeNote(1, 60)]);
        render(<LineView {...props} handlers={{ ...props.handlers, setNoteExpanded }} nested={{ parent_context }} />);
        expect(mock_note_handlers[9]?.setNoteExpanded).toBe(setNoteExpanded);
    });
});

describe('LineView drag on a board grouped by project', () => {
    function fileNote(seq: number, offset: number, folder: string, doc: string): NoteProps {
        return makeNote(seq, offset, undefined, { doc_id: doc, doc_path: `/${folder}/${doc}.md`, relative_path: `${folder}/${doc}.md` });
    }

    function droppableIdOf(container: HTMLElement, group: string): string {
        const droppable = container.querySelector(`[data-testid^="droppable-"]:has([data-testid="column-${group}"])`);
        return (droppable?.getAttribute('data-testid') ?? '').replace('droppable-', '');
    }

    function renderProjects(drag_reorder: 'fileOrder' | 'linetags', extra: NoteProps[] = []): ReturnType<typeof render> & { post_message: jest.Mock } {
        const notes = [fileNote(1, 0, 'alpha', 'a'), fileNote(2, 60, 'alpha', 'a'), fileNote(3, 120, 'alpha', 'a'), fileNote(4, 180, 'beta', 'b'), ...extra];
        const props = makeViewProps(notes, { type: 'line', display_options: { settings: { dragReorder: drag_reorder } } });
        const view = render(<LineView {...props} />);
        return { ...view, post_message: props.handlers!.postMessage as jest.Mock };
    }

    beforeEach(() => { captured_dnd.onDragEnd = undefined; });

    it('moves a card within its own project by file order, writing no field', () => {
        const { container, post_message } = renderProjects('fileOrder');
        const alpha = droppableIdOf(container, 'alpha');
        captured_dnd.onDragEnd!({ draggableId: '1', source: { droppableId: alpha, index: 0 }, destination: { droppableId: alpha, index: 1 } }, {});
        expect(post_message).toHaveBeenCalledTimes(1);
        const message = post_message.mock.calls[0][0];
        expect(message.type).toBe('storyMove');
        expect(message.group_changed).toBe(false);
        expect(message.field_changes).toEqual([]);
    });

    it('refuses a release over another project: nothing is posted', () => {
        const { container, post_message } = renderProjects('fileOrder');
        const alpha = droppableIdOf(container, 'alpha');
        const beta = droppableIdOf(container, 'beta');
        captured_dnd.onDragEnd!({ draggableId: '1', source: { droppableId: alpha, index: 0 }, destination: { droppableId: beta, index: 0 } }, {});
        expect(post_message).not.toHaveBeenCalled();
    });

    it('refuses a release over another project under line tags only too', () => {
        const { container, post_message } = renderProjects('linetags');
        const alpha = droppableIdOf(container, 'alpha');
        const beta = droppableIdOf(container, 'beta');
        captured_dnd.onDragEnd!({ draggableId: '1', source: { droppableId: alpha, index: 0 }, destination: { droppableId: beta, index: 0 } }, {});
        expect(post_message).not.toHaveBeenCalled();
    });

    it('gives draggable cards on every axis the group-by list offers', () => {
        const notes = [0, 1, 2].map(seq => ({
            ...makeNote(seq + 1, seq * 60, { status: tag('status', 'doing', seq + 1), priority: tag('priority', seq ? 'low' : 'high', seq + 1) }, { doc_id: 'a', doc_path: '/alpha/a.md', relative_path: 'alpha/a.md' }),
        }));
        const candidates = enumerateGroupByCandidates(notes);
        expect(candidates.length).toBeGreaterThan(1);
        for (const candidate of candidates) {
            const view = render(<LineView {...makeViewProps(notes, { type: 'line', display_options: { settings: { groupBy: candidate.key } } })} />);
            const cards = view.container.querySelectorAll('[data-testid^="draggable-"]');
            expect(cards.length).toBe(3);
            cards.forEach(card => expect(card.getAttribute('data-drag-disabled')).toBe('false'));
            view.unmount();
        }
    });

    it('gives draggable cards on every view type built on the board, by default', () => {
        const notes = [0, 1].map(seq => makeNote(seq + 1, seq * 60, { status: tag('status', 'doing', seq + 1) }, { doc_id: 'a', doc_path: '/alpha/a.md', relative_path: 'alpha/a.md' }));
        const kanban = render(<KanbanView {...makeViewProps(notes, { type: 'kanban' })} />);
        const kanban_flags = Array.from(kanban.container.querySelectorAll('[data-testid^="draggable-"]')).map(el => el.getAttribute('data-drag-disabled'));
        expect(kanban_flags).toEqual(['false', 'false']);
        kanban.unmount();
        const line = render(<LineView {...makeViewProps(notes, { type: 'line' })} />);
        const line_flags = Array.from(line.container.querySelectorAll('[data-testid^="draggable-"]')).map(el => el.getAttribute('data-drag-disabled'));
        expect(line_flags).toEqual(['false', 'false']);
    });

    it('draws a virtual card undraggable beside draggable stories in its project', () => {
        const virtual = { ...makeVirtualNote({ namespace: 'agent', key: 'one', headline: 'session', relative_path: 'alpha/x.md' }), seq: 9 };
        const { container } = renderProjects('fileOrder', [virtual]);
        const flags = Array.from(container.querySelectorAll('[data-testid^="draggable-"]')).map(el => [el.getAttribute('data-testid'), el.getAttribute('data-drag-disabled')]);
        expect(flags.filter(([, disabled]) => disabled === 'true')).toEqual([[`draggable-${virtual.stable_id}`, 'true']]);
        expect(flags.filter(([, disabled]) => disabled === 'false')).toHaveLength(4);
    });
});
