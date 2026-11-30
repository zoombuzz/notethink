import { useEffect, useRef, useState } from 'react';
import * as l10n from '@vscode/l10n';

// the host's answer to a story move, and how long a notice about it stays
export const STORY_MOVE_RESULT_MESSAGE_TYPE = 'storyMoveResult';
const NOTICE_MS = 6000;

/** the notice for a story move the host refused or could only part complete; undefined for a move that was made and saved */
export function storyMoveNotice(code: string): string | undefined {
    switch (code) {
        case 'moved': return undefined;
        case 'moved_unsaved': return l10n.t('Moved, but the file has other unsaved edits, so it is not saved yet.');
        case 'stale': return l10n.t('The file changed before the move landed, so nothing was moved. The board shows the file as it is now.');
        case 'unknown_doc': return l10n.t('This file is not one the board can edit, so nothing was moved.');
        default: return l10n.t('The story could not be moved, so nothing was changed.');
    }
}

/**
 * Listens for the host's answer to a story move and returns the notice to show, if any. A refused or failed
 * move also calls `onRefused`, so the board stops holding the card in a place the file never took.
 */
export function useStoryMoveResult(onRefused: () => void): string | undefined {
    const [notice, setNotice] = useState<string | undefined>(undefined);
    const refused_ref = useRef(onRefused);
    refused_ref.current = onRefused;
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const listener = (event: MessageEvent): void => {
            const data = event.data as Record<string, unknown> | null;
            if (!data || data.type !== STORY_MOVE_RESULT_MESSAGE_TYPE) { return; }
            clearTimeout(timer);
            setNotice(storyMoveNotice(String(data.code)));
            if (data.ok !== true) { refused_ref.current(); }
            timer = setTimeout(() => { setNotice(undefined); }, NOTICE_MS);
        };
        window.addEventListener('message', listener);
        return () => { window.removeEventListener('message', listener); clearTimeout(timer); };
    }, []);
    return notice;
}
