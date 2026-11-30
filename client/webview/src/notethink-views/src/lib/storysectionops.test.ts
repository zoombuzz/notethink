import { convertMdastToNoteHierarchy } from './convertMdastToNoteHierarchy';
import { flattenAllNotes, isInSectionedStory, isSectionForcedOpen, isStorySection } from './noteops';
import { parse } from './parseops';
import type { NoteProps } from '../types/NoteProps';

const BOARD = [
    '# Todo',
    '',
    '### With sections',
    '',
    'a description',
    '',
    '#### Questions',
    '',
    '+ an open question',
    '',
    '#### Tasks',
    '',
    '+ [ ] a task',
    '  + [ ] a sub task',
    '',
    '### Plain story',
    '',
    '+ [ ] outer',
    '  + [ ] inner',
    '',
].join('\n');

function notes(): NoteProps[] {
    return flattenAllNotes(convertMdastToNoteHierarchy(parse(BOARD), BOARD));
}

function named(prefix: string): NoteProps {
    return notes().find(note => note.headline_raw.startsWith(prefix))!;
}

describe('story sections', () => {
    it('are the headings below a story, never the story or the headings above it', () => {
        expect(isStorySection(named('#### Questions'))).toBe(true);
        expect(isStorySection(named('#### Tasks'))).toBe(true);
        expect(isStorySection(named('### With sections'))).toBe(false);
        expect(isStorySection(named('# Todo'))).toBe(false);
    });
    it('draw the bullets of a story that has them plain, and keep the expandable bullets of one that has none', () => {
        const items = notes().filter(note => note.type === 'listItem');
        const sectioned = items.find(note => note.headline_raw.includes('a task'))!;
        const plain = items.find(note => note.headline_raw.includes('outer'))!;
        expect(isInSectionedStory(sectioned)).toBe(true);
        expect(isInSectionedStory(plain)).toBe(false);
    });
    it('are forced open for a caret in their body and for the next task, never for a caret on the heading', () => {
        const tasks = named('#### Tasks');
        const focused = (caret: number, body_display?: string): NoteProps => ({
            ...tasks,
            display_options: { focused_seqs: [tasks.seq], caret_offset: caret, settings: { bodyDisplay: body_display } } as NoteProps['display_options'],
        });
        expect(isSectionForcedOpen(focused(tasks.position.start.offset))).toBe(false);
        expect(isSectionForcedOpen(focused(BOARD.indexOf('a sub task')))).toBe(true);
        expect(isSectionForcedOpen({ ...tasks, display_options: { settings: { bodyDisplay: 'nextTask' } } as NoteProps['display_options'] })).toBe(true);
        const questions = named('#### Questions');
        expect(isSectionForcedOpen({ ...questions, display_options: { settings: { bodyDisplay: 'nextTask' } } as NoteProps['display_options'] })).toBe(false);
    });
    it('count a heading of any depth below the story, so a deeper heading inside a section is a section of its own', () => {
        const text = '# File\n\n## Part\n\n### Story [](?id=s)\n\n#### Section\n\n##### Deeper\n\n###### Deepest\n\n## Next part\n';
        const all = flattenAllNotes(convertMdastToNoteHierarchy(parse(text), text));
        const heading = (prefix: string): NoteProps => all.find(note => note.type === 'heading' && note.headline_raw.startsWith(prefix))!;
        expect(['#### Section', '##### Deeper', '###### Deepest'].map(prefix => isStorySection(heading(prefix)))).toEqual([true, true, true]);
        // a file's own # and ## headings, and the story itself, never fold
        expect(['# File', '## Part', '### Story', '## Next part'].map(prefix => isStorySection(heading(prefix)))).toEqual([false, false, false, false]);
    });
    it('do not make a heading below a ## or # one a section when no story sits between them', () => {
        const text = '# File\n\n## Part\n\n#### Orphan heading\n';
        const all = flattenAllNotes(convertMdastToNoteHierarchy(parse(text), text));
        expect(isStorySection(all.find(note => note.headline_raw.startsWith('#### Orphan'))!)).toBe(false);
    });
    it('are forced open for a caret in a nested section, which draws every section above it open too', () => {
        const text = '### Story [](?id=s)\n\n#### Outer\n\n##### Inner\n\ninner words\n';
        const all = flattenAllNotes(convertMdastToNoteHierarchy(parse(text), text));
        const caret = text.indexOf('inner words');
        const forced = (prefix: string): boolean => {
            const note = all.find(candidate => candidate.type === 'heading' && candidate.headline_raw.startsWith(prefix))!;
            return isSectionForcedOpen({ ...note, display_options: { focused_seqs: [note.seq], caret_offset: caret } as NoteProps['display_options'] });
        };
        expect(forced('#### Outer')).toBe(true);
        expect(forced('##### Inner')).toBe(true);
    });
});
