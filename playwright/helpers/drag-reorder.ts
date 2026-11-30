import type { Page } from '@playwright/test';

/** the captured drag write: a `storyMove` under file order, or an `editText` under line tags only */
export interface DragMessage {
    type: string;
    docPath?: string;
    story?: { id: string; offset: number };
    above?: { id: string; offset: number };
    below?: { id: string; offset: number };
    group_changed?: boolean;
    field_changes?: Array<{ from: number; to?: number; insert: string }>;
    changes?: Array<{ from: number; to?: number; insert: string }>;
    changes_by_doc?: Record<string, Array<{ from: number; to?: number; insert: string }>>;
    doc_hashes?: Record<string, string>;
    [key: string]: unknown;
}

/** put a value in one view node's own `views` bag entry at the workspace scope and re-publish the cascade, the way the drawer's own settings do */
export async function seedWorkspaceViewSetting(page: Page, node_id: string, key: string, value: unknown): Promise<void> {
    await page.evaluate(([node, setting_key, setting_value]) => {
        const harness = window as unknown as { __nt_settings: { workspace: { views: Record<string, Record<string, unknown>> } }; __nt_publishSettings?: () => void };
        const views = harness.__nt_settings.workspace.views;
        views[node as string] = { ...views[node as string], [setting_key as string]: setting_value };
        harness.__nt_publishSettings?.();
    }, [node_id, key, value] as [string, string, unknown]);
}

/** makes a drag write ordering linetags and leave the file's order alone, as the Drag reorder setting does when set to line tags only */
export async function chooseLinetagsDragReorder(page: Page, node_id = 'kanban'): Promise<void> {
    await seedWorkspaceViewSetting(page, node_id, 'dragReorder', 'linetags');
}

/** the story move the drop posted, if any */
export function findStoryMove(messages: Array<{ type?: string }>): DragMessage | undefined {
    return messages.find((m) => m.type === 'storyMove') as DragMessage | undefined;
}

/** every `storyMove` posted, in order */
export function allStoryMoves(messages: Array<{ type?: string }>): DragMessage[] {
    return messages.filter((m) => m.type === 'storyMove') as DragMessage[];
}

/** the `editText` the drop posted, if any */
export function findEditText(messages: Array<{ type?: string }>): DragMessage | undefined {
    return messages.find((m) => m.type === 'editText') as DragMessage | undefined;
}

/** the linetag edits a drag message carries, whichever shape it has */
export function dragChangesOf(message: DragMessage): Array<{ from: number; to?: number; insert: string }> {
    if (message.field_changes) { return message.field_changes; }
    if (message.changes) { return message.changes; }
    if (message.changes_by_doc) { return Object.values(message.changes_by_doc).flat(); }
    return [];
}
