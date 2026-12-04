import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import BoardLines, { BoardLineDemand, BoardLinedBodyItems, boardLineLabel, withBoardLines } from './BoardLines';
import { resetActivitySnapshot, setActivitySnapshot } from '../../lib/activityhooks';
import type { ActivitySnapshot } from '../../lib/agentactivityops';
import { buildLineDragFor } from '../../lib/boardlineops';
import { resetBoardLineMoves, useBoardLineFailures } from '../../lib/buildlinehooks';
import { PendingWorkProvider } from '../../hooks/PendingWorkContext';
import type { ActivityBoardLines } from '../../types/AgentActivity';
import type { NoteDivider, NoteProps } from '../../types/NoteProps';

jest.mock('../notes/GenericNote', () => ({
    __esModule: true,
    default: (props: NoteProps) => <div data-testid={`note-${props.seq}`}>{props.headline_raw}</div>,
}));

const BOARD_PATH = 'demo/docstech/users/dev/todo.md';

function board(build_after: number, ship_after: number, floor_after = ship_after): ActivityBoardLines {
    return { doc_path: BOARD_PATH, story_ids: ['a', 'b', 'c'], story_titles: ['Alpha', 'Beta', 'Gamma'], build_after, ship_after, floor_after };
}

beforeAll(() => {
    HTMLDialogElement.prototype.showModal = jest.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
    HTMLDialogElement.prototype.close = jest.fn(function (this: HTMLDialogElement) { this.removeAttribute('open'); });
});

function seed(board_lines: ActivityBoardLines[]): void {
    const snapshot: ActivitySnapshot = { analyser: { state: 'live', refusals: [] }, sessions: [], trees: [], progress: [], coordinators: [], board_lines };
    act(() => { setActivitySnapshot(snapshot); });
}

function story(seq: number, title: string): NoteProps {
    return { seq, type: 'heading', level: 3, headline_raw: title, origin: { relative_path: BOARD_PATH }, children_body: [], display_options: {} } as unknown as NoteProps;
}

afterEach(() => { resetActivitySnapshot(); resetBoardLineMoves(); });

// the messages Warnings holds for failed moves, read through the hook the toolbar reads them through
function readFailures(): string[] {
    let seen: string[] = [];
    function Probe(): null { seen = useBoardLineFailures().map(failure => failure.message); return null; }
    render(<Probe />);
    return seen;
}

describe('BoardLines', () => {
    it('draws the ship line alone as a dashed rule with its own accessible name and tooltip', () => {
        render(<BoardLines kinds={['ship']} />);
        const ship = screen.getByTestId('board-line-ship');
        expect(ship).toHaveAttribute('role', 'separator');
        expect(ship).toHaveAttribute('aria-label', boardLineLabel('ship'));
        expect(ship).toHaveAttribute('title', boardLineLabel('ship'));
        expect(ship.className).toContain('ship');
        expect(ship.className).toContain('dashed');
        expect(ship).toHaveTextContent('ready to push');
    });

    it('draws a divider and the ship line in one gap as the one rule in the divider\'s stroke, saying both', () => {
        render(<BoardLines kinds={['ship', divider('x')]} />);
        expect(screen.getByTestId('board-lines')).toHaveAttribute('data-board-lines', 'ship divider');
        expect(screen.getAllByRole('separator')).toHaveLength(1);
        const rule = screen.getByTestId('board-divider');
        expect(rule).toHaveAttribute('data-board-divider', 'label');
        expect(rule).toHaveAttribute('data-board-joined', 'ship');
        expect(rule).toHaveTextContent('x & ready to push');
        expect(rule.className).not.toContain('ship');
        expect(rule.className).toContain('highlight');
        expect(screen.queryByTestId('board-line-ship')).toBeNull();
    });

    it('draws the top line as a build target line with its own accessible name and tooltip, marked as the top', () => {
        render(<BoardLines kinds={['top']} />);
        const top = screen.getByTestId('board-divider');
        expect(top).toHaveAttribute('data-board-divider', 'build-target');
        expect(top).toHaveAttribute('data-board-top', 'true');
        expect(top).toHaveAttribute('aria-label', boardLineLabel('top'));
        expect(top).toHaveAttribute('title', boardLineLabel('top'));
        expect(top).toHaveTextContent('build target');
        expect(top.className).toContain('highlight');
        expect(top.className).not.toContain('ship');
        expect(boardLineLabel('top')).toContain('no build target is set');
        expect(boardLineLabel('top')).not.toBe(boardLineLabel(divider('build target', true)));
    });

    it('overlays the gap at the top when given the top edge', () => {
        render(<BoardLines kinds={['top']} edge="top" />);
        expect(screen.getByTestId('board-lines').className).toContain('edgeTop');
    });

    it('draws nothing for no kinds', () => {
        const { container } = render(<BoardLines kinds={[]} />);
        expect(container).toBeEmptyDOMElement();
    });
});

function divider(label: string, build_target = false): NoteDivider {
    return { label, build_target, depth: 3, position: { start: { offset: 100, line: 10 }, end: { offset: 140, line: 10 } } };
}

describe('a divider line', () => {
    it('is a labelled separator, named for its label', () => {
        render(<BoardLines kinds={[divider('ship gate')]} />);
        const rule = screen.getByTestId('board-divider');
        expect(rule).toHaveAttribute('role', 'separator');
        expect(rule).toHaveAttribute('aria-label', 'Divider: ship gate');
        expect(rule).toHaveAttribute('data-board-divider', 'label');
        expect(rule).toHaveTextContent('ship gate');
        expect(screen.getByTestId('board-lines')).toHaveAttribute('data-board-lines', 'divider');
    });

    it('draws the written build target line in the highlight colour, a plain divider in grey', () => {
        const { unmount } = render(<BoardLines kinds={[divider('build target', true)]} />);
        const target = screen.getByTestId('board-divider');
        expect(target).toHaveAttribute('data-board-divider', 'build-target');
        expect(target.className).toContain('highlight');
        expect(target).toHaveAttribute('aria-label', boardLineLabel(divider('build target', true)));
        unmount();
        render(<BoardLines kinds={[divider('plain')]} />);
        expect(screen.getByTestId('board-divider').className).not.toContain('highlight');
    });

    it('draws the batch line in the highlight colour, named for what it marks, and never as a drag handle', () => {
        const batch: NoteDivider = { ...divider('batch'), batch: true };
        render(<BoardLines kinds={[batch]} />);
        const rule = screen.getByTestId('board-divider');
        expect(rule).toHaveAttribute('data-board-divider', 'batch');
        expect(rule.className).toContain('highlight');
        expect(rule).toHaveAttribute('aria-label', boardLineLabel(batch));
        expect(boardLineLabel(batch)).toContain('Batch line');
        expect(rule).not.toHaveAttribute('tabindex');
    });

    it('draws the build target line and the ship line in one gap as one joined line saying both, with the build target line\'s own stroke', () => {
        const double: NoteDivider = { ...divider('build target', true), style: 'double' };
        render(<BoardLines kinds={['ship', double]} />);
        expect(screen.queryByTestId('board-line-ship')).toBeNull();
        const rule = screen.getByTestId('board-divider');
        expect(rule).toHaveAttribute('data-board-joined', 'ship');
        expect(rule).toHaveTextContent('build target & ready to push');
        expect(rule.className).toContain('double');
        expect(rule.getAttribute('aria-label')).toContain(boardLineLabel('ship'));
        expect(rule.getAttribute('aria-label')).toContain(boardLineLabel(double));
    });

    it('parts the joined line when the ship line leaves the gap', () => {
        const target = divider('build target', true);
        const { rerender } = render(<BoardLines kinds={['ship', target]} />);
        expect(screen.getByTestId('board-divider')).toHaveAttribute('data-board-joined', 'ship');
        rerender(<BoardLines kinds={[target]} />);
        expect(screen.getByTestId('board-divider')).not.toHaveAttribute('data-board-joined');
        expect(screen.getByTestId('board-divider')).toHaveTextContent('build target');
    });

    it('is never a drag handle for a plain divider, even beside the ship line', () => {
        const drag = buildLineDragFor(['a', 'b', 'c'].map(id => ({ doc_path: BOARD_PATH, id })), [board(1, 0)]);
        render(<BoardLines kinds={['ship', divider('x')]} drag={drag} />);
        expect(screen.getByTestId('board-divider')).not.toHaveAttribute('tabindex');
    });

    it('overlays the gap between two cards and moves none', () => {
        const items = [<i key="a" data-testid="a" />, <i key="b" data-testid="b" />];
        const { container } = render(<>{withBoardLines(items, [[], [divider('x')], []])}</>);
        expect([...container.children].map(el => el.className.includes('gapAnchor') ? 'anchor' : el.getAttribute('data-testid'))).toEqual(['a', 'anchor', 'b']);
        expect(container.querySelector('[data-board-lines="divider"]')!.className).toContain('edgeGap');
    });
});

describe('withBoardLines', () => {
    const items = [<i key="a" data-testid="a" />, <i key="b" data-testid="b" />];

    it('lays each slot before its item and the last after the final item', () => {
        const { container } = render(<>{withBoardLines(items, [['top'], [], ['ship']], true)}</>);
        expect([...container.children].map(el => el.querySelector('[data-board-lines]')?.getAttribute('data-board-lines') ?? el.getAttribute('data-board-lines') ?? el.getAttribute('data-testid'))).toEqual(['top', 'a', 'b', 'ship']);
    });

    it('overlays the lines before the first item in a positioned parent, taking no room of their own', () => {
        const { container } = render(<>{withBoardLines(items, [['top'], [], []], true)}</>);
        const first = container.firstElementChild!;
        expect(first.getAttribute('data-board-lines')).toBe('top');
        expect(first.className).toContain('edgeTop');
    });

    it('stands the lines before the first item on a zero-height anchor outside a positioned parent', () => {
        const { container } = render(<>{withBoardLines(items, [['top', 'ship'], [], []])}</>);
        const anchor = container.firstElementChild!;
        expect(anchor.className).toContain('topAnchor');
        expect(anchor.querySelector('[data-board-lines="top ship"]')!.className).toContain('edgeTop');
        expect(anchor.nextElementSibling!.getAttribute('data-testid')).toBe('a');
    });

    it('lays a line between two items on a zero-size anchor, overlaying the gap so no item moves', () => {
        const { container } = render(<>{withBoardLines(items, [[], ['ship'], []])}</>);
        const lines = container.querySelector('[data-board-lines="ship"]')!;
        expect(lines.className).toContain('edgeGap');
        expect(lines.parentElement!.className).toContain('gapAnchor');
        expect([...container.children].map(el => el.className.includes('gapAnchor') ? 'anchor' : el.getAttribute('data-testid'))).toEqual(['a', 'anchor', 'b']);
    });

    it('overlays the last gap the same way, after the final item', () => {
        const { container } = render(<>{withBoardLines(items, [[], [], ['ship', 'top']])}</>);
        const last = container.lastElementChild!;
        expect(last.className).toContain('gapAnchor');
        expect(last.querySelector('[data-board-lines="ship top"]')!.className).toContain('edgeGap');
    });

    it('returns the items as they were when no line applies', () => {
        expect(withBoardLines(items, undefined)).toHaveLength(2);
        expect(withBoardLines(items, [[], [], []])).toHaveLength(2);
    });
});

describe('BoardLinedBodyItems', () => {
    function body(): NoteProps {
        return { ...story(0, 'Board'), children_body: [story(1, 'A'), story(2, 'B'), story(3, 'C')], handlers: { postMessage: jest.fn() }, display_options: { view_id: 'v' } } as unknown as NoteProps;
    }

    it('draws the ship line among a board\'s stories once the snapshot lands, and no build line of its own', () => {
        const { container } = render(<BoardLinedBodyItems note={body()} />);
        expect(screen.queryByTestId('board-lines')).toBeNull();
        seed([board(3, 1)]);
        expect([...container.children].map(el => el.querySelector('[data-board-lines]')?.getAttribute('data-board-lines') ?? el.getAttribute('data-testid'))).toEqual(['note-1', 'ship', 'note-2', 'note-3']);
    });

    it('draws the top line, on an anchor above the first story, when the board file has no build target line', () => {
        const { container } = render(<BoardLinedBodyItems note={body()} />);
        seed([{ ...board(0, 0), build_after: undefined }]);
        expect(container.firstElementChild!.querySelector('[data-board-lines="top"]')).not.toBeNull();
        expect(container.children[1].getAttribute('data-testid')).toBe('note-1');
    });

    it('draws a story\'s divider as a rule between it and the next story, with no board listed', () => {
        const target = divider('build target', true);
        const at = (offset: number): Partial<NoteProps> => ({ depth: 3, file_dividers: [target], position: { start: { offset, line: offset / 10 }, end: { offset: offset + 5, line: offset / 10 } } });
        const note = { ...story(0, 'Board'), children_body: [{ ...story(1, 'A'), ...at(10) }, { ...story(2, 'B'), ...at(150) }], handlers: { postMessage: jest.fn() }, display_options: { view_id: 'v' } } as unknown as NoteProps;
        const { container } = render(<BoardLinedBodyItems note={note} />);
        expect([...container.children].map(el => el.querySelector('[data-board-lines]')?.getAttribute('data-board-lines') ?? el.getAttribute('data-testid'))).toEqual(['note-1', 'divider', 'note-2']);
        expect(screen.getAllByTestId('board-divider')).toHaveLength(1);
    });

    it('asks the host for activity on mount and withdraws on unmount', () => {
        const note = body();
        const { unmount } = render(<BoardLinedBodyItems note={note} />);
        expect(note.handlers?.postMessage).toHaveBeenCalledWith({ type: 'activityDemand' });
        unmount();
        expect(note.handlers?.postMessage).toHaveBeenCalledWith({ type: 'activityWithdraw' });
    });

    it('draws nothing for a board the host does not list', () => {
        render(<BoardLinedBodyItems note={body()} />);
        seed([{ ...board(1, 2), doc_path: 'other/todo.md' }]);
        expect(screen.queryByTestId('board-lines')).toBeNull();
    });
});

describe('BoardLineDemand', () => {
    it('posts demand without a post function being required', () => {
        const post = jest.fn();
        const { unmount } = render(<BoardLineDemand post_message={post} />);
        expect(post).toHaveBeenCalledWith({ type: 'activityDemand' });
        unmount();
        expect(() => render(<BoardLineDemand post_message={undefined} />)).not.toThrow();
    });
});


describe('the draggable build line', () => {
    const WRITTEN: NoteDivider = { label: 'build target', style: 'single', build_target: true, depth: 3, position: { start: { offset: 100, line: 10 }, end: { offset: 120, line: 10 } } };
    const reply = (code: string): void => {
        act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'boardLineResult', doc_path: BOARD_PATH, code, ok: code === 'moved' } })); });
    };

    function dragAt(build_after: number, ship_after: number, post: jest.Mock, floor_after = ship_after): NonNullable<ReturnType<typeof buildLineDragFor>> {
        const drag = buildLineDragFor(['a', 'b', 'c'].map(id => ({ doc_path: BOARD_PATH, id })), [board(build_after, ship_after, floor_after)], post);
        if (!drag) { throw new Error('no drag'); }
        return drag;
    }

    // the line drawn below `build_after` stories; a new `key` remounts it, as a line moving to another slot does
    function lineAt(build_after: number, ship_after: number, post: jest.Mock, key = 'line'): React.ReactElement {
        const drag = dragAt(build_after, ship_after, post);
        return <BoardLines key={key} kinds={[WRITTEN]} drag={drag} slot={drag.line_slot} />;
    }

    function mounted(build_after: number, ship_after: number, key = 'line'): { post: jest.Mock; moveTo: (after: number, key?: string) => void; line: () => HTMLElement } {
        const post = jest.fn();
        const view = render(lineAt(build_after, ship_after, post, key));
        return { post, moveTo: (after, next_key = key) => { view.rerender(lineAt(after, ship_after, post, next_key)); }, line: () => screen.getByTestId('board-divider') };
    }

    function confirmDown(m: ReturnType<typeof mounted>): void {
        fireEvent.keyDown(m.line(), { key: 'ArrowDown' });
        fireEvent.keyDown(m.line(), { key: 'Enter' });
        fireEvent.click(screen.getByTestId('confirm-modal-ok'));
        expect(m.post).toHaveBeenCalledWith(expect.objectContaining({ type: 'boardLineMove' }));
    }

    it('is a focusable separator carrying the range of positions it may take', () => {
        const { line } = mounted(2, 1);
        expect(line()).toHaveAttribute('tabindex', '0');
        expect(line()).toHaveAttribute('aria-valuemin', '1');
        expect(line()).toHaveAttribute('aria-valuemax', '3');
        expect(line()).toHaveAttribute('aria-valuenow', '2');
    });

    it('asks before anything is sent, naming the story the line will include, or the top of the board', () => {
        const m = mounted(1, 0);
        fireEvent.keyDown(m.line(), { key: 'ArrowDown' });
        expect(m.line()).toHaveAttribute('aria-valuetext', 'Move the build target line to include Beta in the next build?');
        fireEvent.keyDown(m.line(), { key: 'Enter' });
        expect(screen.getByTestId('confirm-modal')).toHaveAttribute('open');
        expect(screen.getByText('Move the build target line to include Beta in the next build?')).toBeInTheDocument();
        expect(m.post).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId('confirm-modal-cancel'));
        fireEvent.keyDown(m.line(), { key: 'Home' });
        expect(m.line()).toHaveAttribute('aria-valuetext', 'Move the build target line to the top of the board, so that nothing is in the next build?');
        fireEvent.keyDown(m.line(), { key: 'Escape' });
        expect(m.post).not.toHaveBeenCalled();
    });

    it('sends the move only once confirmed, naming the board and the drop', () => {
        const m = mounted(1, 0);
        confirmDown(m);
        expect(m.post).toHaveBeenCalledWith({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 2, after_id: 'b' });
        expect(screen.queryByTestId('confirm-modal')).toBeNull();
    });

    it('cannot go above the ship line, and asks nothing for a move to where the line already is', () => {
        const m = mounted(2, 1);
        fireEvent.keyDown(m.line(), { key: 'Home' });
        fireEvent.keyDown(m.line(), { key: 'ArrowUp' });
        fireEvent.keyDown(m.line(), { key: 'Escape' });
        fireEvent.keyDown(m.line(), { key: 'ArrowUp' });
        fireEvent.keyDown(m.line(), { key: 'ArrowDown' });
        fireEvent.keyDown(m.line(), { key: 'Enter' });
        expect(screen.queryByTestId('confirm-modal')).toBeNull();
        expect(m.post).not.toHaveBeenCalled();
    });

    it('draws nothing beside the line during a move: no spinner of its own and no message, before or after it is drawn', () => {
        const m = mounted(1, 0);
        confirmDown(m);
        expect(screen.queryByTestId('board-line-moving')).toBeNull();
        expect(screen.queryByTestId('board-line-notice')).toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
        reply('moved');
        m.moveTo(2);
        expect(screen.queryByTestId('board-line-moving')).toBeNull();
        expect(screen.queryByTestId('board-line-notice')).toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
    });

    it('reads the move in flight to a screen reader through the line\'s own value text, until the line is drawn', () => {
        const m = mounted(1, 0);
        expect(m.line()).not.toHaveAttribute('aria-valuetext');
        confirmDown(m);
        expect(m.line()).toHaveAttribute('aria-valuetext', 'Moving the build target line');
        m.moveTo(2);
        expect(m.line()).not.toHaveAttribute('aria-valuetext');
    });

    it('marks the move on the one pending-work spinner from the confirm until the line is drawn at its new place', () => {
        const api = { pending: false, markPending: jest.fn(), clearPending: jest.fn(), clearAll: jest.fn() };
        const post = jest.fn();
        const drag_at = (after: number): ReturnType<typeof dragAt> => dragAt(after, 0, post);
        const lines = (after: number): React.ReactElement => <PendingWorkProvider api={api}><BoardLines kinds={[WRITTEN]} drag={drag_at(after)} slot={drag_at(after).line_slot} /></PendingWorkProvider>;
        const view = render(lines(1));
        fireEvent.keyDown(screen.getByTestId('board-divider'), { key: 'ArrowDown' });
        fireEvent.keyDown(screen.getByTestId('board-divider'), { key: 'Enter' });
        fireEvent.click(screen.getByTestId('confirm-modal-ok'));
        expect(api.markPending).toHaveBeenCalledWith(`boardLineMove:${BOARD_PATH}`);
        expect(api.clearPending).not.toHaveBeenCalled();
        view.rerender(lines(2));
        expect(api.clearPending).toHaveBeenCalledWith(`boardLineMove:${BOARD_PATH}`);
    });

    it('reports a refused move under Warnings and nowhere beside the line', () => {
        const m = mounted(1, 0);
        confirmDown(m);
        reply('above_floor');
        expect(screen.queryByTestId('board-line-notice')).toBeNull();
        expect(m.line()).not.toHaveAttribute('aria-valuetext');
        expect(readFailures()).toEqual([expect.stringContaining('cannot go above')]);
    });

    it('reports a move that is saved only in the editor, which is not saved yet, under Warnings', () => {
        const m = mounted(1, 0);
        confirmDown(m);
        reply('moved_unsaved');
        expect(readFailures()).toEqual([expect.stringContaining('not saved yet')]);
    });

    it('reports once for a kanban board that draws one line per group, whichever line asked', () => {
        const post = jest.fn();
        const drag = dragAt(1, 0, post);
        render(<><BoardLines kinds={[WRITTEN]} drag={drag} slot={drag.line_slot} /><BoardLines kinds={[WRITTEN]} drag={drag} slot={drag.line_slot} /></>);
        const asker = screen.getAllByTestId('board-divider')[1];
        fireEvent.keyDown(asker, { key: 'ArrowDown' });
        fireEvent.keyDown(asker, { key: 'Enter' });
        fireEvent.click(screen.getByTestId('confirm-modal-ok'));
        reply('above_floor');
        expect(readFailures()).toHaveLength(1);
    });

    it('reports a move that is not drawn within a few seconds as lost, and clears the pending mark', () => {
        jest.useFakeTimers();
        try {
            const m = mounted(1, 0);
            confirmDown(m);
            act(() => { jest.advanceTimersByTime(5000); });
            expect(readFailures()).toEqual([]);
            act(() => { jest.advanceTimersByTime(1500); });
            expect(readFailures()).toEqual([expect.stringContaining('could not be moved')]);
            expect(m.line()).not.toHaveAttribute('aria-valuetext');
        } finally {
            jest.useRealTimers();
        }
    });

    it('clears the board\'s earlier failure when its next move lands', () => {
        const m = mounted(1, 0);
        confirmDown(m);
        reply('above_floor');
        expect(readFailures()).toHaveLength(1);
        fireEvent.keyDown(m.line(), { key: 'ArrowDown' });
        fireEvent.keyDown(m.line(), { key: 'Enter' });
        fireEvent.click(screen.getByTestId('confirm-modal-ok'));
        m.moveTo(2);
        expect(readFailures()).toEqual([]);
    });
});
