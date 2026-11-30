import * as vscode from 'vscode';
import { planBoardMove, type BoardLineFacts } from '../lib/coordinatorops';
import type { TextChange } from '../lib/editops';
import { writeToErrorLog } from '../lib/errorops';
import { isWithinWorkspace } from '../lib/pathops';

export const BOARD_LINE_MESSAGE_MOVE = 'boardLineMove';
export const BOARD_LINE_MESSAGE_RESULT = 'boardLineResult';

// the outcomes a move is answered with; the webview owns the copy for each, so only the code crosses
export const BOARD_LINE_MOVE_CODES = ['moved', 'moved_unsaved', 'unknown_board', 'bad_position', 'above_floor', 'write_failed'] as const;

/**
 * What the command needs from the analyser: a board's path and facts read now, and a prompt rescan.
 * Narrow on purpose, so the command can be tested against a stub.
 */
export interface BoardLineLookup {
    boardContextFor(doc_path: string): Promise<{ abs_path: string; facts: BoardLineFacts } | undefined>;
    refresh(): void;
}

/**
 * Moves a board's build target line on the user's own drag, by moving the line's own text (see
 * `planBoardMove`). A webview message names a board by its workspace-relative path, never an absolute
 * one: the path must be a board the analyser lists, so a request cannot reach a file it did not point at.
 * The plan is worked out from the document's text as it is now, through the panel's own edit path, and
 * the board is then saved unless it already held someone's unsaved edits, which a save would commit.
 * Nothing here starts, stops or tells an agent: a coordinator picks the change up from the saved file.
 */
export class BoardLineCommands {
    constructor(
        private readonly lookup: BoardLineLookup,
        private readonly post: (message: Record<string, unknown>) => void,
        private readonly applyEdit: (abs_path: string, changes: TextChange[]) => Promise<void>,
        private readonly resolveUri: (absolute_path: string) => vscode.Uri,
    ) {}

    /** true when the message was a board line request and has been answered, so the panel's own dispatch can carry on past it */
    public async handleMessage(e: Record<string, unknown>): Promise<boolean> {
        if (e.type !== BOARD_LINE_MESSAGE_MOVE) { return false; }
        await this.move(e);
        return true;
    }

    private answer(doc_path: string, code: typeof BOARD_LINE_MOVE_CODES[number]): void {
        this.post({ type: BOARD_LINE_MESSAGE_RESULT, doc_path, code, ok: code === 'moved' || code === 'moved_unsaved' });
    }

    private async move(e: Record<string, unknown>): Promise<void> {
        const doc_path = typeof e.doc_path === 'string' ? e.doc_path : '';
        const after = typeof e.after === 'number' ? e.after : Number.NaN;
        const after_id = typeof e.after_id === 'string' ? e.after_id : undefined;
        const insert = e.insert === true;
        try {
            const board = await this.lookup.boardContextFor(doc_path);
            if (!board || !isWithinWorkspace(board.abs_path, { requireExtension: '.md' })) { this.answer(doc_path, 'unknown_board'); return; }
            const document = await vscode.workspace.openTextDocument(this.resolveUri(board.abs_path));
            const was_dirty = document.isDirty;
            const before_text = document.getText();
            const plan = planBoardMove(before_text, board.facts, after, after_id, insert);
            if ('code' in plan) { this.answer(doc_path, plan.code); return; }
            if (plan.changes.length === 0) { this.answer(doc_path, 'moved'); return; }
            await this.applyEdit(board.abs_path, plan.changes);
            if (document.getText() === before_text) { this.answer(doc_path, 'write_failed'); return; }
            if (!was_dirty && document.isDirty) { await document.save(); }
            this.lookup.refresh();
            this.answer(doc_path, was_dirty ? 'moved_unsaved' : 'moved');
        } catch (err) {
            writeToErrorLog('moveBoardLine', `failed to set the build target line of ${doc_path}`, err);
            this.answer(doc_path, 'write_failed');
        }
    }
}
