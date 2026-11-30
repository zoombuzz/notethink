import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import BoardLines, { BoardLineDemand, BoardLinedBodyItems, boardLineLabel, withBoardLines } from './BoardLines';
import { resetActivitySnapshot, setActivitySnapshot } from '../../lib/activityhooks';
import type { ActivitySnapshot } from '../../lib/agentactivityops';
import type { ActivityBoardLines } from '../../types/AgentActivity';
import type { NoteDivider, NoteProps } from '../../types/NoteProps';

jest.mock('../notes/GenericNote', () => ({
    __esModule: true,
    default: (props: NoteProps) => <div data-testid={`note-${props.seq}`}>{props.headline_raw}</div>,
}));

const BOARD_PATH = 'demo/docstech/users/dev/todo.md';

function board(build_after: number, ship_after: number, states: ActivityBoardLines['story_states'] = ['unsent', 'unsent', 'unsent'], floor_after = ship_after): ActivityBoardLines {
    return { doc_path: BOARD_PATH, story_ids: ['a', 'b', 'c'], story_titles: ['Alpha', 'Beta', 'Gamma'], story_states: states, build_after, ship_after, floor_after };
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

afterEach(() => { resetActivitySnapshot(); });

describe('BoardLines', () => {
    it('draws a solid build line and a dashed ship line, each with its own accessible name and tooltip', () => {
        render(<BoardLines kinds={['ship', 'build']} />);
        const build = screen.getByTestId('board-line-build');
        const ship = screen.getByTestId('board-line-ship');
        expect(build).toHaveAttribute('role', 'separator');
        expect(build).toHaveAttribute('aria-label', boardLineLabel('build'));
        expect(build).toHaveAttribute('title', boardLineLabel('build'));
        expect(ship).toHaveAttribute('aria-label', boardLineLabel('ship'));
        expect(build.className).toContain('build');
        expect(ship.className).toContain('ship');
        expect(boardLineLabel('build')).not.toBe(boardLineLabel('ship'));
    });

    it('stacks both lines in one wrapper, in the order given', () => {
        render(<BoardLines kinds={['ship', 'build']} />);
        expect(screen.getByTestId('board-lines')).toHaveAttribute('data-board-lines', 'ship build');
        expect([...screen.getByTestId('board-lines').children].map(el => el.getAttribute('data-board-line'))).toEqual(['ship', 'build']);
    });

    it('draws the idle line solid with its own accessible name, tooltip and test id', () => {
        render(<BoardLines kinds={['idle']} />);
        const idle = screen.getByTestId('board-line-idle');
        expect(idle).toHaveAttribute('aria-label', boardLineLabel('idle'));
        expect(idle).toHaveAttribute('title', boardLineLabel('idle'));
        expect(idle.className).toContain('build');
        expect(idle.className).not.toContain('ship');
        expect(boardLineLabel('idle')).toContain('no work set');
        expect(boardLineLabel('idle')).not.toBe(boardLineLabel('build'));
    });

    it('overlays the gap at the top when given the top edge', () => {
        render(<BoardLines kinds={['idle']} edge="top" />);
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

    it('draws the build target line apart from the build line, never as the highlight line', () => {
        render(<BoardLines kinds={['build', divider('build target', true)]} />);
        const target = screen.getByTestId('board-divider');
        expect(target).toHaveAttribute('data-board-divider', 'build-target');
        expect(target.className).toContain('buildTarget');
        expect(target).toHaveAttribute('aria-label', boardLineLabel(divider('build target', true)));
        expect(target.className).not.toBe(screen.getByTestId('board-line-build').className);
        expect(screen.getByTestId('board-line-build').className).not.toContain('buildTarget');
    });

    it('is never a drag handle, even beside the build line', () => {
        const drag = { board: board(1, 0), item_count: 1, gaps: [], current: undefined, post_message: undefined };
        render(<BoardLines kinds={['build', divider('x')]} drag={drag} />);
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
        const { container } = render(<>{withBoardLines(items, [['build'], [], ['ship']], true)}</>);
        expect([...container.children].map(el => el.querySelector('[data-board-lines]')?.getAttribute('data-board-lines') ?? el.getAttribute('data-board-lines') ?? el.getAttribute('data-testid'))).toEqual(['build', 'a', 'b', 'ship']);
    });

    it('overlays the lines before the first item in a positioned parent, taking no room of their own', () => {
        const { container } = render(<>{withBoardLines(items, [['idle'], [], []], true)}</>);
        const first = container.firstElementChild!;
        expect(first.getAttribute('data-board-lines')).toBe('idle');
        expect(first.className).toContain('edgeTop');
    });

    it('stands the lines before the first item on a zero-height anchor outside a positioned parent', () => {
        const { container } = render(<>{withBoardLines(items, [['idle', 'ship'], [], []])}</>);
        const anchor = container.firstElementChild!;
        expect(anchor.className).toContain('topAnchor');
        expect(anchor.querySelector('[data-board-lines="idle ship"]')!.className).toContain('edgeTop');
        expect(anchor.nextElementSibling!.getAttribute('data-testid')).toBe('a');
    });

    it('lays a line between two items on a zero-size anchor, overlaying the gap so no item moves', () => {
        const { container } = render(<>{withBoardLines(items, [[], ['build'], []])}</>);
        const lines = container.querySelector('[data-board-lines="build"]')!;
        expect(lines.className).toContain('edgeGap');
        expect(lines.parentElement!.className).toContain('gapAnchor');
        expect([...container.children].map(el => el.className.includes('gapAnchor') ? 'anchor' : el.getAttribute('data-testid'))).toEqual(['a', 'anchor', 'b']);
    });

    it('overlays the last gap the same way, after the final item', () => {
        const { container } = render(<>{withBoardLines(items, [[], [], ['ship', 'idle']])}</>);
        const last = container.lastElementChild!;
        expect(last.className).toContain('gapAnchor');
        expect(last.querySelector('[data-board-lines="ship idle"]')!.className).toContain('edgeGap');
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

    it('draws both lines among a board\'s stories once the snapshot lands', () => {
        const { container } = render(<BoardLinedBodyItems note={body()} />);
        expect(screen.queryByTestId('board-lines')).toBeNull();
        seed([board(3, 1)]);
        expect([...container.children].map(el => el.querySelector('[data-board-lines]')?.getAttribute('data-board-lines') ?? el.getAttribute('data-testid'))).toEqual(['note-1', 'ship', 'note-2', 'note-3', 'build']);
    });

    it('draws the idle line at the top, on an anchor above the first story, when the board has nothing to build', () => {
        const { container } = render(<BoardLinedBodyItems note={body()} />);
        seed([board(0, 0)]);
        expect(container.firstElementChild!.querySelector('[data-board-lines="idle"]')).not.toBeNull();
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
    function mounted(states: ActivityBoardLines['story_states'], build_after: number, ship_after: number, floor_after = ship_after): { post: jest.Mock; container: HTMLElement } {
        const post = jest.fn();
        const note = { ...story(0, 'Board'), children_body: [story(1, 'A'), story(2, 'B'), story(3, 'C')], handlers: { postMessage: post }, display_options: { view_id: 'v' } } as unknown as NoteProps;
        const { container } = render(<BoardLinedBodyItems note={note} />);
        seed([board(build_after, ship_after, states, floor_after)]);
        return { post, container };
    }

    it('is a focusable separator carrying the range of positions it may take', () => {
        mounted(['built', 'unsent', 'unsent'], 2, 1);
        const line = screen.getByTestId('board-line-build');
        expect(line).toHaveAttribute('tabindex', '0');
        expect(line).toHaveAttribute('aria-valuemin', '1');
        expect(line).toHaveAttribute('aria-valuemax', '3');
        expect(line).toHaveAttribute('aria-valuenow', '2');
    });

    it('leaves the ship line fixed', () => {
        mounted(['built', 'unsent', 'unsent'], 2, 1);
        expect(screen.getByTestId('board-line-ship')).not.toHaveAttribute('tabindex');
    });

    it('moves by key to a pending gap, and asks before anything is sent, naming how many stories it will build', () => {
        const { post } = mounted(['built', 'unsent', 'unsent'], 1, 1);
        const line = screen.getByTestId('board-line-idle');
        fireEvent.keyDown(line, { key: 'ArrowDown' });
        expect(line).toHaveAttribute('aria-valuetext', '1 story will be built.');
        fireEvent.keyDown(line, { key: 'ArrowDown' });
        expect(line).toHaveAttribute('aria-valuetext', '2 stories will be built.');
        expect(post).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'boardLineMove' }));
        fireEvent.keyDown(line, { key: 'Enter' });
        expect(screen.getByTestId('confirm-modal')).toHaveAttribute('open');
        expect(screen.getByText('2 stories will be built.')).toBeInTheDocument();
        expect(post).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'boardLineMove' }));
    });

    it('sends the move to the host only once confirmed, naming the board and the drop', () => {
        const { post } = mounted(['built', 'unsent', 'unsent'], 1, 1);
        const line = screen.getByTestId('board-line-idle');
        fireEvent.keyDown(line, { key: 'ArrowDown' });
        fireEvent.keyDown(line, { key: 'Enter' });
        fireEvent.click(screen.getByTestId('confirm-modal-ok'));
        expect(post).toHaveBeenCalledWith({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 2 });
        expect(screen.queryByTestId('confirm-modal')).toBeNull();
    });

    it('sends nothing when the confirmation is cancelled', () => {
        const { post } = mounted(['built', 'unsent', 'unsent'], 1, 1);
        const line = screen.getByTestId('board-line-idle');
        fireEvent.keyDown(line, { key: 'End' });
        fireEvent.keyDown(line, { key: 'Enter' });
        fireEvent.click(screen.getByTestId('confirm-modal-cancel'));
        expect(post).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'boardLineMove' }));
    });

    it('names a parked story the move will not build', () => {
        mounted(['built', 'parked', 'unsent'], 1, 1);
        const line = screen.getByTestId('board-line-idle');
        fireEvent.keyDown(line, { key: 'End' });
        fireEvent.keyDown(line, { key: 'Enter' });
        expect(screen.getByText(/1 story will be built\. .*Beta/)).toBeInTheDocument();
    });

    it('cannot go above the ship line, and Escape drops a pending move', () => {
        const { post } = mounted(['built', 'unsent', 'unsent'], 2, 1);
        const line = screen.getByTestId('board-line-build');
        fireEvent.keyDown(line, { key: 'Home' });
        fireEvent.keyDown(line, { key: 'ArrowUp' });
        expect(line).toHaveAttribute('aria-valuetext', 'No story will be built.');
        fireEvent.keyDown(line, { key: 'Escape' });
        expect(line).not.toHaveAttribute('aria-valuetext');
        fireEvent.keyDown(line, { key: 'Enter' });
        expect(screen.queryByTestId('confirm-modal')).toBeNull();
        expect(post).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'boardLineMove' }));
    });

    it('does not open a confirmation for a move to where the line already is', () => {
        mounted(['built', 'unsent', 'unsent'], 2, 1);
        const line = screen.getByTestId('board-line-build');
        fireEvent.keyDown(line, { key: 'ArrowUp' });
        fireEvent.keyDown(line, { key: 'ArrowDown' });
        fireEvent.keyDown(line, { key: 'Enter' });
        expect(screen.queryByTestId('confirm-modal')).toBeNull();
    });

    it('says why the host could not make a move, to the line that asked', () => {
        const { post } = mounted(['built', 'unsent', 'unsent'], 1, 1);
        const line = screen.getByTestId('board-line-idle');
        act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'boardLineResult', doc_path: BOARD_PATH, code: 'above_floor', ok: false } })); });
        expect(screen.queryByTestId('board-line-notice')).toBeNull();
        fireEvent.keyDown(line, { key: 'ArrowDown' });
        fireEvent.keyDown(line, { key: 'Enter' });
        fireEvent.click(screen.getByTestId('confirm-modal-ok'));
        expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'boardLineMove' }));
        act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'boardLineResult', doc_path: BOARD_PATH, code: 'above_floor', ok: false } })); });
        expect(screen.getByTestId('board-line-notice')).toHaveTextContent('cannot go above');
        act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'boardLineResult', doc_path: 'other/todo.md', code: 'write_failed', ok: false } })); });
        expect(screen.getByTestId('board-line-notice')).toHaveTextContent('cannot go above');
    });
});
