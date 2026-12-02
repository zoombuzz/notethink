import { act, renderHook } from '@testing-library/react';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { PendingWorkProvider } from '../hooks/PendingWorkContext';
import type { UsePendingWorkApi } from '../hooks/usePendingWork';
import type { ActivityBoardLines } from '../types/AgentActivity';
import { recordBoardLineFailure, resetBoardLineMoves, useBoardLineFailures, useBuildLineControls } from './buildlinehooks';
import { buildLineDragFor, type BuildLineDrag } from './boardlineops';

const BOARD_PATH = 'demo/docstech/users/dev/todo.md';
const OTHER_PATH = 'demo/docstech/users/other/todo.md';

function board(path = BOARD_PATH): ActivityBoardLines {
    return { doc_path: path, story_ids: ['a', 'b', 'c'], story_titles: ['Alpha', 'Beta', 'Gamma'], build_after: 1, ship_after: 0, floor_after: 0 };
}

function dragAt(post: jest.Mock, path = BOARD_PATH): BuildLineDrag {
    const found = buildLineDragFor(['a', 'b', 'c'].map(id => ({ doc_path: path, id })), [board(path)], post);
    if (!found) { throw new Error('no drag'); }
    return found;
}

function makeApi(): UsePendingWorkApi & { markPending: jest.Mock; clearPending: jest.Mock } {
    return { pending: false, markPending: jest.fn(), clearPending: jest.fn(), clearAll: jest.fn() };
}

function wrapperFor(api: UsePendingWorkApi): (props: { children: ReactNode }) => ReactNode {
    return (props) => createElement(PendingWorkProvider, { api }, props.children);
}

afterEach(() => { resetBoardLineMoves(); jest.useRealTimers(); });

describe('the failed-move store', () => {
    it('holds one failure per board file, replaced by that board\'s next one and kept apart from another board\'s', () => {
        const { result } = renderHook(() => useBoardLineFailures());
        act(() => { recordBoardLineFailure(BOARD_PATH, 'above_floor'); });
        act(() => { recordBoardLineFailure(OTHER_PATH, 'unknown_board'); });
        expect(result.current.map(failure => failure.doc_path)).toEqual([BOARD_PATH, OTHER_PATH]);
        const first_id = result.current[0].id;
        act(() => { recordBoardLineFailure(BOARD_PATH, 'timeout'); });
        expect(result.current.map(failure => failure.doc_path)).toEqual([OTHER_PATH, BOARD_PATH]);
        expect(result.current[1].id).toBeGreaterThan(first_id);
        expect(result.current[1].message).toBe('The build target line could not be moved.');
    });

    it('is emptied by resetBoardLineMoves', () => {
        const { result } = renderHook(() => useBoardLineFailures());
        act(() => { recordBoardLineFailure(BOARD_PATH, 'above_floor'); });
        act(() => { resetBoardLineMoves(); });
        expect(result.current).toEqual([]);
    });
});

describe('useBuildLineControls over a move', () => {
    function confirmed(api = makeApi()): { api: ReturnType<typeof makeApi>; post: jest.Mock; controls: ReturnType<typeof renderHook<ReturnType<typeof useBuildLineControls>, unknown>> } {
        const post = jest.fn();
        const drag = dragAt(post);
        const controls = renderHook(() => useBuildLineControls(drag), { wrapper: wrapperFor(api) });
        return { api, post, controls };
    }

    function confirmMove(c: ReturnType<typeof confirmed>): void {
        act(() => { c.controls.result.current.handlers.onKeyDown({ key: 'ArrowDown', preventDefault: jest.fn() } as never); });
        act(() => { c.controls.result.current.handlers.onKeyDown({ key: 'Enter', preventDefault: jest.fn() } as never); });
        act(() => { c.controls.result.current.confirmMove(); });
    }

    it('marks the move on the pending-work spinner under a key for the board, and sends it', () => {
        const c = confirmed();
        confirmMove(c);
        expect(c.api.markPending).toHaveBeenCalledWith(`boardLineMove:${BOARD_PATH}`);
        expect(c.post).toHaveBeenCalledWith({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 2, after_id: 'b' });
        expect(c.controls.result.current.moving).toBe(true);
    });

    it('draws nothing of its own for the move: it carries no notice', () => {
        const c = confirmed();
        confirmMove(c);
        expect(c.controls.result.current).not.toHaveProperty('notice');
    });

    it('ends the mark and records the failure when the host refuses the move', () => {
        const c = confirmed();
        const failures = renderHook(() => useBoardLineFailures());
        confirmMove(c);
        act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'boardLineResult', doc_path: BOARD_PATH, code: 'above_floor', ok: false } })); });
        expect(c.api.clearPending).toHaveBeenCalledWith(`boardLineMove:${BOARD_PATH}`);
        expect(c.controls.result.current.moving).toBe(false);
        expect(failures.result.current).toHaveLength(1);
        expect(failures.result.current[0].message).toContain('cannot go above');
    });

    it('ignores a result for another board', () => {
        const c = confirmed();
        confirmMove(c);
        act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'boardLineResult', doc_path: OTHER_PATH, code: 'above_floor', ok: false } })); });
        expect(c.api.clearPending).not.toHaveBeenCalled();
        expect(c.controls.result.current.moving).toBe(true);
    });

    it('waits for the line to be drawn at the confirmed gap after a saved move, then clears the mark and the board\'s failure', () => {
        const api = makeApi();
        const post = jest.fn();
        let drag = dragAt(post);
        const c = renderHook(() => useBuildLineControls(drag), { wrapper: wrapperFor(api) });
        const failures = renderHook(() => useBoardLineFailures());
        act(() => { recordBoardLineFailure(BOARD_PATH, 'above_floor'); });
        act(() => { c.result.current.handlers.onKeyDown({ key: 'ArrowDown', preventDefault: jest.fn() } as never); });
        act(() => { c.result.current.handlers.onKeyDown({ key: 'Enter', preventDefault: jest.fn() } as never); });
        act(() => { c.result.current.confirmMove(); });
        act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'boardLineResult', doc_path: BOARD_PATH, code: 'moved', ok: true } })); });
        expect(c.result.current.moving).toBe(true);
        expect(failures.result.current).toHaveLength(1);
        drag = { ...drag, line_after: 2 };
        c.rerender();
        expect(c.result.current.moving).toBe(false);
        expect(api.clearPending).toHaveBeenCalledWith(`boardLineMove:${BOARD_PATH}`);
        expect(failures.result.current).toEqual([]);
    });

    it('takes a written line to have arrived once it begins elsewhere in its file, whatever count the group draws it at', () => {
        const api = makeApi();
        let drag: BuildLineDrag = { ...dragAt(jest.fn()), line_offset: 100 };
        const c = renderHook(() => useBuildLineControls(drag), { wrapper: wrapperFor(api) });
        act(() => { c.result.current.handlers.onKeyDown({ key: 'ArrowDown', preventDefault: jest.fn() } as never); });
        act(() => { c.result.current.handlers.onKeyDown({ key: 'Enter', preventDefault: jest.fn() } as never); });
        act(() => { c.result.current.confirmMove(); });
        // a group that lists the line at the confirmed count while the file still has it where it was has not seen it move
        drag = { ...drag, line_after: 2 };
        c.rerender();
        expect(c.result.current.moving).toBe(true);
        drag = { ...drag, line_after: 1, line_offset: 220 };
        c.rerender();
        expect(c.result.current.moving).toBe(false);
        expect(api.clearPending).toHaveBeenCalledWith(`boardLineMove:${BOARD_PATH}`);
    });

    it('records the move as lost, and ends the mark, when the line is not drawn within six seconds', () => {
        jest.useFakeTimers();
        const c = confirmed();
        const failures = renderHook(() => useBoardLineFailures());
        confirmMove(c);
        act(() => { jest.advanceTimersByTime(5900); });
        expect(failures.result.current).toEqual([]);
        act(() => { jest.advanceTimersByTime(200); });
        expect(failures.result.current).toHaveLength(1);
        expect(c.api.clearPending).toHaveBeenCalledWith(`boardLineMove:${BOARD_PATH}`);
    });

    it('keeps the wait when the line that confirmed it unmounts, so a line drawn in its place settles it', () => {
        const api = makeApi();
        const post = jest.fn();
        const first = renderHook(() => useBuildLineControls(dragAt(post)), { wrapper: wrapperFor(api) });
        act(() => { first.result.current.handlers.onKeyDown({ key: 'ArrowDown', preventDefault: jest.fn() } as never); });
        act(() => { first.result.current.handlers.onKeyDown({ key: 'Enter', preventDefault: jest.fn() } as never); });
        act(() => { first.result.current.confirmMove(); });
        first.unmount();
        const moved = { ...dragAt(post), line_after: 2 };
        const second = renderHook(() => useBuildLineControls(moved), { wrapper: wrapperFor(api) });
        expect(second.result.current.moving).toBe(false);
        expect(api.clearPending).toHaveBeenCalledWith(`boardLineMove:${BOARD_PATH}`);
    });

    it('reads a move in flight to a screen reader as the line\'s value text', () => {
        const c = confirmed();
        expect(c.controls.result.current.pending_text).toBeUndefined();
        confirmMove(c);
        expect(c.controls.result.current.pending_text).toBe('Moving the build target line');
    });

    it('presses without starting a text selection or a card drag', () => {
        const c = confirmed();
        const prevent = jest.fn();
        act(() => { c.controls.result.current.handlers.onPointerDown({ button: 0, pointerId: 1, preventDefault: prevent, currentTarget: { setPointerCapture: jest.fn() } } as never); });
        expect(prevent).toHaveBeenCalled();
        expect(c.controls.result.current.dragging).toBe(true);
    });
});
