import * as vscode from 'vscode';
import { BoardLineCommands, type BoardLineLookup } from './BoardLineCommands';
import type { BoardLineFacts } from '../lib/coordinatorops';
import type { TextChange } from '../lib/editops';

const BOARD_PATH = 'demo/docstech/users/dev/todo.md';
const ABS_PATH = '/ws/demo/docstech/users/dev/todo.md';
const BOARD = [
    '# Todo',
    '',
    '',
    '### Shipped [](?id=shipped&status=code-review)',
    '',
    '',
    '### Next [](?id=next)',
    '',
    '',
    '### Later [](?id=later&sent=go-1)',
    '',
].join('\n');

describe('moving a board build line from a view', () => {
    let doc: { text: string; isDirty: boolean; saved: number };
    let posted: Array<Record<string, unknown>>;
    let edits: Array<{ abs_path: string; changes: TextChange[] }>;
    let refreshed: number;
    let facts: BoardLineFacts;
    let known: boolean;
    let commands: BoardLineCommands;

    beforeEach(() => {
        jest.clearAllMocks();
        doc = { text: BOARD, isDirty: false, saved: 0 };
        posted = [];
        edits = [];
        refreshed = 0;
        facts = {};
        known = true;
        (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = [{ uri: vscode.Uri.file('/ws'), name: 'ws', index: 0 }];
        (vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async () => ({
            getText: () => doc.text,
            get isDirty() { return doc.isDirty; },
            save: async () => { doc.saved++; doc.isDirty = false; return true; },
        }));
        const lookup: BoardLineLookup = {
            boardContextFor: async doc_path => (known && doc_path === BOARD_PATH ? { abs_path: ABS_PATH, facts } : undefined),
            refresh: () => { refreshed++; },
        };
        commands = new BoardLineCommands(
            lookup,
            message => posted.push(message),
            async (abs_path, changes) => {
                edits.push({ abs_path, changes });
                for (const change of [...changes].sort((a, b) => b.from - a.from)) { doc.text = doc.text.slice(0, change.from) + change.insert + doc.text.slice(change.to ?? change.from); }
                doc.isDirty = true;
            },
            absolute_path => vscode.Uri.file(absolute_path),
        );
    });

    it('hands over the stories down to the drop through the panel edit path, saves the board and asks for a rescan', async () => {
        expect(await commands.handleMessage({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 2 })).toBe(true);
        expect(edits).toHaveLength(1);
        expect(edits[0].abs_path).toBe(ABS_PATH);
        const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        expect(doc.text).toBe(BOARD.replace('### Next [](?id=next)', `### Next [](?id=next&sent=go-${date})`).replace('### Later [](?id=later&sent=go-1)', '### Later [](?id=later)'));
        expect(doc.saved).toBe(1);
        expect(refreshed).toBe(1);
        expect(posted).toEqual([{ type: 'boardLineResult', doc_path: BOARD_PATH, code: 'moved', ok: true }]);
    });

    it('takes the sent tag off the stories below a drop higher up', async () => {
        await commands.handleMessage({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 1 });
        expect(doc.text).toBe(BOARD.replace('### Later [](?id=later&sent=go-1)', '### Later [](?id=later)'));
    });

    it('leaves a board that already held unsaved edits unsaved, and says so', async () => {
        doc.isDirty = true;
        await commands.handleMessage({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 1 });
        expect(doc.saved).toBe(0);
        expect(posted[0]).toMatchObject({ code: 'moved_unsaved', ok: true });
    });

    it('edits nothing when the move changes nothing', async () => {
        doc.text = BOARD.replace('### Next [](?id=next)', '### Next [](?id=next&sent=go-1)');
        await commands.handleMessage({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 3 });
        expect(edits).toEqual([]);
        expect(posted[0]).toMatchObject({ code: 'moved', ok: true });
    });

    it('refuses a board that is not listed, a drop above the ship line or a story in flight, and a drop off the board', async () => {
        await commands.handleMessage({ type: 'boardLineMove', doc_path: 'other/docstech/users/dev/todo.md', after: 2 });
        await commands.handleMessage({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 0 });
        await commands.handleMessage({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 9 });
        await commands.handleMessage({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 'x' });
        facts = { in_flight: ['later'] };
        await commands.handleMessage({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 2 });
        expect(posted.map(message => message.code)).toEqual(['unknown_board', 'above_floor', 'bad_position', 'bad_position', 'above_floor']);
        expect(edits).toEqual([]);
        expect(doc.text).toBe(BOARD);
    });

    it('reports a failed edit when the board did not change', async () => {
        const lookup: BoardLineLookup = { boardContextFor: async () => ({ abs_path: ABS_PATH, facts: {} }), refresh: () => undefined };
        const stuck = new BoardLineCommands(lookup, message => posted.push(message), async () => undefined, absolute_path => vscode.Uri.file(absolute_path));
        await stuck.handleMessage({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 2 });
        expect(posted[0]).toMatchObject({ code: 'write_failed', ok: false });
    });

    it('refuses a board outside the workspace', async () => {
        const lookup: BoardLineLookup = { boardContextFor: async () => ({ abs_path: '/elsewhere/todo.md', facts: {} }), refresh: () => undefined };
        const outside = new BoardLineCommands(lookup, message => posted.push(message), async () => undefined, absolute_path => vscode.Uri.file(absolute_path));
        await outside.handleMessage({ type: 'boardLineMove', doc_path: BOARD_PATH, after: 2 });
        expect(posted[0]).toMatchObject({ code: 'unknown_board', ok: false });
    });

    it('passes a message that is not a board line request back to the panel', async () => {
        expect(await commands.handleMessage({ type: 'editText' })).toBe(false);
        expect(posted).toEqual([]);
    });
});
