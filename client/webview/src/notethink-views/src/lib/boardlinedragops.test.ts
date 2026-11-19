import { boardLineFailureMessage, buildConfirmMessage, buildConfirmTitle, gapCentres, nearestGap, stepGap, type AxisSpan } from './boardlinedragops';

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
    it('says how many stories will be built, in the singular and plural, and when none will', () => {
        expect(buildConfirmTitle()).toBe('Move the build line');
        expect(buildConfirmMessage(1, [])).toBe('1 story will be built.');
        expect(buildConfirmMessage(3, [])).toBe('3 stories will be built.');
        expect(buildConfirmMessage(0, [])).toBe('No story will be built.');
    });

    it('names each parked story it leaves out', () => {
        expect(buildConfirmMessage(2, ['Alpha', 'Beta'])).toContain('Alpha, Beta');
        expect(buildConfirmMessage(2, ['Alpha'])).toMatch(/^2 stories will be built\. /);
    });

    it('words a failed move, and the unsaved case', () => {
        expect(boardLineFailureMessage('above_floor')).toContain('cannot go above');
        expect(boardLineFailureMessage('unknown_board')).toContain('no longer listed');
        expect(boardLineFailureMessage('moved_unsaved')).toContain('unsaved');
        expect(boardLineFailureMessage('write_failed')).toBe('The build line could not be moved.');
    });
});
