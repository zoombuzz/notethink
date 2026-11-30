import { renderHook } from "@testing-library/react";
import { bodyClipHeight, useMarkdownNoteOverflow } from "./useMarkdownNoteOverflow";

/*
 * The clip a card's body takes to land on a target height. jsdom lays nothing out, so each box below is the
 * rect the mock reports; what is asked is the arithmetic that turns a target into a max-height.
 */

function rectOf(height: number): DOMRect {
    return { width: 200, height, top: 0, left: 0, right: 200, bottom: height, x: 0, y: 0, toJSON() {} } as DOMRect;
}

/** a card of `card_height` holding a body of `body_height`, the body carrying whatever inline style is given */
function buildCard(card_height: number, body_height: number, body_style: Partial<CSSStyleDeclaration>): HTMLElement {
    const card = document.createElement('div');
    card.setAttribute('data-column-card-id', 'a');
    const body = document.createElement('div');
    Object.assign(body.style, body_style);
    card.appendChild(body);
    document.body.appendChild(card);
    card.getBoundingClientRect = () => rectOf(card_height);
    body.getBoundingClientRect = () => rectOf(body_height);
    return body;
}

describe('bodyClipHeight', () => {

    afterEach(() => { document.body.innerHTML = ''; });

    it('leaves the target less the card\'s chrome for a border-box body', () => {
        const body = buildCard(300, 240, { boxSizing: 'border-box', paddingBottom: '6px' });
        expect(bodyClipHeight(body, 200)).toBe(200 - 60);
    });

    /*
     * A content-box body draws its padding outside the height its max-height names, so the clip has to leave
     * room for it or the card overshoots the target by exactly that padding.
     */
    it('leaves room for the padding and border a content-box body draws outside its max-height', () => {
        const body = buildCard(300, 240, { boxSizing: 'content-box', paddingBottom: '6px', borderTopWidth: '1px', borderTopStyle: 'solid' });
        expect(bodyClipHeight(body, 200)).toBe(200 - 60 - 7);
    });

    it('never clips below the floor, so a tall headline still leaves some body showing', () => {
        const body = buildCard(500, 100, { boxSizing: 'border-box' });
        expect(bodyClipHeight(body, 200)).toBe(48);
    });

    it('clips a column card\'s body at the body target whatever the card\'s chrome is', () => {
        const short_title = buildCard(300, 240, { boxSizing: 'border-box' });
        expect(bodyClipHeight(short_title, undefined, 200)).toBe(200);
        document.body.innerHTML = '';
        const long_title = buildCard(500, 240, { boxSizing: 'border-box' });
        expect(bodyClipHeight(long_title, undefined, 200)).toBe(200);
    });

    it('leaves room for a content-box body\'s own padding and border against the body target', () => {
        const body = buildCard(300, 240, { boxSizing: 'content-box', paddingBottom: '6px', borderTopWidth: '1px', borderTopStyle: 'solid' });
        expect(bodyClipHeight(body, undefined, 200)).toBe(200 - 7);
    });

    it('keeps the floor under a tiny body target and prefers the body target over a card target', () => {
        const body = buildCard(300, 240, { boxSizing: 'border-box' });
        expect(bodyClipHeight(body, undefined, 10)).toBe(48);
        expect(bodyClipHeight(body, 200, 180)).toBe(180);
    });

    it('clips at the body\'s own width when no view aims it', () => {
        const body = buildCard(300, 240, { boxSizing: 'border-box' });
        Object.defineProperty(body, 'offsetWidth', { value: 210, configurable: true });
        expect(bodyClipHeight(body)).toBe(210);
    });
});

describe('useMarkdownNoteOverflow re-measures when a folded item opens or closes', () => {

    beforeEach(() => {
        (global as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe(): void {} disconnect(): void {} };
    });
    afterEach(() => { document.body.innerHTML = ''; });

    /*
     * A body clipped at its max-height does not resize when a nested list opens inside it, so no resize event
     * says the content grew. The layout key is what tells the hook to measure again.
     */
    it('reports overflow once the content grows under the same box, because the layout key changed', () => {
        const body = document.createElement('div');
        document.body.appendChild(body);
        Object.defineProperty(body, 'offsetWidth', { value: 200, configurable: true });
        let content_height = 100;
        Object.defineProperty(body, 'scrollHeight', { get: () => content_height, configurable: true });
        const ref = { current: body };
        const { result, rerender } = renderHook(({ key }) => useMarkdownNoteOverflow(ref, true, undefined, undefined, key), { initialProps: { key: 'closed' } });
        expect(result.current.overflows).toBe(false);
        content_height = 400;
        // nothing about the box changed, so the same key leaves the reading alone
        rerender({ key: 'closed' });
        expect(result.current.overflows).toBe(false);
        rerender({ key: 'open' });
        expect(result.current.overflows).toBe(true);
        expect(result.current.max_height).toBe(200);
        content_height = 100;
        rerender({ key: 'closed again' });
        expect(result.current.overflows).toBe(false);
    });

    it('reports no overflow for a note that is not top level', () => {
        const body = document.createElement('div');
        document.body.appendChild(body);
        const ref = { current: body };
        const { result } = renderHook(() => useMarkdownNoteOverflow(ref, false));
        expect(result.current).toEqual({ overflows: false, max_height: 0 });
    });
});
