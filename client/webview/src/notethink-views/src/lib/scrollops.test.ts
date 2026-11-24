import { caretFrameCause, isScrollCause, scrollForCause, userFocusFrameCause } from './scrollops';

describe('scrollForCause', () => {
    it('runs the write for a named cause', () => {
        const write = jest.fn();
        expect(scrollForCause('editor-caret', 'frame story', write)).toBe(true);
        expect(write).toHaveBeenCalledTimes(1);
    });

    it('refuses a write with no cause', () => {
        const write = jest.fn();
        expect(scrollForCause(undefined, 'frame story', write)).toBe(false);
        expect(write).not.toHaveBeenCalled();
    });

    it('refuses a write whose cause is not one of the user actions', () => {
        const write = jest.fn();
        expect(scrollForCause('data-refresh' as never, 'frame story', write)).toBe(false);
        expect(write).not.toHaveBeenCalled();
    });
});

describe('isScrollCause', () => {
    it.each(['editor-caret', 'view-focus', 'drawer-toggle', 'hold-place'])('accepts %s', (cause) => {
        expect(isScrollCause(cause)).toBe(true);
    });

    it.each([undefined, '', 'render', 'activity', 3])('rejects %p', (value) => {
        expect(isScrollCause(value)).toBe(false);
    });
});

describe('caretFrameCause', () => {
    const moved = { main: { head: 4, anchor: 4 } };

    it('names the editor caret for a caret the user moved', () => {
        expect(caretFrameCause('editor', moved)).toBe('editor-caret');
    });

    it('names nothing for a caret the host resent after an edit', () => {
        expect(caretFrameCause('editor', { ...moved, follows_document: true })).toBeUndefined();
    });

    it('names nothing when the focus is not the editor\'s', () => {
        expect(caretFrameCause('view', moved)).toBeUndefined();
        expect(caretFrameCause(undefined, moved)).toBeUndefined();
    });

    it('names nothing with no selection', () => {
        expect(caretFrameCause('editor', undefined)).toBeUndefined();
    });
});

describe('userFocusFrameCause', () => {
    it('names the cause while a user put the note in focus', () => {
        expect(userFocusFrameCause('view', 'view-focus')).toBe('view-focus');
        expect(userFocusFrameCause('editor', 'drawer-toggle')).toBe('drawer-toggle');
    });

    it('names nothing for the scope-note fallback', () => {
        expect(userFocusFrameCause(undefined, 'view-focus')).toBeUndefined();
        expect(userFocusFrameCause(undefined, 'drawer-toggle')).toBeUndefined();
    });
});
