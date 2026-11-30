import { fireEvent, render, screen } from '@testing-library/react';
import StorySection from './StorySection';
import type { NoteProps } from '../../types/NoteProps';

function section(overrides: Partial<NoteProps> = {}): NoteProps {
    return {
        seq: 5, level: 2, type: 'heading', depth: 4, stable_id: 'doc:story:q',
        position: { start: { offset: 10, line: 3 }, end: { offset: 22, line: 3 }, end_body: { offset: 40, line: 6 } },
        children: [], children_body: [], headline_raw: '#### Questions', body_raw: '',
        display_options: { view_id: 1, view_expanded_ids: [] },
        ...overrides,
    } as NoteProps;
}

describe('StorySection', () => {
    it('is contracted by default and the chevron asks the view to open it under its own key', () => {
        const setNoteExpanded = jest.fn();
        render(<StorySection {...section({ handlers: { setNoteExpanded } as NoteProps['handlers'] })} />);
        const button = screen.getByRole('button');
        expect(button.getAttribute('aria-expanded')).toBe('false');
        fireEvent.click(button);
        expect(setNoteExpanded).toHaveBeenCalledTimes(1);
        expect(setNoteExpanded).toHaveBeenCalledWith('doc:story:q#open', true);
    });
    it('toggles from its heading row once, and reads open from the view', () => {
        const setNoteExpanded = jest.fn();
        const { container } = render(<StorySection {...section({
            handlers: { setNoteExpanded } as NoteProps['handlers'],
            display_options: { view_id: 1, view_expanded_ids: ['doc:story:q#open'] } as NoteProps['display_options'],
        })} />);
        expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('true');
        fireEvent.click(container.querySelector('[role="rowheader"]')!);
        expect(setNoteExpanded).toHaveBeenCalledWith('doc:story:q#open', false);
    });
    it('drops the caret before closing a section the caret held open, and not for one it did not', () => {
        const dismissed = jest.fn();
        const { container } = render(<div onClickCapture={() => {}}><StorySection {...section({
            handlers: { setNoteExpanded: jest.fn() } as NoteProps['handlers'],
            display_options: { view_id: 1, view_expanded_ids: [], focused_seqs: [5], caret_offset: 30 } as NoteProps['display_options'],
        })} /></div>);
        container.addEventListener('notethink-dismiss-caret', dismissed);
        fireEvent.click(screen.getByRole('button'));
        expect(dismissed).toHaveBeenCalledTimes(1);
    });
    it('raises no caret request when the caret is outside the section', () => {
        const dismissed = jest.fn();
        const { container } = render(<StorySection {...section({
            handlers: { setNoteExpanded: jest.fn() } as NoteProps['handlers'],
            display_options: { view_id: 1, view_expanded_ids: [], focused_seqs: [5], caret_offset: 12 } as NoteProps['display_options'],
        })} />);
        container.addEventListener('notethink-dismiss-caret', dismissed);
        fireEvent.click(screen.getByRole('button'));
        expect(dismissed).not.toHaveBeenCalled();
    });
    it('draws its folded content hidden, not unrendered, so the framing and drag code still find it', () => {
        const { container } = render(<StorySection {...section()} />);
        const content = container.querySelector('[data-section="true"] > div:last-child') as HTMLElement;
        expect(content.hasAttribute('hidden')).toBe(true);
        expect(screen.getByRole('button').getAttribute('aria-label')).toBe('Expand section');
    });
    it('reads open from the view and labels the button for what it will do', () => {
        const { container } = render(<StorySection {...section({
            handlers: { setNoteExpanded: jest.fn() } as NoteProps['handlers'],
            display_options: { view_id: 1, view_expanded_ids: ['doc:story:q#open'] } as NoteProps['display_options'],
        })} />);
        expect(container.querySelector('[data-section="true"] > div:last-child')!.hasAttribute('hidden')).toBe(false);
        expect(screen.getByRole('button').getAttribute('aria-label')).toBe('Collapse section');
    });
    it('keeps same-named sections of two stories apart, each under its own story\'s key', () => {
        const open = ['story-a:q#open'];
        const view = (stable_id: string): NoteProps => section({
            stable_id,
            handlers: { setNoteExpanded: jest.fn() } as NoteProps['handlers'],
            display_options: { view_id: 1, view_expanded_ids: open } as NoteProps['display_options'],
        });
        render(<><StorySection {...view('story-a:q')} /><StorySection {...view('story-b:q')} /></>);
        const [first, second] = screen.getAllByRole('button');
        expect(first.getAttribute('aria-expanded')).toBe('true');
        expect(second.getAttribute('aria-expanded')).toBe('false');
    });
    it('keeps its own state when the heading has no identity to key a view entry on', () => {
        render(<StorySection {...section({ stable_id: undefined })} />);
        fireEvent.click(screen.getByRole('button'));
        expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('true');
        fireEvent.click(screen.getByRole('button'));
        expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('false');
    });
    it('is a native button, so Enter and Space reach it, and the row and button together toggle once per click', () => {
        const setNoteExpanded = jest.fn();
        const { container } = render(<StorySection {...section({ handlers: { setNoteExpanded } as NoteProps['handlers'] })} />);
        const button = screen.getByRole('button');
        expect(button.tagName).toBe('BUTTON');
        expect(button.getAttribute('type')).toBe('button');
        fireEvent.click(button);
        expect(setNoteExpanded).toHaveBeenCalledTimes(1);
        fireEvent.click(container.querySelector('[role="rowheader"]')!);
        expect(setNoteExpanded).toHaveBeenCalledTimes(2);
    });
    it('keeps a press on the heading row from the card around it, so no drag starts and no caret is placed', () => {
        const card = jest.fn();
        const { container } = render(<div onClick={card} onMouseDown={card} onPointerDown={card}><StorySection {...section()} /></div>);
        const row = container.querySelector('[role="rowheader"]')!;
        fireEvent.pointerDown(row);
        fireEvent.mouseDown(row);
        fireEvent.click(row);
        fireEvent.click(screen.getByRole('button'));
        expect(card).not.toHaveBeenCalled();
    });
    it('opens under Body display Next task when the first incomplete task is in its body, with nothing stored', () => {
        const setNoteExpanded = jest.fn();
        const task = { seq: 8, type: 'listItem', checked: false, children_body: [], position: { start: { offset: 25, line: 4 }, end: { offset: 30, line: 4 } } };
        const story = { seq: 1, type: 'heading', depth: 3, children_body: [] as unknown[] };
        const q = section({
            handlers: { setNoteExpanded } as NoteProps['handlers'],
            children_body: [task] as unknown as NoteProps['children_body'],
            parent_notes: [story] as unknown as NoteProps['parent_notes'],
            display_options: { view_id: 1, view_expanded_ids: [], settings: { bodyDisplay: 'nextTask' } } as NoteProps['display_options'],
        });
        story.children_body = [q];
        render(<StorySection {...q} />);
        expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('true');
        expect(setNoteExpanded).not.toHaveBeenCalled();
    });
});
