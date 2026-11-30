import * as vscode from 'vscode';
import { generateIdentifier } from '../lib/cryptoops';
import { docHashesOf, type TextChange } from '../lib/editops';
import { writeToErrorLog } from '../lib/errorops';
import { isWithinWorkspace } from '../lib/pathops';
import { planStoryMove, type StoryMoveRequest } from '../lib/storymoveops';

export const STORY_MOVE_MESSAGE_MOVE = 'storyMove';
export const STORY_MOVE_MESSAGE_RESULT = 'storyMoveResult';

// the outcomes a move is answered with; the webview owns the copy for each, so only the code crosses
export const STORY_MOVE_CODES = ['moved', 'moved_unsaved', 'unknown_doc', 'stale', 'bad_request', 'write_failed'] as const;
type StoryMoveCode = typeof STORY_MOVE_CODES[number];

/**
 * Moves a story's own text within its file on the user's own drag under file order (see `planStoryMove`).
 * A webview message names the file by the same path an `editText` message does, and is held to the same
 * trust: a `.md` file inside the workspace. The plan is worked out from the document's text as it is now,
 * through the panel's own edit path, so the move and the group's linetag land as one edit and one undo
 * step. A document whose text no longer hashes to the one the view drew from is refused and re-sent, and
 * so is a story or neighbour the text no longer holds. The file is then saved unless it already held
 * someone's unsaved edits, which a save would commit. Nothing here starts, stops or tells an agent.
 */
export class StoryMoveCommands {
    constructor(
        private readonly post: (message: Record<string, unknown>) => void,
        private readonly applyEdit: (doc_path: string, changes: TextChange[]) => Promise<void>,
        private readonly resolveUri: (doc_path: string) => vscode.Uri,
        private readonly resend: (document: vscode.TextDocument) => Promise<void>,
    ) {}

    /** true when the message was a story move request and has been answered, so the panel's own dispatch can carry on past it */
    public async handleMessage(e: Record<string, unknown>): Promise<boolean> {
        if (e.type !== STORY_MOVE_MESSAGE_MOVE) { return false; }
        await this.move(e);
        return true;
    }

    private answer(doc_path: string, code: StoryMoveCode): void {
        this.post({ type: STORY_MOVE_MESSAGE_RESULT, doc_path, code, ok: code === 'moved' || code === 'moved_unsaved' });
    }

    private async move(e: Record<string, unknown>): Promise<void> {
        const doc_path = typeof e.docPath === 'string' ? e.docPath : '';
        try {
            if (!doc_path || !isWithinWorkspace(doc_path, { requireExtension: '.md' })) { this.answer(doc_path, 'unknown_doc'); return; }
            const document = await vscode.workspace.openTextDocument(this.resolveUri(doc_path));
            const was_dirty = document.isDirty;
            const before_text = document.getText();
            const expected_hash = docHashesOf(e.doc_hashes)[doc_path];
            if (expected_hash !== undefined && expected_hash !== await generateIdentifier(before_text)) {
                await this.resend(document);
                this.answer(doc_path, 'stale');
                return;
            }
            const plan = planStoryMove(before_text, e as unknown as StoryMoveRequest);
            if ('code' in plan) {
                if (plan.code === 'stale') { await this.resend(document); }
                this.answer(doc_path, plan.code);
                return;
            }
            if (plan.changes.length === 0) { this.answer(doc_path, 'moved'); return; }
            await this.applyEdit(doc_path, plan.changes);
            if (document.getText() === before_text) { this.answer(doc_path, 'write_failed'); return; }
            if (!was_dirty && document.isDirty) { await document.save(); }
            this.answer(doc_path, was_dirty ? 'moved_unsaved' : 'moved');
        } catch (err) {
            writeToErrorLog('moveStory', `failed to move a story in ${doc_path}`, err);
            this.answer(doc_path, 'write_failed');
        }
    }
}
