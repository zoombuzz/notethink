import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import BoardLines, { boardLineLabel } from './BoardLines';
import { buildLineDragFor } from '../../lib/boardlineops';
import type { ActivityBoardLines } from '../../types/AgentActivity';
import type { NoteDivider } from '../../types/NoteProps';

const BOARD_PATH = 'demo/docstech/users/dev/todo.md';

beforeAll(() => {
    HTMLDialogElement.prototype.showModal = jest.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
    HTMLDialogElement.prototype.close = jest.fn(function (this: HTMLDialogElement) { this.removeAttribute('open'); });
});

function bare(ship_after = 0): ActivityBoardLines {
    const ids = ['a', 'b', 'c'];
    return { doc_path: BOARD_PATH, story_ids: ids, story_titles: ['Alpha', 'Beta', 'Gamma'], ship_after, floor_after: ship_after };
}

let next_offset = 100;

function divider(label: string, extra: Partial<NoteDivider> = {}): NoteDivider {
    next_offset += 50;
    return { label, style: 'single', build_target: false, depth: 3, position: { start: { offset: next_offset, line: 10 }, end: { offset: next_offset + 40, line: 10 } }, ...extra };
}

function dragFor(board: ActivityBoardLines, post = jest.fn()): { drag: NonNullable<ReturnType<typeof buildLineDragFor>>; post: jest.Mock } {
    const drag = buildLineDragFor(board.story_ids.map(id => ({ doc_path: BOARD_PATH, id })), [board], post);
    if (!drag) { throw new Error('no drag'); }
    return { drag, post };
}

describe('the top build target line', () => {
    it('is a highlighted build target rule that says nothing is building', () => {
        render(<BoardLines kinds={['top']} />);
        const line = screen.getByTestId('board-divider');
        expect(line).toHaveAttribute('data-board-divider', 'build-target');
        expect(line).toHaveAttribute('data-board-top', 'true');
        expect(line).toHaveTextContent('build target');
        expect(line).toHaveAttribute('aria-label', boardLineLabel('top'));
        expect(line).toHaveAttribute('title', boardLineLabel('top'));
        expect(boardLineLabel('top')).toContain('nothing is building');
        expect(line.className).toContain('highlight');
        expect(line).not.toHaveAttribute('tabindex');
    });

    it('moves by key and asks before writing, then sends an insert naming the story it falls under', () => {
        const { drag, post } = dragFor(bare(1));
        render(<BoardLines kinds={['top']} drag={drag} slot={0} />);
        const line = screen.getByTestId('board-divider');
        expect(line).toHaveAttribute('tabindex', '0');
        fireEvent.keyDown(line, { key: 'ArrowDown' });
        fireEvent.keyDown(line, { key: 'Enter' });
        expect(screen.getByTestId('confirm-modal')).toHaveAttribute('open');
        expect(post).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId('confirm-modal-ok'));
        expect(post).toHaveBeenCalledWith({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 1, after_id: 'a', insert: true });
    });

    it('asks nothing for a press that goes nowhere', () => {
        const { drag, post } = dragFor(bare());
        render(<BoardLines kinds={['top']} drag={drag} slot={0} />);
        const line = screen.getByTestId('board-divider');
        fireEvent.pointerDown(line, { button: 0, pointerId: 1 });
        fireEvent.pointerUp(line, { pointerId: 1 });
        expect(screen.queryByTestId('confirm-modal')).toBeNull();
        expect(post).not.toHaveBeenCalled();
    });

    it('may be written at the very top where the floor is 0', () => {
        const { drag, post } = dragFor(bare());
        render(<BoardLines kinds={['top']} drag={drag} slot={0} />);
        const line = screen.getByTestId('board-divider');
        fireEvent.keyDown(line, { key: 'Home' });
        fireEvent.keyDown(line, { key: 'Enter' });
        fireEvent.click(screen.getByTestId('confirm-modal-ok'));
        expect(post).toHaveBeenCalledWith({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 0, after_id: '', insert: true });
    });
});

describe('the build target and ready to push lines in one gap', () => {
    it('are one line labelled with the build target label, and the ship line is not drawn beside it', () => {
        render(<BoardLines kinds={['ship', divider('build target', { build_target: true, style: 'double' })]} />);
        const joined = screen.getByTestId('board-divider');
        expect(joined).toHaveTextContent('build target & ready to push');
        expect(joined).toHaveAttribute('data-board-joined', 'ship');
        expect(joined).toHaveAttribute('data-board-divider', 'build-target');
        expect(joined.className).toContain('double');
        expect(joined.className).not.toContain('ship');
        expect(joined.getAttribute('aria-label')).toContain(boardLineLabel('ship'));
        expect(joined.getAttribute('aria-label')).toContain(boardLineLabel(divider('build target', { build_target: true })));
        expect(screen.queryByTestId('board-line-ship')).toBeNull();
        expect(screen.getAllByRole('separator')).toHaveLength(1);
    });

    it('takes the written label, whatever it says', () => {
        render(<BoardLines kinds={['ship', divider('Release', { build_target: true })]} />);
        expect(screen.getByTestId('board-divider')).toHaveTextContent('Release & ready to push');
    });

    it('joins the top line with the ship line too', () => {
        render(<BoardLines kinds={['ship', 'top']} />);
        expect(screen.getByTestId('board-divider')).toHaveTextContent('build target & ready to push');
        expect(screen.getByTestId('board-divider')).toHaveAttribute('data-board-top', 'true');
        expect(screen.queryByTestId('board-line-ship')).toBeNull();
    });

    it('moves as the build target alone, sending the one move', () => {
        const board = { ...bare(1), build_after: 1 };
        const { drag, post } = dragFor(board);
        render(<BoardLines kinds={['ship', divider('build target', { build_target: true })]} drag={drag} slot={drag.line_slot} />);
        const line = screen.getByTestId('board-divider');
        expect(line).toHaveTextContent('build target & ready to push');
        fireEvent.keyDown(line, { key: 'ArrowDown' });
        fireEvent.keyDown(line, { key: 'Enter' });
        fireEvent.click(screen.getByTestId('confirm-modal-ok'));
        expect(post).toHaveBeenCalledWith({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 2, after_id: 'b' });
    });

    it('part again: the ship line alone is drawn as before, and the build target line by itself', () => {
        render(<BoardLines kinds={['ship']} />);
        expect(screen.getByTestId('board-line-ship')).toBeInTheDocument();
        expect(screen.queryByTestId('board-divider')).toBeNull();
        render(<BoardLines kinds={[divider('build target', { build_target: true })]} />);
        expect(screen.getByTestId('board-divider')).toHaveTextContent(/^build target$/);
        expect(screen.getByTestId('board-divider')).not.toHaveAttribute('data-board-joined');
    });

    it('joins another divider in the gap too, naming it before the ship line', () => {
        render(<BoardLines kinds={['ship', divider('build target', { build_target: true }), divider('other')]} />);
        expect(screen.getAllByRole('separator')).toHaveLength(1);
        const rule = screen.getByTestId('board-divider');
        expect(rule).toHaveAttribute('data-board-divider', 'build-target');
        expect(rule).toHaveAttribute('data-board-joined', 'ship label');
        expect(rule).toHaveTextContent('build target & other & ready to push');
    });
});

describe('two plain dividers in one gap', () => {
    it('are drawn as one grey rule naming both in file order, led by the first', () => {
        render(<BoardLines kinds={[divider('first'), divider('second')]} />);
        expect(screen.getAllByRole('separator')).toHaveLength(1);
        const rule = screen.getByTestId('board-divider');
        expect(rule).toHaveTextContent(/^first & second$/);
        expect(rule).toHaveAttribute('data-board-divider', 'label');
        expect(rule).toHaveAttribute('data-board-joined', 'label');
        expect(rule.className).not.toContain('highlight');
    });
});

describe('the batch line', () => {
    it('is drawn in the highlight colour in its own stroke, is not a drag handle and says what it marks', () => {
        render(<BoardLines kinds={[divider('batch', { batch: true, style: 'dashed' })]} />);
        const line = screen.getByTestId('board-divider');
        expect(line).toHaveAttribute('data-board-divider', 'batch');
        expect(line.className).toContain('highlight');
        expect(line.className).toContain('dashed');
        expect(line).not.toHaveAttribute('tabindex');
        expect(line).toHaveAttribute('aria-label', 'Batch line: the stories above this line are the batch being built now');
    });

    it('joins the build target line written below it in one gap, as one rule saying batch & build target that moves as the build target', () => {
        const board = { ...bare(1), build_after: 1 };
        const { drag, post } = dragFor(board);
        const batch = divider('batch', { batch: true, style: 'dashed' });
        const target = divider('build target', { build_target: true });
        render(<BoardLines kinds={[batch, target]} drag={drag} slot={drag.line_slot} />);
        expect(screen.getAllByRole('separator')).toHaveLength(1);
        const rule = screen.getByTestId('board-divider');
        expect(rule).toHaveTextContent(/^batch & build target$/);
        expect(rule).toHaveAttribute('data-board-divider', 'build-target');
        expect(rule).toHaveAttribute('data-board-joined', 'batch');
        expect(rule.className).toContain('single');
        expect(rule.className).toContain('highlight');
        expect(rule).toHaveAttribute('aria-label', `${boardLineLabel(batch)}. ${boardLineLabel(target)}`);
        expect(rule).toHaveAttribute('tabindex', '0');
        fireEvent.keyDown(rule, { key: 'ArrowDown' });
        fireEvent.keyDown(rule, { key: 'Enter' });
        fireEvent.click(screen.getByTestId('confirm-modal-ok'));
        expect(post).toHaveBeenCalledWith({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 2, after_id: 'b' });
    });

    it('joins the build target and ship lines in one gap into the one rule, in file order with the ship line last', () => {
        render(<BoardLines kinds={['ship', divider('batch', { batch: true }), divider('build target', { build_target: true })]} />);
        expect(screen.getAllByRole('separator')).toHaveLength(1);
        const rule = screen.getByTestId('board-divider');
        expect(rule).toHaveTextContent('batch & build target & ready to push');
        expect(rule).toHaveAttribute('data-board-divider', 'build-target');
        expect(rule).toHaveAttribute('data-board-joined', 'ship batch');
    });

    it('leads the rule it shares with the ship line where no build target line is in the gap, and is never a drag handle', () => {
        const { drag } = dragFor({ ...bare(1), build_after: 1 });
        render(<BoardLines kinds={['ship', divider('batch', { batch: true, style: 'dashed' })]} drag={drag} />);
        const rule = screen.getByTestId('board-divider');
        expect(rule).toHaveTextContent('batch & ready to push');
        expect(rule).toHaveAttribute('data-board-divider', 'batch');
        expect(rule.className).toContain('dashed');
        expect(rule).not.toHaveAttribute('tabindex');
        expect(screen.queryByTestId('board-line-ship')).toBeNull();
    });
});
