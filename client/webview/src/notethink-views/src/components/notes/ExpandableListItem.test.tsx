import { Suspense } from 'react';
import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { convertMdastToNoteHierarchy } from '../../lib/convertMdastToNoteHierarchy';
import { flattenAllNotes } from '../../lib/noteops';
import { parse } from '../../lib/parseops';
import type { NoteProps } from '../../types/NoteProps';
import GenericNoteWrapper from './GenericNoteWrapper';

const BULLETS = [
    '### Story [](?id=story-a&status=doing)',
    '',
    '+ Parent one',
    '  + Child of one',
    '  + Parent two',
    '    + Grandchild',
    '+ [ ] Task parent',
    '  + [ ] sub task',
    '+ Plain bullet',
    '',
].join('\n');

// the parse assigns no stable_id of its own, so each list item takes one keyed on its seq, like an ordinal path
function listItems(text: string): NoteProps[] {
    return flattenAllNotes(convertMdastToNoteHierarchy(parse(text), text)).filter(note => note.type === 'listItem').map(note => ({ ...note, stable_id: `story:${note.seq}` }));
}

function noteWith(headline: string): NoteProps {
    return listItems(BULLETS).find(note => note.headline_raw.startsWith(`+ ${headline}`))!;
}

function withView(note: NoteProps, expanded_ids: string[], setNoteExpanded: jest.Mock = jest.fn(), extra: Record<string, unknown> = {}): NoteProps {
    return {
        ...note,
        handlers: { setNoteExpanded } as unknown as NoteProps['handlers'],
        display_options: { view_id: 1, view_expanded_ids: expanded_ids, ...extra } as NoteProps['display_options'],
    };
}

// the card chunks are lazy, so a first render suspends; wait for the item's own arrow, which never suspends, to be there
async function mount(ui: ReactElement): Promise<ReturnType<typeof render>> {
    const result = render(<Suspense fallback={null}>{ui}</Suspense>);
    await screen.findAllByRole('button', { hidden: true }).catch(() => undefined);
    return result;
}

describe('ExpandableListItem, reached through the list item wrapper', () => {
    it('draws a bullet that has sub-bullets as a contracted expandable with its list hidden', async () => {
        const { container } = await mount(<GenericNoteWrapper {...withView(noteWith('Parent one'), [])} />);
        const arrow = screen.getAllByRole('button')[0];
        expect(arrow.getAttribute('aria-expanded')).toBe('false');
        expect(arrow.getAttribute('aria-label')).toBe('Expand item');
        expect(container.querySelector('li')!.getAttribute('data-expandable')).toBe('true');
        expect(container.querySelector('div[hidden] ul')).not.toBeNull();
    });

    it('draws a bullet with no sub-bullets as a plain item with no arrow', async () => {
        const { container } = await mount(<GenericNoteWrapper {...withView(noteWith('Plain bullet'), [])} />);
        expect(screen.queryByRole('button')).toBeNull();
        expect(container.querySelector('li')!.getAttribute('data-expandable')).toBeNull();
    });

    it('holds the rule bullet by bullet at every depth, so a nested parent is an expandable of its own', async () => {
        const { container } = await mount(<GenericNoteWrapper {...withView(noteWith('Parent one'), [])} />);
        // the outer parent and the inner one each carry an arrow, and the leaf under them carries none
        expect(container.querySelectorAll('li[data-expandable="true"]').length).toBe(2);
        expect(screen.getAllByRole('button', { hidden: true }).length).toBe(2);
    });

    it('asks the view to open it under its own key, and reads open from the view', async () => {
        const parent = noteWith('Parent one');
        const setNoteExpanded = jest.fn();
        const { unmount } = await mount(<GenericNoteWrapper {...withView(parent, [], setNoteExpanded)} />);
        fireEvent.click(screen.getAllByRole('button')[0]);
        expect(setNoteExpanded).toHaveBeenCalledTimes(1);
        expect(setNoteExpanded).toHaveBeenCalledWith(`${parent.stable_id}#open`, true);
        unmount();

        const { container } = await mount(<GenericNoteWrapper {...withView(parent, [`${parent.stable_id}#open`], setNoteExpanded)} />);
        const arrow = screen.getAllByRole('button')[0];
        expect(arrow.getAttribute('aria-expanded')).toBe('true');
        expect(arrow.getAttribute('aria-label')).toBe('Collapse item');
        // the outer list is shown; the inner bullet's own list is still contracted inside it
        expect(container.querySelector('li > div:not([hidden]) ul')).not.toBeNull();
        expect(container.querySelector('li > div > ul > li > div[hidden]')).not.toBeNull();
        fireEvent.click(arrow);
        expect(setNoteExpanded).toHaveBeenLastCalledWith(`${parent.stable_id}#open`, false);
    });

    it('keeps its own state when the note has no identity to key a view entry on', async () => {
        const parent = { ...withView(noteWith('Parent one'), []), stable_id: undefined } as NoteProps;
        await mount(<GenericNoteWrapper {...parent} />);
        const arrow = screen.getAllByRole('button')[0];
        expect(arrow.getAttribute('aria-expanded')).toBe('false');
        fireEvent.click(arrow);
        expect(screen.getAllByRole('button')[0].getAttribute('aria-expanded')).toBe('true');
        fireEvent.click(screen.getAllByRole('button')[0]);
        expect(screen.getAllByRole('button')[0].getAttribute('aria-expanded')).toBe('false');
    });

    it('keeps the task checkbox beside the arrow, and the arrow does not toggle the task', async () => {
        const task = noteWith('[ ] Task parent');
        const setNoteExpanded = jest.fn();
        const handlers = { setNoteExpanded, handleCheckboxToggle: jest.fn() } as unknown as NoteProps['handlers'];
        const { container } = await mount(<GenericNoteWrapper {...{ ...withView(task, [], setNoteExpanded), handlers }} />);
        const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
        expect(checkbox).not.toBeNull();
        expect(checkbox.checked).toBe(false);
        fireEvent.click(screen.getAllByRole('button')[0]);
        expect(setNoteExpanded).toHaveBeenCalledTimes(1);
        // the two are separate controls: the arrow is a button and the checkbox an input
        expect(screen.getAllByRole('button')[0]).not.toBe(checkbox);
    });

    it('never lets a press on the arrow reach the card around it, so it starts no drag and places no caret', async () => {
        const card_click = jest.fn();
        const card_pointer = jest.fn();
        await mount(<div onClick={card_click} onPointerDown={card_pointer} onMouseDown={card_pointer}><GenericNoteWrapper {...withView(noteWith('Parent one'), [])} /></div>);
        const arrow = screen.getAllByRole('button')[0];
        fireEvent.pointerDown(arrow);
        fireEvent.mouseDown(arrow);
        fireEvent.click(arrow);
        expect(card_click).not.toHaveBeenCalled();
        expect(card_pointer).not.toHaveBeenCalled();
    });

    it('is a native button, so Enter and Space reach it from the keyboard, and it announces its state', async () => {
        await mount(<GenericNoteWrapper {...withView(noteWith('Parent one'), [])} />);
        const arrow = screen.getAllByRole('button')[0];
        expect(arrow.tagName).toBe('BUTTON');
        expect(arrow.getAttribute('type')).toBe('button');
        expect(arrow.getAttribute('tabindex')).not.toBe('-1');
        expect(arrow.hasAttribute('aria-expanded')).toBe(true);
    });

    it('is drawn open, without storing it, when the caret of a focused card is inside its list', async () => {
        const parent = noteWith('Parent one');
        const inside = parent.children_body.find(child => 'seq' in child && (child as NoteProps).type === 'list') as NoteProps;
        const setNoteExpanded = jest.fn();
        await mount(<GenericNoteWrapper {...withView(parent, [], setNoteExpanded, { focused_seqs: [parent.seq], caret_offset: inside.position.start.offset + 2 })} />);
        expect(screen.getAllByRole('button')[0].getAttribute('aria-expanded')).toBe('true');
        expect(setNoteExpanded).not.toHaveBeenCalled();
    });

    it('is drawn open under Body display Next task when the first incomplete task sits in its list', async () => {
        const text = '### Story [](?id=story-b&status=doing)\n\n+ [X] done parent\n  + [ ] first unticked\n+ other\n  + [ ] later\n';
        const parent = listItems(text).find(note => note.headline_raw.includes('done parent'))!;
        const other = listItems(text).find(note => note.headline_raw.startsWith('+ other'))!;
        const settings = { bodyDisplay: 'nextTask' };
        const { unmount } = await mount(<GenericNoteWrapper {...withView(parent, [], jest.fn(), { settings })} />);
        expect(screen.getAllByRole('button')[0].getAttribute('aria-expanded')).toBe('true');
        unmount();
        await mount(<GenericNoteWrapper {...withView(other, [], jest.fn(), { settings })} />);
        expect(screen.getAllByRole('button')[0].getAttribute('aria-expanded')).toBe('false');
    });

    it('drops the caret before closing a bullet the caret held open', async () => {
        const parent = noteWith('Parent one');
        const inside = parent.children_body.find(child => 'seq' in child && (child as NoteProps).type === 'list') as NoteProps;
        const dismissed = jest.fn();
        const { container } = await mount(<GenericNoteWrapper {...withView(parent, [], jest.fn(), { focused_seqs: [parent.seq], caret_offset: inside.position.start.offset + 2 })} />);
        container.addEventListener('notethink-dismiss-caret', dismissed);
        fireEvent.click(screen.getAllByRole('button')[0]);
        expect(dismissed).toHaveBeenCalledTimes(1);
    });
});
