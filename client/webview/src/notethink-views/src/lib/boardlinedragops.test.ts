import { boardLineFailureMessage, buildConfirmMessage, buildConfirmTitle, buildMovedMessage, storyAboveDrop, gapCentres, nearestGap, stepGap, type AxisSpan } from './boardlinedragops';

const GAPS = [{ slot: 1, after: 1 }, { slot: 2, after: 2 }, { slot: 3, after: 3 }];

function spans(...list: Array<[number, AxisSpan]>): Map<number, AxisSpan> {
    return new Map(list);
}

describe('gapCentres', () => {
    it('puts a gap midway between the two items it separates', () => {
        const centres = gapCentres(spans([0, { start: 100, end: 200 }], [1, { start: 220, end: 300 }]), 2, false);
        expect(centres.get(1)).toBe(210);
    });

    it('puts the gap above the first item inside the room above it, and the one after the last item half a gap below it', () => {
        const centres = gapCentres(spans([0, { start: 100, end: 200 }], [1, { start: 220, end: 300 }]), 2, false);
        expect(centres.get(0)).toBe(91);
        expect(centres.get(2)).toBe(310);
    });

    it('uses the narrower gaps of a row, and leaves out a gap with no measured item beside it', () => {
        const centres = gapCentres(spans([3, { start: 500, end: 560 }]), 6, true);
        expect(centres.get(3)).toBe(496);
        expect(centres.get(4)).toBe(564);
        expect(centres.has(1)).toBe(false);
        expect(centres.has(6)).toBe(false);
    });
});

describe('nearestGap', () => {
    const centres = new Map([[1, 100], [2, 200], [3, 300]]);

    it('picks the gap whose middle is nearest the point', () => {
        expect(nearestGap(centres, GAPS, 130)?.after).toBe(1);
        expect(nearestGap(centres, GAPS, 160)?.after).toBe(2);
        expect(nearestGap(centres, GAPS, 900)?.after).toBe(3);
    });

    it('ignores a gap with no position and gives nothing when none has one', () => {
        expect(nearestGap(new Map([[3, 300]]), GAPS, 100)?.after).toBe(3);
        expect(nearestGap(new Map(), GAPS, 100)).toBeUndefined();
    });
});

describe('stepGap', () => {
    it('steps to the next gap up or down by position, and to the ends', () => {
        expect(stepGap(GAPS, 2, 'up')?.after).toBe(1);
        expect(stepGap(GAPS, 2, 'down')?.after).toBe(3);
        expect(stepGap(GAPS, 2, 'first')?.after).toBe(1);
        expect(stepGap(GAPS, 2, 'last')?.after).toBe(3);
    });

    it('has nowhere to go past the ends, and steps a line above every gap onto the first', () => {
        expect(stepGap(GAPS, 1, 'up')).toBeUndefined();
        expect(stepGap(GAPS, 3, 'down')).toBeUndefined();
        expect(stepGap(GAPS, 0, 'down')?.after).toBe(1);
        expect(stepGap([], 0, 'down')).toBeUndefined();
    });
});

describe('the confirmation words', () => {
    it('asks to include the story above the drop, or to put the line at the top', () => {
        expect(buildConfirmTitle()).toBe('Move the build target line');
        expect(buildConfirmMessage('Alpha')).toBe('Move the build target line to include Alpha in the next build?');
        expect(buildConfirmMessage(undefined)).toBe('Move the build target line to the top of the board, so that nothing is in the next build?');
    });

    it('says where the line has been drawn, naming the story as text', () => {
        expect(buildMovedMessage('<b>Beta</b>')).toBe('The build target line has been moved to include <b>Beta</b> in the next build.');
        expect(buildMovedMessage(undefined)).toBe('The build target line is at the top of the board, so nothing is in the next build.');
    });

    it('names the story directly above a drop, falling back to its id, and none at the top', () => {
        const board = { story_ids: ['a', 'b'], story_titles: ['Alpha'] };
        expect(storyAboveDrop(board, 0)).toBeUndefined();
        expect(storyAboveDrop(board, 1)).toBe('Alpha');
        expect(storyAboveDrop(board, 2)).toBe('b');
    });

    it('words a failed move, and the unsaved case', () => {
        expect(boardLineFailureMessage('above_floor')).toContain('cannot go above');
        expect(boardLineFailureMessage('unknown_board')).toContain('no longer listed');
        expect(boardLineFailureMessage('moved_unsaved')).toContain('unsaved');
        expect(boardLineFailureMessage('write_failed')).toBe('The build target line could not be moved.');
    });
});
