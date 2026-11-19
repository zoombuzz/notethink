import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent, RefObject } from "react";
import { boardLineFailureMessage, buildConfirmMessage, gapCentres, nearestGap, stepGap, type AxisSpan } from "./boardlinedragops";
import { previewBuildMove, type BuildLineDrag, type BuildLineGap } from "./boardlineops";

/**
 * The controls of a draggable build line: a pointer drag and the keyboard, to the same outcome (workspace
 * PATTERNS.md > Accessible drag and resize affordances). Either picks a gap and shows a ghost line there;
 * releasing the drag or pressing Enter asks for confirmation, and only a confirmed move is sent to the
 * host. The real line never moves while a drag is under way, because moving it would remove the element
 * holding the pointer capture.
 */

export const BOARD_LINE_MESSAGE_MOVE = 'boardLineMove';
export const BOARD_LINE_RESULT_MESSAGE_TYPE = 'boardLineResult';

// the board whose line should take focus when it is next drawn, since a confirmed move redraws the line in its new gap
let refocus_doc_path: string | undefined;

export interface BuildLineControls {
    line_ref: RefObject<HTMLDivElement | null>;
    ghost: { offset: number; horizontal: boolean } | undefined;
    pending_text: string | undefined;
    dragging: boolean;
    confirm: { gap: BuildLineGap; count: number; parked: string[] } | undefined;
    notice: string | undefined;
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
    const { count, parked } = previewBuildMove(drag.board, gap.after);
    return buildConfirmMessage(count, parked);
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
    const [notice, setNotice] = useState<string | undefined>(undefined);
    // set while this line has a move in flight, so only the line that asked is told how it went
    const awaiting_ref = useRef(false);
    const doc_path = drag.board.doc_path;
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
            if (!data || data.type !== BOARD_LINE_RESULT_MESSAGE_TYPE || data.doc_path !== doc_path || !awaiting_ref.current) { return; }
            awaiting_ref.current = false;
            setNotice(data.code === 'moved' ? undefined : boardLineFailureMessage(String(data.code)));
        };
        window.addEventListener('message', listener);
        return () => window.removeEventListener('message', listener);
    }, [doc_path]);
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
        if (gap && gap.after !== drag.board.build_after) { setConfirmGap(gap); }
    }, [clear, drag]);
    function handlePointerDown(event: PointerEvent<HTMLDivElement>): void {
        if (event.button !== 0) { return; }
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setDragging(true);
        setNotice(undefined);
        setPending(drag.current);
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
        setNotice(undefined);
        const next = stepGap(drag.gaps, (pending ?? drag.current)?.after ?? drag.board.build_after, step);
        // a key past the first or last gap leaves the line where it is
        if (next) { choose(next); }
    }
    const confirmMove = useCallback((): void => {
        if (!confirm_gap) { return; }
        refocus_doc_path = doc_path;
        awaiting_ref.current = true;
        drag.post_message?.({ type: BOARD_LINE_MESSAGE_MOVE, doc_path, after: confirm_gap.after });
        setConfirmGap(undefined);
    }, [confirm_gap, doc_path, drag]);
    const cancelMove = useCallback((): void => { setConfirmGap(undefined); }, []);
    return {
        line_ref,
        ghost: pending && pending.after !== drag.board.build_after ? ghost : undefined,
        pending_text: pending && pending.after !== drag.board.build_after ? pendingText(drag, pending) : undefined,
        dragging,
        confirm: confirm_gap ? { gap: confirm_gap, ...previewBuildMove(drag.board, confirm_gap.after) } : undefined,
        notice,
        handlers: { onPointerDown: handlePointerDown, onPointerMove: handlePointerMove, onPointerUp: handlePointerUp, onPointerCancel: clear, onKeyDown: handleKeyDown },
        confirmMove,
        cancelMove,
    };
}
