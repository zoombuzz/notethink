import { useEffect, useRef } from 'react';
import { ACTION_TRAY_ATTRIBUTE, findBodyItemElement, kanbanDraggableId } from './noteops';
import { scrollVirtualGroupToNoteId } from './virtualScrollRegistry';
import { caretFrameCause, scrollForCause, userFocusFrameCause, type ScrollCause } from './scrollops';
import type { NoteDisplayOptions, TextSelection } from '../types/NoteProps';

// small extra so the story sits clear of the sticky header rather than flush against it
const SCROLL_OCCLUDER_BUFFER_PX = 8;
/**
 * The focused/selected story draws a ring (offset 6px + 2px width, 8px when nested) that
 * getBoundingClientRect excludes; reserve this much clearance so it's never clipped against a
 * scroll container's edge.
 */
const SCROLL_FOCUS_RING_PX = 12;

/** Nearest scrollable ancestor of `el` along `axis`; falls back to the document scroller. */
export function findScrollParent(el: HTMLElement, axis: 'x' | 'y'): HTMLElement {
    const overflow_prop = axis === 'x' ? 'overflowX' : 'overflowY';
    let node: HTMLElement | null = el.parentElement;
    while (node) {
        const style = window.getComputedStyle(node);
        const scrollable = axis === 'x' ? node.scrollWidth > node.clientWidth : node.scrollHeight > node.clientHeight;
        if (/(auto|scroll)/.test(style[overflow_prop]) && scrollable) { return node; }
        node = node.parentElement;
    }
    return (window.document.scrollingElement as HTMLElement | null) ?? window.document.body;
}

/**
 * The element that actually draws the focus/selection ring for this note: the outermost ancestor
 * (or self) with a visible outline. `focused_seqs` resolves to the deepest, often ringless,
 * sub-note, so this frames the ringed card above it instead. Falls back to the element itself when
 * nothing is outlined.
 */
function outermostRingedElement(deepest: HTMLElement): HTMLElement {
    let ringed = deepest;
    let node: HTMLElement | null = deepest;
    while (node) {
        const style = window.getComputedStyle(node);
        if (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) { ringed = node; }
        node = node.parentElement;
    }
    return ringed;
}

/**
 * Viewport span `v` clips to along `axis`. The root scroller's own rect spans its full, often
 * taller, scrollable content rather than the visible window, so the root case uses
 * `window.innerWidth`/`innerHeight` instead.
 */
function scrollerViewportBounds(v: HTMLElement, axis: 'x' | 'y'): { start: number; end: number } {
    const root = (window.document.scrollingElement as HTMLElement | null) ?? window.document.body;
    if (v === root) { return axis === 'x' ? { start: 0, end: window.innerWidth } : { start: 0, end: window.innerHeight }; }
    const rect = v.getBoundingClientRect();
    return axis === 'x' ? { start: rect.left, end: rect.right } : { start: rect.top, end: rect.bottom };
}

/**
 * Signed scroll delta to frame [need_start, need_end] within [avail_start, avail_end]. When the
 * need fits, reveals whichever edge is off-screen (0 when already visible, so a framed story is
 * never yanked); when it doesn't fit, anchors the start edge per the focused-note framing rule.
 */
function frameDelta(need_start: number, need_end: number, avail_start: number, avail_end: number): number {
    const avail_size = avail_end - avail_start;
    const need_size = need_end - need_start;
    if (need_size <= avail_size) {
        if (need_start < avail_start) { return need_start - avail_start; }
        if (need_end > avail_end) { return need_end - avail_end; }
        return 0;
    }
    return need_start - avail_start;
}

/**
 * Resolve the focused note's DOM element and the body item containing the caret.
 * Returns undefined if the note element is not in the DOM.
 */
function resolveCaretTarget(
    focused_seqs: number[] | undefined,
    view_id: string,
    caret_offset: number | undefined,
): { note_element: HTMLElement; body_item: HTMLElement | undefined } | undefined {
    if (!focused_seqs?.length) { return undefined; }
    const focused_seq = focused_seqs[focused_seqs.length - 1];
    const note_element = window?.document?.getElementById(`v${view_id}-n${focused_seq}`);
    if (!note_element) { return undefined; }
    const body_item = caret_offset !== undefined ? findBodyItemElement(note_element, caret_offset) : undefined;
    return { note_element, body_item };
}

// every drawer suffix GenericViewToolbar can mount, in the id scheme `v{view_id}-{suffix}-drawer`
const DRAWER_SUFFIXES = ['-settings-drawer', '-cards-drawer', '-files-drawer', '-collisions-drawer', '-jump-drawer'];

/**
 * Return the maximum bottom edge (viewport px) of the sticky header stack - the view's
 * toolbar plus any currently-open drawer. Used to set scroll-margin-top before
 * scrollIntoView so the caret line lands below the header instead of behind it, and to
 * decide whether the target is genuinely visible (vs technically on-screen but occluded).
 * Returns 0 if no occluders are found. The drawer's own bottom edge is read off its first
 * child (the `.drawer` box the open/close animation actually sizes), not the zero-height
 * sticky anchor the id sits on, so this reflects the drawer's final geometry once its slide
 * animation settles.
 */
function stickyOccluderBottomPx(view_id: string): number {
    const doc = window?.document;
    if (!doc) { return 0; }
    let max_bottom = 0;
    const toolbar = doc.querySelector<HTMLElement>('[data-testid="view-toolbar"]');
    if (toolbar) { max_bottom = Math.max(max_bottom, toolbar.getBoundingClientRect().bottom); }
    for (const suffix of DRAWER_SUFFIXES) {
        const anchor = doc.getElementById(`v${view_id}${suffix}`);
        if (!anchor || anchor.dataset.open !== 'true') { continue; }
        const drawer_box = anchor.firstElementChild as HTMLElement | null;
        if (!drawer_box) { continue; }
        max_bottom = Math.max(max_bottom, drawer_box.getBoundingClientRect().bottom);
    }
    return Math.max(0, max_bottom);
}

/**
 * The story's box widened to take in the action tray the highlighted note carries below its
 * bottom-right corner, so the scroll keeps the tray in view with the ring. The box is the story's own
 * when the note has no tray.
 */
function reachWithActionTray(story: HTMLElement, note_element: HTMLElement): { top: number; bottom: number; left: number; right: number } {
    const rect = story.getBoundingClientRect();
    const tray = note_element.querySelector<HTMLElement>(`[${ACTION_TRAY_ATTRIBUTE}]`);
    if (!tray) { return rect; }
    const tray_rect = tray.getBoundingClientRect();
    return { top: rect.top, left: rect.left, right: Math.max(rect.right, tray_rect.right), bottom: Math.max(rect.bottom, tray_rect.bottom) };
}

/**
 * Scroll the focused story so it clears the sticky header stack (toolbar plus any open drawer),
 * and horizontally past the board edge for a kanban group. Does nothing when the story has no
 * element in the DOM, or is already fully clear of the header stack - frameDelta then returns 0
 * on both axes, so a story already in view is never yanked. Each write goes through the scroll
 * gate with the user action that asked for it.
 */
function frameFocusedStoryIntoView(focused_seqs: number[] | undefined, view_id: string, cause: ScrollCause): void {
    const resolved = resolveCaretTarget(focused_seqs, view_id, undefined);
    if (!resolved) { return; }
    // frames the top-level story card (the visible ring), not the deepest focused sub-note
    const story = outermostRingedElement(resolved.note_element);
    const rect = reachWithActionTray(story, resolved.note_element);
    const ring = SCROLL_FOCUS_RING_PX;
    // sticky toolbar (and any open drawer) eat the top of the vertical scrollport
    const occluder_top = stickyOccluderBottomPx(view_id) + SCROLL_OCCLUDER_BUFFER_PX;
    // vertical: keep the ring clear of the sticky header; findScrollParent finds a virtual group's own scrollport or the page
    const v = findScrollParent(story, 'y');
    const v_bounds = scrollerViewportBounds(v, 'y');
    const dy = frameDelta(rect.top - ring, rect.bottom + ring, Math.max(v_bounds.start, occluder_top), v_bounds.end);
    if (dy !== 0) { scrollForCause(cause, `frame story vertically by ${dy}px`, () => v.scrollBy({ top: dy, behavior: 'smooth' })); }
    // horizontal: reserve the ring against the board edge; a document view has no x scroller, so dx is 0
    const h = findScrollParent(story, 'x');
    const h_bounds = scrollerViewportBounds(h, 'x');
    const dx = frameDelta(rect.left - ring, rect.right + ring, h_bounds.start, h_bounds.end);
    if (dx !== 0) { scrollForCause(cause, `frame story horizontally by ${dx}px`, () => h.scrollBy({ left: dx, behavior: 'smooth' })); }
}

// the grid-template-rows transition .drawer animates on open/close (150ms), plus margin
const DRAWER_SETTLE_FALLBACK_MS = 250;

/**
 * Wait for `anchor`'s drawer box to reach its final open/closed geometry, then run `on_settled`.
 * Prefers the box's own transitionend (the open animation's actual finish), falling back to a
 * timer so a reduced-motion or interrupted transition still re-frames rather than hanging forever.
 */
function onDrawerGeometrySettled(anchor: HTMLElement, on_settled: () => void): () => void {
    const drawer_box = anchor.firstElementChild as HTMLElement | null;
    if (!drawer_box) { on_settled(); return () => {}; }
    let timer: ReturnType<typeof setTimeout>;
    const settle_once = (): void => {
        drawer_box.removeEventListener('transitionend', on_transition_end);
        clearTimeout(timer);
        on_settled();
    };
    const on_transition_end = (e: TransitionEvent): void => {
        if (e.propertyName !== 'grid-template-rows') { return; }
        settle_once();
    };
    drawer_box.addEventListener('transitionend', on_transition_end);
    timer = setTimeout(settle_once, DRAWER_SETTLE_FALLBACK_MS);
    return () => {
        drawer_box.removeEventListener('transitionend', on_transition_end);
        clearTimeout(timer);
    };
}

/**
 * Frame the focused story in the page, and for kanban its horizontal scroll container, in answer to a
 * user action and nothing else. Within-note caret reveal is owned by useMarkdownNoteBodyScroll (it
 * scrolls the clipped body's own scrollTop), so this hook only positions the story. The story's top and
 * left edge are always brought into view; its right and bottom follow when the story fits the available
 * space (see frameDelta).
 *
 * Three user actions frame the story, each through the scroll gate with its own cause:
 * - editor-caret: the editor selection's head moved, and the host did not merely resend it after an edit
 * - view-focus: the view's own focus (its focused id or virtual caret) changed
 * - drawer-toggle: a drawer opened or closed over the focused story; the drawer floats over the view
 *   rather than reflowing it, so focus-driven framing alone would miss a story the drawer newly covers.
 *   A MutationObserver watches every `v{view_id}-*-drawer` element's `data-open` attribute, so it works
 *   whichever view component owns the toolbar
 *
 * Each effect is keyed on the input the user changed, never on the focused note array, which is rebuilt
 * on every render: a re-render or a data refresh is never a reason to scroll. Focus that fell back to the
 * scope note has no source, so the gate refuses it. The latest focus is read through a ref when a frame
 * runs, since a seq is valid only within the render pass that derived it.
 */
export function useScrollToCaret(
    display_options: NoteDisplayOptions,
    view_id: string,
    selection: TextSelection | undefined,
): void {
    const scroll_raf_ref = useRef<number>(0);
    const latest_ref = useRef({ display_options, selection });
    latest_ref.current = { display_options, selection };
    const enabled = Boolean(display_options.settings?.scrollNoteIntoView);
    const frameLatest = (cause: ScrollCause | undefined): (() => void) | undefined => {
        if (!cause) { return undefined; }
        cancelAnimationFrame(scroll_raf_ref.current);
        const frameStory = (): void => frameFocusedStoryIntoView(latest_ref.current.display_options.focused_seqs, view_id, cause);
        // a windowed-out card has no element yet: its group scrolls it into range first, and frameStory waits a frame
        const focused_notes = latest_ref.current.display_options.focused_notes;
        const focused_note = focused_notes?.[focused_notes.length - 1];
        let asked_virtualizer = false;
        if (focused_note !== undefined) {
            scrollForCause(cause, 'bring a windowed card into range', () => { asked_virtualizer = scrollVirtualGroupToNoteId(view_id, kanbanDraggableId(focused_note)); });
        }
        scroll_raf_ref.current = requestAnimationFrame(() => {
            if (!asked_virtualizer) { frameStory(); return; }
            scroll_raf_ref.current = requestAnimationFrame(frameStory);
        });
        return () => cancelAnimationFrame(scroll_raf_ref.current);
    };
    const caret_head = selection?.main.head;
    useEffect(() => {
        if (!enabled) { return; }
        const { display_options: latest, selection: latest_selection } = latest_ref.current;
        return frameLatest(caretFrameCause(latest.focus_source, latest_selection));
    }, [enabled, view_id, caret_head]);
    const view_focused_id = display_options.view_focused_ids?.[display_options.view_focused_ids.length - 1];
    const view_caret = display_options.view_caret;
    useEffect(() => {
        if (!enabled) { return; }
        return frameLatest(userFocusFrameCause(latest_ref.current.display_options.focus_source, 'view-focus'));
    }, [enabled, view_id, view_focused_id, view_caret]);
    useEffect(() => {
        const doc = window?.document;
        if (!doc || !enabled) { return; }
        let cancel_wait: (() => void) | undefined;
        const observer = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                const anchor = mutation.target as HTMLElement;
                if (!DRAWER_SUFFIXES.some(suffix => anchor.id === `v${view_id}${suffix}`)) { continue; }
                cancel_wait?.();
                cancel_wait = onDrawerGeometrySettled(anchor, () => {
                    const latest = latest_ref.current.display_options;
                    const cause = userFocusFrameCause(latest.focus_source, 'drawer-toggle');
                    if (cause) { frameFocusedStoryIntoView(latest.focused_seqs, view_id, cause); }
                });
            }
        });
        observer.observe(doc.body, { attributes: true, attributeFilter: ['data-open'], subtree: true });
        return () => {
            observer.disconnect();
            cancel_wait?.();
        };
    }, [enabled, view_id]);
}

/**
 * Virtual caret indicator: pulse-highlight the body item containing the editor caret.
 * Only flashes a specific body item (paragraph, list item, code block) - never the
 * entire note element, to avoid distracting full-tree flashes when cursoring through
 * headings or whitespace.
 */
export function useCaretIndicator(
    display_options: NoteDisplayOptions,
    view_id: string,
    selection: TextSelection | undefined,
    caret_class: string,
): void {
    const prev_target_ref = useRef<HTMLElement | null>(null);
    useEffect(() => {
        const resolved = resolveCaretTarget(display_options.focused_seqs, view_id, selection?.main.head);
        if (!resolved) { return; }
        // only flashes within a specific content element; gaps between notes render nothing to flash
        const target = resolved.body_item;
        if (!target) { return; }
        // skip re-flash if the caret moved within the same element
        if (target === prev_target_ref.current) { return; }
        prev_target_ref.current = target;
        // checks the viewport, treating the sticky header stack as the top edge so a hidden target counts as off-screen
        const rect = target.getBoundingClientRect();
        const occluder_bottom = stickyOccluderBottomPx(view_id);
        const is_visible = rect.top >= occluder_bottom && rect.top < window.innerHeight && rect.bottom > occluder_bottom;
        if (is_visible) {
            // already on screen - flash immediately
            target.classList.add(caret_class);
            return () => { target.classList.remove(caret_class); };
        }
        // off screen - a scroll is about to start; wait for it to finish + 150ms settle
        let timer: ReturnType<typeof setTimeout> | undefined;
        const apply = (): void => { target.classList.add(caret_class); };
        const on_scrollend = (): void => { clearTimeout(timer); timer = setTimeout(apply, 150); };
        document.addEventListener('scrollend', on_scrollend, { once: true });
        // fallback if no scroll happens (scrollend never fires); 1000ms allows for long smooth scrolls in case scrollend is missed
        timer = setTimeout(() => {
            document.removeEventListener('scrollend', on_scrollend);
            apply();
        }, 1000);
        return () => {
            target.classList.remove(caret_class);
            document.removeEventListener('scrollend', on_scrollend);
            clearTimeout(timer);
        };
    }, [
        display_options.focused_seqs?.length && display_options.focused_seqs[display_options.focused_seqs.length - 1],
        view_id,
        selection?.main.head,
        caret_class,
    ]);
}
