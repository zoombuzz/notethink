import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { KeyboardEvent, PointerEvent, RefObject } from "react";
import { usePendingWorkContext } from "../hooks/PendingWorkContext";
import { boardLineFailureMessage, buildConfirmMessage, buildMovingLabel, gapCentres, nearestGap, stepGap, storyAboveDrop, type AxisSpan } from "./boardlinedragops";
import type { BuildLineDrag, BuildLineGap } from "./boardlineops";

/**
 * The controls of the draggable build target line: a pointer drag and the keyboard, to the same outcome (workspace
 * PATTERNS.md > Accessible drag and resize affordances). Either picks a gap and shows a ghost line there;
 * releasing the drag or pressing Enter asks for confirmation, and only a confirmed move is sent to the
 * host. The real line never moves while a drag is under way, because moving it would remove the element
 * holding the pointer capture.
 */

export const BOARD_LINE_MESSAGE_MOVE = 'boardLineMove';
export const BOARD_LINE_RESULT_MESSAGE_TYPE = 'boardLineResult';

// the board whose line should take focus when it is next drawn, since a confirmed move redraws the line in its new gap
let refocus_doc_path: string | undefined;

// how long a confirmed move may take to be drawn before it is reported as not moved
const MOVE_ARRIVAL_TIMEOUT_MS = 6000;

/**
 * A confirmed move that is not yet drawn, by board path. The line remounts in another slot (or from the top line to a
 * written one) when it moves, so the wait lives here beside refocus_doc_path rather than in the component.
 * - after: the number of stories the line will sit below once drawn
 * - from_offset: where the written line began in its file when the move was confirmed, undefined for a line not yet written
 * - release: ends the move's mark on the pending-work spinner
 * - timer: reports the move as lost when it is not drawn in time
 */
interface MoveInFlight {
    after: number;
    from_offset: number | undefined;
    release: () => void;
    timer: ReturnType<typeof setTimeout>;
}
const moves_in_flight = new Map<string, MoveInFlight>();
// the lines drawn for a board (a kanban board draws one per column), told when its wait starts or ends
const flight_listeners = new Set<() => void>();

/**
 * A move the host refused, or that was never drawn, shown under Warnings. One per board file, replaced by the
 * board's next failure and cleared when the board's next move lands.
 * - id: rises with every failure, so a view can tell a new one from one it already showed
 * - doc_path: the board file the move was for, which a folder board holds several of
 */
export interface BoardLineFailure {
    id: number;
    doc_path: string;
    message: string;
}
let failure_seq = 0;
let failures: ReadonlyArray<BoardLineFailure> = [];
const failure_listeners = new Set<() => void>();

function setFailures(next: ReadonlyArray<BoardLineFailure>): void {
    failures = next;
    failure_listeners.forEach(listener => { listener(); });
}

function subscribeFailures(listener: () => void): () => void {
    failure_listeners.add(listener);
    return () => { failure_listeners.delete(listener); };
}

/** the failed moves of the boards a view shows, in the order they failed, read by the toolbar's Warnings tab and its drawer */
export function useBoardLineFailures(): ReadonlyArray<BoardLineFailure> {
    return useSyncExternalStore(subscribeFailures, () => failures);
}

// ends a board's wait and redraws every line of that board
function endFlight(doc_path: string): MoveInFlight | undefined {
    const flight = moves_in_flight.get(doc_path);
    if (!flight) { return undefined; }
    clearTimeout(flight.timer);
    moves_in_flight.delete(doc_path);
    flight.release();
    flight_listeners.forEach(listener => { listener(); });
    return flight;
}

/** reports a board's failed move under Warnings, replacing that board's earlier failure; `code` is the host's reason, or `timeout` for a move never drawn */
export function recordBoardLineFailure(doc_path: string, code: string): void {
    failure_seq += 1;
    setFailures([...failures.filter(failure => failure.doc_path !== doc_path), { id: failure_seq, doc_path, message: boardLineFailureMessage(code) }]);
}

// settles a board's move: a failure code reports it under Warnings, none clears the board's earlier failure
function settleMove(doc_path: string, failure_code?: string): void {
    if (!endFlight(doc_path)) { return; }
    if (failure_code !== undefined) {
        recordBoardLineFailure(doc_path, failure_code);
        return;
    }
    const others = failures.filter(failure => failure.doc_path !== doc_path);
    if (others.length !== failures.length) { setFailures(others); }
}

// starts a board's wait for its confirmed move to be drawn, ending any wait it had
function startFlight(doc_path: string, after: number, from_offset: number | undefined, release: () => void): void {
    endFlight(doc_path);
    const timer = setTimeout(() => { settleMove(doc_path, 'timeout'); }, MOVE_ARRIVAL_TIMEOUT_MS);
    moves_in_flight.set(doc_path, { after, from_offset, release, timer });
    flight_listeners.forEach(listener => { listener(); });
}

/** forgets every board's wait and failure, which live beyond any one line, so a test starts from a board nobody has moved */
export function resetBoardLineMoves(): void {
    moves_in_flight.forEach(flight => { clearTimeout(flight.timer); });
    moves_in_flight.clear();
    failure_seq = 0;
    setFailures([]);
}

export interface BuildLineControls {
    line_ref: RefObject<HTMLDivElement | null>;
    ghost: { offset: number; horizontal: boolean } | undefined;
    pending_text: string | undefined;
    dragging: boolean;
    confirm: { gap: BuildLineGap; message: string } | undefined;
    moving: boolean;
    handlers: {
        onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
        onPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
        onPointerUp: (event: PointerEvent<HTMLDivElement>) => void;
        onPointerCancel: () => void;
        onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
    };
    confirmMove: () => void;
    cancelMove: () => void;
}

/*
 * Whether the line is drawn where a move in flight sent it. A line written in the file has moved once its text
 * begins somewhere else, which every group of a folder board sees alike; a line known only from the host's
 * snapshot has moved once the snapshot counts the confirmed gap.
 */
function lineArrived(drag: BuildLineDrag, flight: MoveInFlight): boolean {
    if (drag.insert) { return false; }
    return drag.line_offset !== undefined ? drag.line_offset !== flight.from_offset : drag.line_after === flight.after;
}

// the items of the line's group that are on the page, by their index in the group's list
function measureItems(line: HTMLElement, item_count: number, horizontal: boolean): Map<number, AxisSpan> {
    const spans = new Map<number, AxisSpan>();
    const container = line.closest('[data-column-cards]');
    if (!container) { return spans; }
    const span_of = (el: Element): AxisSpan => {
        const box = el.getBoundingClientRect();
        return horizontal ? { start: box.left, end: box.right } : { start: box.top, end: box.bottom };
    };
    const rows = container.querySelectorAll('[data-board-row]');
    if (rows.length > 0) {
        rows.forEach(row => { spans.set(Number(row.getAttribute('data-board-row')), span_of(row)); });
        return spans;
    }
    const cards = container.querySelectorAll('[data-column-card-id]');
    if (cards.length === item_count) { cards.forEach((card, index) => { spans.set(index, span_of(card)); }); }
    return spans;
}

// how far along its axis a gap's middle lies from the line, undefined when the gap cannot be measured
function offsetOf(line: HTMLElement, drag: BuildLineDrag, gap: BuildLineGap, horizontal: boolean): number | undefined {
    const centre = gapCentres(measureItems(line, drag.item_count, horizontal), drag.item_count, horizontal).get(gap.slot);
    if (centre === undefined) { return undefined; }
    const box = line.getBoundingClientRect();
    return centre - (horizontal ? (box.left + box.right) / 2 : (box.top + box.bottom) / 2);
}

// the line's value as a screen reader reads it while a move is pending
function pendingText(drag: BuildLineDrag, gap: BuildLineGap): string {
    return buildConfirmMessage(storyAboveDrop(drag.board, gap.after));
}

// the keys that step the line, by the way the group lays its cards along
function stepFor(key: string, horizontal: boolean): 'up' | 'down' | 'first' | 'last' | undefined {
    if (key === 'Home') { return 'first'; }
    if (key === 'End') { return 'last'; }
    if (key === (horizontal ? 'ArrowLeft' : 'ArrowUp')) { return 'up'; }
    if (key === (horizontal ? 'ArrowRight' : 'ArrowDown')) { return 'down'; }
    return undefined;
}

// eslint-disable-next-line max-lines-per-function -- tracked: function-decomposition-wave2
export function useBuildLineControls(drag: BuildLineDrag): BuildLineControls {
    const line_ref = useRef<HTMLDivElement>(null);
    const [pending, setPending] = useState<BuildLineGap | undefined>(undefined);
    const [dragging, setDragging] = useState(false);
    const [ghost, setGhost] = useState<{ offset: number; horizontal: boolean } | undefined>(undefined);
    const [confirm_gap, setConfirmGap] = useState<BuildLineGap | undefined>(undefined);
    // bumped whenever the move in flight changes, so the line reads its wait afresh
    const [, setFlightTick] = useState(0);
    const { markPending, clearPending } = usePendingWorkContext();
    const doc_path = drag.board.doc_path;
    const in_flight = moves_in_flight.get(doc_path);
    useEffect(() => {
        const listener = (): void => { setFlightTick(tick => tick + 1); };
        flight_listeners.add(listener);
        // a line mounted in the same commit that ends the wait missed the notification, so it reads the wait afresh
        listener();
        return () => { flight_listeners.delete(listener); };
    }, [doc_path]);
    const horizontal = (): boolean => !!line_ref.current?.closest('[data-orientation="rows"]');
    useLayoutEffect(() => {
        if (refocus_doc_path === doc_path) {
            refocus_doc_path = undefined;
            line_ref.current?.focus();
        }
    }, [doc_path]);
    useEffect(() => {
        const listener = (event: MessageEvent): void => {
            const data = event.data as Record<string, unknown> | null;
            if (!data || data.type !== BOARD_LINE_RESULT_MESSAGE_TYPE || data.doc_path !== doc_path || !moves_in_flight.has(doc_path)) { return; }
            // a saved move waits for the line to be drawn; anything else is reported now
            if (data.code !== 'moved') { settleMove(doc_path, String(data.code)); }
        };
        window.addEventListener('message', listener);
        return () => window.removeEventListener('message', listener);
    }, [doc_path]);
    useEffect(() => {
        const flight = moves_in_flight.get(doc_path);
        if (flight && lineArrived(drag, flight)) { settleMove(doc_path); }
    }, [drag, in_flight, doc_path]);
    const choose = useCallback((gap: BuildLineGap | undefined): void => {
        setPending(gap);
        const line = line_ref.current;
        const is_horizontal = !!line?.closest('[data-orientation="rows"]');
        const offset = gap && line ? offsetOf(line, drag, gap, is_horizontal) : undefined;
        setGhost(offset === undefined ? undefined : { offset, horizontal: is_horizontal });
    }, [drag]);
    const clear = useCallback((): void => {
        setPending(undefined);
        setGhost(undefined);
        setDragging(false);
    }, []);
    const ask = useCallback((gap: BuildLineGap | undefined): void => {
        clear();
        if (gap && (drag.insert || gap.after !== drag.line_after)) { setConfirmGap(gap); }
    }, [clear, drag]);
    function handlePointerDown(event: PointerEvent<HTMLDivElement>): void {
        if (event.button !== 0) { return; }
        // a press on the line is a drag of the line, never a text selection or a card drag
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setDragging(true);
        // a line not yet in the file has no gap of its own to confirm, so a press that goes nowhere asks nothing
        setPending(drag.insert ? undefined : drag.current);
    }
    function handlePointerMove(event: PointerEvent<HTMLDivElement>): void {
        const line = line_ref.current;
        if (!dragging || !line) { return; }
        const is_horizontal = horizontal();
        const centres = gapCentres(measureItems(line, drag.item_count, is_horizontal), drag.item_count, is_horizontal);
        choose(nearestGap(centres, drag.gaps, is_horizontal ? event.clientX : event.clientY));
    }
    function handlePointerUp(event: PointerEvent<HTMLDivElement>): void {
        if (!dragging) { return; }
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        ask(pending);
    }
    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
        if (event.key === 'Escape' && (pending || dragging)) {
            event.preventDefault();
            clear();
            return;
        }
        if (event.key === 'Enter' && pending) {
            event.preventDefault();
            ask(pending);
            return;
        }
        const step = stepFor(event.key, horizontal());
        if (!step) { return; }
        event.preventDefault();
        const next = stepGap(drag.gaps, (pending ?? drag.current)?.after ?? drag.line_after, step);
        // a key past the first or last gap leaves the line where it is
        if (next) { choose(next); }
    }
    const confirmMove = useCallback((): void => {
        if (!confirm_gap) { return; }
        refocus_doc_path = doc_path;
        const key = `boardLineMove:${doc_path}`;
        markPending(key);
        startFlight(doc_path, confirm_gap.after, drag.line_offset, () => { clearPending(key); });
        drag.post_message?.({ type: BOARD_LINE_MESSAGE_MOVE, doc_path, after: confirm_gap.after, after_id: confirm_gap.after === 0 ? '' : drag.board.story_ids[confirm_gap.after - 1], ...(drag.insert ? { insert: true } : {}) });
        setConfirmGap(undefined);
    }, [confirm_gap, doc_path, drag, markPending, clearPending]);
    const cancelMove = useCallback((): void => { setConfirmGap(undefined); }, []);
    return {
        line_ref,
        ghost: pending && (drag.insert || pending.after !== drag.line_after) ? ghost : undefined,
        pending_text: pending && (drag.insert || pending.after !== drag.line_after) ? pendingText(drag, pending) : in_flight ? buildMovingLabel() : undefined,
        dragging,
        confirm: confirm_gap ? { gap: confirm_gap, message: buildConfirmMessage(storyAboveDrop(drag.board, confirm_gap.after)) } : undefined,
        moving: in_flight !== undefined,
        handlers: { onPointerDown: handlePointerDown, onPointerMove: handlePointerMove, onPointerUp: handlePointerUp, onPointerCancel: clear, onKeyDown: handleKeyDown },
        confirmMove,
        cancelMove,
    };
}
