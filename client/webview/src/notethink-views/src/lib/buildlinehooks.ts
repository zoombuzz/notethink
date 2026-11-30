import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent, RefObject } from "react";
import { boardLineFailureMessage, buildConfirmMessage, buildMovedMessage, gapCentres, nearestGap, stepGap, storyAboveDrop, type AxisSpan } from "./boardlinedragops";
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

// how long a confirmed move may take to be drawn before it is reported as not moved, and how long the message stays
const MOVE_ARRIVAL_TIMEOUT_MS = 6000;
const MOVED_NOTICE_MS = 5000;

/**
 * A confirmed move that is not yet drawn, by board path. The line remounts in another slot (or from the top line to a
 * written one) when it moves, so the wait lives here beside refocus_doc_path rather than in the component.
 * - after: the number of stories the line will sit below once drawn
 * - moved_message: what to say once it is drawn there
 * - started: when the move was confirmed, in epoch milliseconds
 */
interface MoveInFlight {
    after: number;
    moved_message: string;
    started: number;
}
const moves_in_flight = new Map<string, MoveInFlight>();
// the lines drawn for a board (a kanban board draws one per column), told when its wait starts or ends
const flight_listeners = new Set<() => void>();
// the line that confirmed each board's move in flight, so a refusal is told beside it and not beside another column's line
const move_initiators = new Map<string, object>();

/**
 * What a board's last move said, by board path, held here and not in the line that settled it: the board
 * redraws its lines when the moved line is drawn, so the line that told it may be gone a moment later.
 * - text: the message
 * - owner: the line drawing it, or undefined once that line has gone, when the next line to draw takes it over
 */
interface BoardLineNotice {
    text: string;
    owner: object | undefined;
}
const board_notices = new Map<string, BoardLineNotice>();
const notice_timers = new Map<string, ReturnType<typeof setTimeout>>();

// says or clears a board's notice for `hold_ms` (until cleared when none is given), beside the line `owner`
function setBoardNotice(doc_path: string, text: string | undefined, owner: object | undefined, hold_ms?: number): void {
    clearTimeout(notice_timers.get(doc_path));
    notice_timers.delete(doc_path);
    if (text === undefined) { board_notices.delete(doc_path); } else { board_notices.set(doc_path, { text, owner }); }
    if (text !== undefined && hold_ms !== undefined) { notice_timers.set(doc_path, setTimeout(() => { setBoardNotice(doc_path, undefined, undefined); }, hold_ms)); }
    flight_listeners.forEach(listener => { listener(); });
}

/** forgets every board's wait and notice, which live beyond any one line, so a test starts from a board nobody has moved */
export function resetBoardLineMoves(): void {
    moves_in_flight.clear();
    move_initiators.clear();
    board_notices.clear();
    notice_timers.forEach(timer => { clearTimeout(timer); });
    notice_timers.clear();
}

// starts or ends a board's wait and redraws every line of that board
function setMoveInFlight(doc_path: string, flight: MoveInFlight | undefined): void {
    if (flight) { moves_in_flight.set(doc_path, flight); } else { moves_in_flight.delete(doc_path); move_initiators.delete(doc_path); }
    flight_listeners.forEach(listener => { listener(); });
}

export interface BuildLineControls {
    line_ref: RefObject<HTMLDivElement | null>;
    ghost: { offset: number; horizontal: boolean } | undefined;
    pending_text: string | undefined;
    dragging: boolean;
    confirm: { gap: BuildLineGap; message: string } | undefined;
    notice: string | undefined;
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
    // bumped whenever the move in flight changes, so the line draws or drops its spinner
    const [, setFlightTick] = useState(0);
    const self_ref = useRef<object>({});
    const doc_path = drag.board.doc_path;
    const in_flight = moves_in_flight.get(doc_path);
    const told_notice = board_notices.get(doc_path);
    const settle = useCallback((text: string | undefined, hold_ms?: number): void => {
        setMoveInFlight(doc_path, undefined);
        setBoardNotice(doc_path, text, self_ref.current, hold_ms);
    }, [doc_path]);
    useEffect(() => {
        const listener = (): void => { setFlightTick(tick => tick + 1); };
        flight_listeners.add(listener);
        // a line mounted in the same commit that ends the wait missed the notification, so it reads the wait afresh
        listener();
        const self = self_ref.current;
        return () => {
            flight_listeners.delete(listener);
            // a line that unmounts hands the telling to whichever line is drawn next
            if (move_initiators.get(doc_path) === self) { move_initiators.delete(doc_path); }
            const told = board_notices.get(doc_path);
            if (told?.owner === self) { board_notices.set(doc_path, { ...told, owner: undefined }); flight_listeners.forEach(listener => { listener(); }); }
        };
    }, [doc_path]);
    // a notice whose line has gone is taken over by the first line drawn after it
    useEffect(() => {
        const told = board_notices.get(doc_path);
        if (told && told.owner === undefined) { board_notices.set(doc_path, { ...told, owner: self_ref.current }); flight_listeners.forEach(listener => { listener(); }); }
    });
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
            const initiator = move_initiators.get(doc_path);
            if (initiator && initiator !== self_ref.current) { return; }
            // a saved move waits for the line to be drawn; anything else is told now
            if (data.code !== 'moved') { settle(boardLineFailureMessage(String(data.code))); }
        };
        window.addEventListener('message', listener);
        return () => window.removeEventListener('message', listener);
    }, [doc_path, settle]);
    useEffect(() => {
        const flight = moves_in_flight.get(doc_path);
        if (flight && !drag.insert && drag.line_after === flight.after) { settle(flight.moved_message, MOVED_NOTICE_MS); }
    }, [doc_path, drag.insert, drag.line_after, settle]);
    useEffect(() => {
        const flight = moves_in_flight.get(doc_path);
        if (!flight) { return undefined; }
        const timer = setTimeout(() => {
            if (moves_in_flight.get(doc_path) === flight) { settle(boardLineFailureMessage('timeout')); }
        }, Math.max(0, flight.started + MOVE_ARRIVAL_TIMEOUT_MS - Date.now()));
        return () => { clearTimeout(timer); };
    }, [doc_path, in_flight, settle]);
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
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setDragging(true);
        setBoardNotice(doc_path, undefined, undefined);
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
        setBoardNotice(doc_path, undefined, undefined);
        const next = stepGap(drag.gaps, (pending ?? drag.current)?.after ?? drag.line_after, step);
        // a key past the first or last gap leaves the line where it is
        if (next) { choose(next); }
    }
    const confirmMove = useCallback((): void => {
        if (!confirm_gap) { return; }
        refocus_doc_path = doc_path;
        move_initiators.set(doc_path, self_ref.current);
        const title = storyAboveDrop(drag.board, confirm_gap.after);
        setMoveInFlight(doc_path, { after: confirm_gap.after, moved_message: buildMovedMessage(title), started: Date.now() });
        setBoardNotice(doc_path, undefined, undefined);
        drag.post_message?.({ type: BOARD_LINE_MESSAGE_MOVE, doc_path, after: confirm_gap.after, after_id: confirm_gap.after === 0 ? '' : drag.board.story_ids[confirm_gap.after - 1], ...(drag.insert ? { insert: true } : {}) });
        setConfirmGap(undefined);
    }, [confirm_gap, doc_path, drag]);
    const cancelMove = useCallback((): void => { setConfirmGap(undefined); }, []);
    return {
        line_ref,
        ghost: pending && (drag.insert || pending.after !== drag.line_after) ? ghost : undefined,
        pending_text: pending && (drag.insert || pending.after !== drag.line_after) ? pendingText(drag, pending) : undefined,
        dragging,
        confirm: confirm_gap ? { gap: confirm_gap, message: buildConfirmMessage(storyAboveDrop(drag.board, confirm_gap.after)) } : undefined,
        notice: told_notice?.owner === self_ref.current ? told_notice.text : undefined,
        moving: in_flight !== undefined,
        handlers: { onPointerDown: handlePointerDown, onPointerMove: handlePointerMove, onPointerUp: handlePointerUp, onPointerCancel: clear, onKeyDown: handleKeyDown },
        confirmMove,
        cancelMove,
    };
}
