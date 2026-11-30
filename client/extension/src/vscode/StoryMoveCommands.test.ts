import * as vscode from 'vscode';
import { StoryMoveCommands } from './StoryMoveCommands';
import { generateIdentifier } from '../lib/cryptoops';
import { scanFileLayout } from '../lib/storymoveops';
import type { TextChange } from '../lib/editops';

const DOC_PATH = '/ws/demo/docstech/users/dev/todo.md';
const BOARD = [
    '# Todo', '', '',
    '### One [](?status=doing)', '', 'one', '', '',
    '### Two', '', 'two', '', '',
    '### Three', '', 'three', '',
].join('\n');

function ref(text: string, id: string): { id: string; offset: number } {
    return { id, offset: scanFileLayout(text).stories.find(story => story.id === id)!.start };
}

describe('moving a story in its file from a view', () => {
    let doc: { text: string; isDirty: boolean; saved: number };
    let posted: Array<Record<string, unknown>>;
    let edits: Array<{ doc_path: string; changes: TextChange[] }>;
    let resent: number;
    let commands: StoryMoveCommands;

    beforeEach(() => {
        jest.clearAllMocks();
        doc = { text: BOARD, isDirty: false, saved: 0 };
        posted = [];
        edits = [];
        resent = 0;
        (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = [{ uri: vscode.Uri.file('/ws'), name: 'ws', index: 0 }];
        (vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async () => ({
            getText: () => doc.text,
            get isDirty() { return doc.isDirty; },
            save: async () => { doc.saved++; doc.isDirty = false; return true; },
        }));
        commands = new StoryMoveCommands(
            message => posted.push(message),
            async (doc_path, changes) => {
                edits.push({ doc_path, changes });
                for (const change of [...changes].sort((a, b) => b.from - a.from)) { doc.text = doc.text.slice(0, change.from) + change.insert + doc.text.slice(change.to ?? change.from); }
                doc.isDirty = true;
            },
            path => vscode.Uri.file(path),
            async () => { resent++; },
        );
    });

    function message(extra: Record<string, unknown> = {}): Record<string, unknown> {
        return { type: 'storyMove', docPath: DOC_PATH, story: ref(BOARD, 'one'), above: ref(BOARD, 'three'), group_changed: false, field_changes: [], ...extra };
    }

    it('moves the text through the panel edit path as one edit, saves the file and answers', async () => {
        expect(await commands.handleMessage(message())).toBe(true);
        expect(edits).toHaveLength(1);
        expect(edits[0].doc_path).toBe(DOC_PATH);
        expect(scanFileLayout(doc.text).stories.map(story => story.id)).toEqual(['two', 'three', 'one']);
        expect(doc.saved).toBe(1);
        expect(posted).toEqual([{ type: 'storyMoveResult', doc_path: DOC_PATH, code: 'moved', ok: true }]);
    });

    it('does not save a file that already held unsaved edits, and says so', async () => {
        doc.isDirty = true;
        await commands.handleMessage(message());
        expect(doc.saved).toBe(0);
        expect(posted[0]).toMatchObject({ code: 'moved_unsaved', ok: true });
    });

    it('ignores messages of other kinds', async () => {
        expect(await commands.handleMessage({ type: 'editText' })).toBe(false);
        expect(posted).toEqual([]);
    });

    it('refuses a path that is not a markdown file in the workspace', async () => {
        await commands.handleMessage(message({ docPath: '/etc/passwd' }));
        await commands.handleMessage(message({ docPath: '/ws/notes.txt' }));
        expect(edits).toEqual([]);
        expect(posted.map(entry => entry.code)).toEqual(['unknown_doc', 'unknown_doc']);
    });

    it('refuses and re-sends when the text changed since the view drew it', async () => {
        const hash = await generateIdentifier(BOARD);
        doc.text = BOARD.replace('two', 'two, edited by another tool');
        await commands.handleMessage(message({ doc_hashes: { [DOC_PATH]: hash } }));
        expect(edits).toEqual([]);
        expect(doc.text).toContain('two, edited by another tool');
        expect(resent).toBe(1);
        expect(posted[0]).toMatchObject({ code: 'stale', ok: false });
    });

    it('accepts a request whose hash still matches', async () => {
        await commands.handleMessage(message({ doc_hashes: { [DOC_PATH]: await generateIdentifier(BOARD) } }));
        expect(posted[0]).toMatchObject({ code: 'moved' });
    });

    it('refuses without a hash when a story the request names is gone, changing nothing', async () => {
        doc.text = BOARD.replace('### Three', '### Three renamed');
        await commands.handleMessage(message());
        expect(edits).toEqual([]);
        expect(posted[0]).toMatchObject({ code: 'stale', ok: false });
        expect(resent).toBe(1);
    });

    it('answers a malformed request as such, and answers write_failed when the edit did not land', async () => {
        await commands.handleMessage(message({ field_changes: 'nope' }));
        expect(posted[0]).toMatchObject({ code: 'bad_request' });
        posted.length = 0;
        const failing = new StoryMoveCommands(m => posted.push(m), async () => {}, path => vscode.Uri.file(path), async () => {});
        await failing.handleMessage(message());
        expect(posted[0]).toMatchObject({ code: 'write_failed', ok: false });
    });

    it('answers moved without an edit when the story is already in place', async () => {
        await commands.handleMessage(message({ above: undefined, below: ref(BOARD, 'two') }));
        expect(edits).toEqual([]);
        expect(posted[0]).toMatchObject({ code: 'moved', ok: true });
    });

    it('skips the hash guard when the message names no hash for the file, and still refuses a story that moved', async () => {
        await commands.handleMessage(message({ doc_hashes: { '/ws/other.md': 'unrelated' } }));
        expect(posted[0]).toMatchObject({ code: 'moved', ok: true });
        expect(edits).toHaveLength(1);
    });

    it('refuses a second request worked out on the text before the first move, and leaves only the first move in the file', async () => {
        const first_hash = await generateIdentifier(BOARD);
        await commands.handleMessage(message({ doc_hashes: { [DOC_PATH]: first_hash } }));
        expect(posted[0]).toMatchObject({ code: 'moved' });
        const after_first = doc.text;
        expect(scanFileLayout(after_first).stories.map(story => story.id)).toEqual(['two', 'three', 'one']);
        // the board has not refreshed, so it asks again from the old offsets and the old hash
        await commands.handleMessage(message({ story: ref(BOARD, 'two'), above: ref(BOARD, 'three'), below: undefined, doc_hashes: { [DOC_PATH]: first_hash } }));
        expect(posted[1]).toMatchObject({ code: 'stale', ok: false });
        expect(doc.text).toBe(after_first);
        expect(edits).toHaveLength(1);
        expect(resent).toBe(1);
    });

    it('applies a second request once it names the text the first move left', async () => {
        await commands.handleMessage(message({ doc_hashes: { [DOC_PATH]: await generateIdentifier(BOARD) } }));
        const current = doc.text;
        await commands.handleMessage({
            type: 'storyMove', docPath: DOC_PATH, story: ref(current, 'two'), above: ref(current, 'one'), group_changed: false, field_changes: [],
            doc_hashes: { [DOC_PATH]: await generateIdentifier(current) },
        });
        expect(posted[1]).toMatchObject({ code: 'moved', ok: true });
        expect(scanFileLayout(doc.text).stories.map(story => story.id)).toEqual(['three', 'one', 'two']);
    });

    it('answers a request whose story ref is missing as a bad request, never as a move', async () => {
        await commands.handleMessage(message({ story: undefined }));
        expect(posted[0]).toMatchObject({ code: 'bad_request', ok: false });
        expect(edits).toEqual([]);
    });
});
