import { test, expect, type Frame, type Page } from '@playwright/test';
import { type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { freePort, openBoardInViewer, startWebHost, stopWebHost, webviewFrame } from '../helpers/real-host';

/**
 * End-to-end coverage for "a drag moves the story's own text in its file". Drives a real VS Code web host
 * (@vscode/test-web serving the built extension) over a generated workspace, drags a card in the board by
 * keyboard and reads the saved document back from the text editor: within a group, over the build target
 * line, across groups, in a file whose story holds a fenced `### ` line and `####` sections, and a request
 * the file has moved on from, which the host must refuse and leave the file as it was.
 */
const BUILD_TARGET_LINE = '--- build target ---';
// the group a single opened board falls in when grouped by first level folder, since no folder is known for it
const PROJECT_GROUP = 'untagged';

interface StoryBlock { id: string; title: string; status: string; extra?: string[] }

const STORIES: Record<string, StoryBlock> = {
    alpha: { id: 'alpha', title: 'Alpha', status: 'doing' },
    beta: { id: 'beta', title: 'Beta', status: 'doing' },
    gamma: { id: 'gamma', title: 'Gamma', status: 'doing' },
    delta: { id: 'delta', title: 'Delta', status: 'doing' },
    echo: { id: 'echo', title: 'Echo', status: 'testing' },
};

// a story's lines: its heading, then a task, then any extra lines
function storyLines(story: StoryBlock): string[] {
    return [`### ${story.title} [](?id=${story.id}&status=${story.status})`, '', ...(story.extra ?? []), '+ [ ] a task'];
}

// a board's lines for stories (and the divider line, named `line`) in file order, two blank lines between entries
function boardText(order: string[], overrides: Record<string, Partial<StoryBlock>> = {}, stories: Record<string, StoryBlock> = STORIES): string {
    const entries = order.map(name => name === 'line' ? [BUILD_TARGET_LINE] : storyLines({ ...stories[name], ...overrides[name] }));
    return ['# Todo [](?nt_view=kanban)', '', '', ...entries.flatMap(entry => [...entry, '', '']).slice(0, -1)].join('\n');
}

// the same board as a line view, which groups by first level folder unless told otherwise
function lineBoardText(order: string[]): string {
    return boardText(order).replace('# Todo [](?nt_view=kanban)', '# Todo [](?nt_view=line)');
}

function nonBlank(text: string): string[] {
    return text.split('\n').map(line => line.trimEnd()).filter(line => line.length > 0);
}

async function viewerFrame(page: Page): Promise<Frame> {
    await expect.poll(() => webviewFrame(page, 'view-settings-button'), { timeout: 90_000 }).toBeDefined();
    return (await webviewFrame(page, 'view-settings-button')) as Frame;
}

// the cards of a column, top to bottom, by the title they show
async function columnCards(frame: Frame, column: string): Promise<string[]> {
    return frame.locator(`[role="region"][aria-label="${column}"] [data-rfd-drag-handle-draggable-id]`).evaluateAll(
        nodes => nodes.map(node => (node.querySelector('h1, h2, h3, h4')?.textContent ?? '').trim()),
    );
}

// the board as the text editor holds it, and whether it is unsaved (the workspace is virtual, so the editor is the file)
async function readFile(page: Page): Promise<{ lines: string[]; dirty: boolean }> {
    const text_tab = page.getByRole('tab', { name: 'todo.md' });
    const viewer_tab = page.getByRole('tab', { name: 'NoteThink' });
    await text_tab.click();
    await expect(page.locator('.monaco-editor .view-lines').first()).toBeVisible({ timeout: 30_000 });
    const lines = nonBlank((await page.locator('.monaco-editor .view-lines').first().innerText()).replace(/ /g, ' '));
    const dirty = await text_tab.evaluate(el => el.className.includes('dirty'));
    await viewer_tab.click();
    return { lines, dirty };
}

// the keyboard sensor: Space lifts the card, an arrow key moves it a place, Space drops it
async function keyboardMove(page: Page, frame: Frame, column: string, title: string, key: 'ArrowUp' | 'ArrowDown' | 'ArrowRight' | 'ArrowLeft', times: number, settle_ms = 250): Promise<void> {
    const handle = frame.locator(`[role="region"][aria-label="${column}"] [data-rfd-drag-handle-draggable-id]`).filter({ hasText: title }).first();
    await handle.focus();
    await expect(handle).toBeFocused();
    await page.keyboard.press('Space');
    for (let i = 0; i < times; i++) {
        await page.waitForTimeout(settle_ms);
        await page.keyboard.press(key);
    }
    await page.waitForTimeout(settle_ms);
    await page.keyboard.press('Space');
}

test.describe('A board drag moves the story in its file, on a real extension host', () => {
    test.describe.configure({ retries: 0 });
    let workspace: string;
    let server: ChildProcess;
    let port: number;

    const fenced_alpha: StoryBlock = {
        id: 'alpha', title: 'Alpha', status: 'doing',
        extra: ['```text', '### not a story', '```', '', '#### Alpha notes', '', 'a note under a section', ''],
    };

    test.beforeAll(async () => {
        workspace = mkdtempSync(join(tmpdir(), 'notethink-story-move-'));
        const boards: Record<string, string> = {
            moves: boardText(['alpha', 'beta', 'line', 'gamma', 'delta', 'echo']),
            fenced: boardText(['alpha', 'beta'], {}, { alpha: fenced_alpha, beta: STORIES.beta }),
            stale: boardText(['alpha', 'beta', 'gamma']),
            second: boardText(['alpha', 'beta', 'gamma', 'delta']),
            project: lineBoardText(['alpha', 'beta', 'gamma', 'delta']),
        };
        for (const [user, text] of Object.entries(boards)) {
            const dir = join(workspace, 'docstech', 'users', user);
            mkdirSync(dir, { recursive: true });
            writeFileSync(join(dir, 'todo.md'), text);
        }
        port = await freePort();
        server = await startWebHost(port, workspace);
    });

    test.afterAll(() => {
        stopWebHost(server);
        rmSync(workspace, { recursive: true, force: true });
    });

    test('a story moves within its group, stays on its side of the build target line when dropped in the gap, crosses it when dropped past a card beyond, and changes group with its text moved and its status written', async ({ page }) => {
        test.setTimeout(420_000);
        await openBoardInViewer(page, port, 'moves');
        let frame = await viewerFrame(page);
        await expect.poll(() => columnCards(frame, 'doing')).toEqual(['Alpha', 'Beta', 'Gamma', 'Delta']);
        expect(await readFile(page)).toEqual({ lines: nonBlank(boardText(['alpha', 'beta', 'line', 'gamma', 'delta', 'echo'])), dirty: false });

        // dropped in the gap that holds the line, from above: Alpha stays above the line, after Beta
        await keyboardMove(page, frame, 'doing', 'Alpha', 'ArrowDown', 1);
        await expect.poll(() => readFile(page).then(file => file.lines)).toEqual(nonBlank(boardText(['beta', 'alpha', 'line', 'gamma', 'delta', 'echo'])));
        frame = await viewerFrame(page);
        await expect.poll(() => columnCards(frame, 'doing')).toEqual(['Beta', 'Alpha', 'Gamma', 'Delta']);
        expect((await readFile(page)).dirty).toBe(false);

        // dropped in the gap from below: Delta stays below the line, before Gamma
        await keyboardMove(page, frame, 'doing', 'Delta', 'ArrowUp', 1);
        await expect.poll(() => readFile(page).then(file => file.lines)).toEqual(nonBlank(boardText(['beta', 'alpha', 'line', 'delta', 'gamma', 'echo'])));
        frame = await viewerFrame(page);
        await expect.poll(() => columnCards(frame, 'doing')).toEqual(['Beta', 'Alpha', 'Delta', 'Gamma']);

        // dropped two places down, past the card beyond the line: Beta crosses it
        await keyboardMove(page, frame, 'doing', 'Beta', 'ArrowDown', 2);
        await expect.poll(() => readFile(page).then(file => file.lines)).toEqual(nonBlank(boardText(['alpha', 'line', 'delta', 'beta', 'gamma', 'echo'])));
        frame = await viewerFrame(page);
        await expect.poll(() => columnCards(frame, 'doing')).toEqual(['Alpha', 'Delta', 'Beta', 'Gamma']);

        // into another group: Gamma's text moves after Echo's and its status is rewritten, in one edit
        await keyboardMove(page, frame, 'doing', 'Gamma', 'ArrowRight', 1);
        await expect.poll(() => readFile(page).then(file => file.lines)).toEqual(nonBlank(boardText(['alpha', 'line', 'delta', 'beta', 'echo', 'gamma'], { gamma: { status: 'testing' } })));
        frame = await viewerFrame(page);
        await expect.poll(() => columnCards(frame, 'testing')).toEqual(expect.arrayContaining(['Echo', 'Gamma']));
        const after = await readFile(page);
        expect(after.dirty).toBe(false);
        // the divider line is still there exactly once and never moved relative to Alpha
        expect(after.lines.filter(line => line === BUILD_TARGET_LINE)).toHaveLength(1);
    });

    test('a story with a fenced ### line and #### sections moves whole, and the fenced line is not taken for a story', async ({ page }) => {
        test.setTimeout(300_000);
        await openBoardInViewer(page, port, 'fenced');
        const frame = await viewerFrame(page);
        await expect.poll(() => columnCards(frame, 'doing')).toEqual(['Alpha', 'Beta']);
        await keyboardMove(page, frame, 'doing', 'Alpha', 'ArrowDown', 1);
        await expect.poll(() => readFile(page).then(file => file.lines)).toEqual(nonBlank(boardText(['beta', 'alpha'], {}, { alpha: fenced_alpha, beta: STORIES.beta })));
        const after = await readFile(page);
        expect(after.dirty).toBe(false);
        expect(after.lines.filter(line => line === '### not a story')).toHaveLength(1);
        expect(after.lines.indexOf('#### Alpha notes')).toBeGreaterThan(after.lines.indexOf('### Alpha [](?id=alpha&status=doing)'));
    });

    test('a move the file has moved on from is refused with a notice and leaves the file as the user left it', async ({ page }) => {
        test.setTimeout(300_000);
        await openBoardInViewer(page, port, 'stale');
        const frame = await viewerFrame(page);
        await expect.poll(() => columnCards(frame, 'doing')).toEqual(['Alpha', 'Beta', 'Gamma']);
        // hold the board's own storyMove request back, so the file can change between the drop and the host reading it
        await frame.evaluate(() => {
            const win = window as unknown as { __notethinkVscodeApi: { postMessage: (message: unknown) => void }; __held: unknown[]; __release: () => void };
            const real = win.__notethinkVscodeApi;
            win.__held = [];
            win.__notethinkVscodeApi = { ...real, postMessage: (message: unknown) => { if ((message as { type?: string }).type === 'storyMove') { win.__held.push(message); } else { real.postMessage(message); } } } as typeof real;
            win.__release = () => { for (const message of win.__held) { real.postMessage(message); } win.__held = []; };
        });
        await keyboardMove(page, frame, 'doing', 'Alpha', 'ArrowDown', 2);
        await expect.poll(() => frame.evaluate(() => (window as unknown as { __held: unknown[] }).__held.length)).toBe(1);
        // the user edits the file in the text editor before the request reaches the host
        const text_tab = page.getByRole('tab', { name: 'todo.md' });
        await text_tab.click();
        await page.locator('.monaco-editor .view-lines').first().click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type('typed after the drop');
        await page.getByRole('tab', { name: 'NoteThink' }).click();
        const fresh = await viewerFrame(page);
        await fresh.evaluate(() => (window as unknown as { __release: () => void }).__release());
        await expect(fresh.getByTestId('story-move-notice')).toContainText('The file changed before the move landed, so nothing was moved.');
        const file = await readFile(page);
        expect(file.lines).toEqual([...nonBlank(boardText(['alpha', 'beta', 'gamma'])), 'typed after the drop']);
        await expect.poll(() => columnCards(fresh, 'doing')).toEqual(['Alpha', 'Beta', 'Gamma']);
    });

    test('a board grouped by project moves a story within its own project and writes no project field to the file', async ({ page }) => {
        test.setTimeout(300_000);
        await openBoardInViewer(page, port, 'project');
        let frame = await viewerFrame(page);
        await expect.poll(() => columnCards(frame, PROJECT_GROUP)).toEqual(['Alpha', 'Beta', 'Gamma', 'Delta']);
        expect((await readFile(page)).lines).toEqual(nonBlank(lineBoardText(['alpha', 'beta', 'gamma', 'delta'])));
        frame = await viewerFrame(page);
        await keyboardMove(page, frame, PROJECT_GROUP, 'Alpha', 'ArrowDown', 2);
        await expect.poll(() => readFile(page).then(file => file.lines)).toEqual(nonBlank(lineBoardText(['beta', 'gamma', 'alpha', 'delta'])));
        const after = await readFile(page);
        expect(after.dirty).toBe(false);
        expect(after.lines.join('\n')).not.toContain('nt_first_level_folder');
        frame = await viewerFrame(page);
        await expect.poll(() => columnCards(frame, PROJECT_GROUP)).toEqual(['Beta', 'Gamma', 'Alpha', 'Delta']);
    });

    test('a second drag straight after a first, before the board has refreshed, is either applied correctly or refused cleanly, never applied wrongly', async ({ page }) => {
        test.setTimeout(300_000);
        await openBoardInViewer(page, port, 'second');
        const frame = await viewerFrame(page);
        await expect.poll(() => columnCards(frame, 'doing')).toEqual(['Alpha', 'Beta', 'Gamma', 'Delta']);
        // the second drag is started the moment the first has dropped, with no wait for the host's echo
        await keyboardMove(page, frame, 'doing', 'Alpha', 'ArrowDown', 1, 40);
        await keyboardMove(page, frame, 'doing', 'Delta', 'ArrowUp', 2, 40);
        const first_only = nonBlank(boardText(['beta', 'alpha', 'gamma', 'delta']));
        const both = nonBlank(boardText(['beta', 'delta', 'alpha', 'gamma']));
        // the host settles on one of the two, and a refusal says so on the board
        const outcome = async (): Promise<string> => {
            const fresh = await viewerFrame(page);
            if (await fresh.getByTestId('story-move-notice').count() > 0) { return 'refused'; }
            return JSON.stringify((await readFile(page)).lines) === JSON.stringify(both) ? 'applied' : 'pending';
        };
        await expect.poll(outcome, { timeout: 30_000 }).not.toBe('pending');
        const settled = await outcome();
        const fresh = await viewerFrame(page);
        if (settled === 'refused') {
            await expect(fresh.getByTestId('story-move-notice')).toContainText('The file changed before the move landed');
            expect((await readFile(page)).lines).toEqual(first_only);
            await expect.poll(() => columnCards(fresh, 'doing')).toEqual(['Beta', 'Alpha', 'Gamma', 'Delta']);
        } else {
            expect((await readFile(page)).lines).toEqual(both);
            await expect.poll(() => columnCards(fresh, 'doing')).toEqual(['Beta', 'Delta', 'Alpha', 'Gamma']);
        }
        expect((await readFile(page)).dirty).toBe(false);
    });
});
