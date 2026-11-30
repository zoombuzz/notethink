import { renderHook } from '@testing-library/react';
import { CARET_DISMISS_EVENT } from '../../../lib/caretdom';
import { useMarkdownNoteBodyScroll } from './useMarkdownNoteBodyScroll';

// a clipped body 0 to 200px holding one item at the given top, which the caret offset 5 falls inside
function bodyWithItem(item_top: number): { body: HTMLDivElement; dismissed: jest.Mock } {
    const parent = document.createElement('div');
    const body = document.createElement('div');
    const item = document.createElement('div');
    item.dataset.offsetStart = '0';
    item.dataset.offsetEnd = '10';
    body.appendChild(item);
    parent.appendChild(body);
    document.body.appendChild(parent);
    body.getBoundingClientRect = () => ({ top: 0, bottom: 200, left: 0, right: 100, width: 100, height: 200, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    item.getBoundingClientRect = () => ({ top: item_top, bottom: item_top + 20, left: 0, right: 100, width: 100, height: 20, x: 0, y: item_top, toJSON: () => ({}) }) as DOMRect;
    const dismissed = jest.fn();
    parent.addEventListener(CARET_DISMISS_EVENT, dismissed);
    return { body, dismissed };
}

const EMPTY: never[] = [];

function run(body: HTMLDivElement, show_less: boolean, focused: boolean): void {
    const show_less_ref = { current: show_less };
    const body_ref = { current: body };
    renderHook(() => useMarkdownNoteBodyScroll({
        body_ref,
        should_clip: true,
        focused,
        children_body: EMPTY,
        body_raw: 'x',
        caret_offset: 5,
        show_less_ref,
    }));
}

describe('useMarkdownNoteBodyScroll caret handling', () => {
    afterEach(() => { document.body.innerHTML = ''; });

    it('drops the caret after Show less when its line lies outside the body, and opens at the top rather than framing it', () => {
        const { body, dismissed } = bodyWithItem(600);
        body.scrollTop = 300;
        run(body, true, true);
        expect(dismissed).toHaveBeenCalledTimes(1);
        expect(body.scrollTop).toBe(0);
    });

    it('keeps the caret after Show less when its line is still inside the body', () => {
        const { body, dismissed } = bodyWithItem(40);
        run(body, true, true);
        expect(dismissed).not.toHaveBeenCalled();
    });

    it('frames a focused caret line outside the body and never drops it when no Show less caused the clip', () => {
        const { body, dismissed } = bodyWithItem(600);
        run(body, false, true);
        expect(dismissed).not.toHaveBeenCalled();
        expect(body.scrollTop).toBeGreaterThanOrEqual(0);
    });
});
