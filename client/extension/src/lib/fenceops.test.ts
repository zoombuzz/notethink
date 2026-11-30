import { fencedLineFlags, setextHeadingStarts } from './fenceops';

function startsIn(text: string, from = 0): number[] {
    const lines = text.split('\n');
    return setextHeadingStarts(lines, fencedLineFlags(lines, from), from);
}

describe('fencedLineFlags', () => {
    it('flags the fence lines and what they hold, and nothing before front matter ends', () => {
        const lines = ['```', '### a', '```', '### b', '~~~~', 'x', '~~~'];
        expect(fencedLineFlags(lines)).toEqual([true, true, true, false, true, true, true]);
        expect(fencedLineFlags(['```', 'x'], 1)).toEqual([false, false]);
    });

    it('closes only on a fence of the same character and at least the same length, with nothing after it', () => {
        const lines = ['````', '```', 'still code', '````', 'text'];
        expect(fencedLineFlags(lines)).toEqual([true, true, true, true, false]);
        expect(fencedLineFlags(['```', '~~~', '``` info', 'x'])).toEqual([true, true, true, true]);
    });
});

describe('setextHeadingStarts', () => {
    it('finds a heading over an equals or hyphen underline, from the first line of its paragraph', () => {
        expect(startsIn('text\n\nTitle\n=====\n\nOther\nover two lines\n-----\n')).toEqual([2, 5]);
    });

    it('takes a thematic break after a blank line, and a list item or quote line, for no heading', () => {
        expect(startsIn('text\n\n---\n\n+ item\n---\n\n> quote\n===\n')).toEqual([]);
    });

    it('does not read a paragraph that follows a list item with no blank line between, since it may be that item\'s lazy continuation', () => {
        expect(startsIn('+ item\nlazy\n===\n')).toEqual([]);
    });

    it('lets a heading start straight after an ATX heading, and skips fenced and indented lines', () => {
        expect(startsIn('### A\nsetext under atx\n---\n')).toEqual([1]);
        expect(startsIn('```\nTitle\n=====\n```\n')).toEqual([]);
        expect(startsIn('text\n\n    code\n    ====\n')).toEqual([]);
    });

    it('reads nothing before the given start line', () => {
        expect(startsIn('---\ntitle: x\n---\nBody\n----\n', 3)).toEqual([3]);
        expect(startsIn('title: x\n---\n', 1)).toEqual([]);
    });
});
