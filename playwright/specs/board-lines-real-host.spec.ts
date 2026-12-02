import { test, expect, type Frame } from '@playwright/test';
import { type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { freePort, openBoardInViewer, startWebHost, stopWebHost, webviewFrame } from '../helpers/real-host';

/**
 * End-to-end coverage for "the ship line and the written build target line come from the board on disk
 * alone, and dragging the build target line moves it in the saved file".
 *
 * Drives a real VS Code web host (@vscode/test-web serving the built extension) over a generated
 * workspace holding two users' `docstech/users/<name>/todo.md` boards: the first story at `code-review`,
 * then two open stories with a `--- build target ---` line between them, and no agent registry,
 * coordinator file or ready file anywhere. A web host has no agent home at all, so the analyser reports
 * itself unavailable; the lines must still arrive, from the board files the extension host reads, in the
 * kanban view and the document view. A snapshot posted by hand cannot prove this, because it supplies
 * the very data whose source is in question.
 */
const STORY_NAMES = ['Review story', 'First story', 'Second story'];
const BUILD_TARGET_LINE = '--- build target ---';
const BUILD_TARGET = '[data-board-divider="build-target"]';

function board(view: string): string {
    return [
        `# Todo [](?nt_view=${view})`,
        '',
        '',
        '### Review story [](?id=review-story&status=code-review)',
        '',
        '+ [X] a task',
        '',
        '',
        '### First story [](?id=first-story)',
        '',
        '+ [ ] a task',
        '',
        '',
        BUILD_TARGET_LINE,
        '',
        '',
        '### Second story [](?id=second-story)',
        '',
        '+ [ ] a task',
        '',
    ].join('\n');
}

const LONG_STORIES = ['Story A', 'Story B', 'Story C', 'Story D', 'Story E', 'Story F', 'Story G', 'Story H'];

// a kanban board of eight stories in one column with the build target line after the first
function longBoard(): string {
    const parts = ['# Todo [](?nt_view=kanban)', '', ''];
    LONG_STORIES.forEach((name, index) => {
        parts.push(`### ${name} [](?id=${name.toLowerCase().replace(' ', '-')})`, '', '+ [ ] a task', '', '');
        if (index === 0) { parts.push(BUILD_TARGET_LINE, '', ''); }
    });
    return parts.join('\n');
}

// the frame's lines and stories in document order: `lines:<kinds>` (ship, build, divider) and each story's name
async function sequenceIn(frame: Frame): Promise<string[]> {
    return frame.evaluate(names => {
        const found: string[] = [];
        for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-board-lines], [data-mdast-type="heading"]'))) {
            if (el.hasAttribute('data-board-lines')) { found.push(`lines:${Array.from(el.querySelectorAll('[data-board-line], [data-board-divider]')).map(line => line.getAttribute('data-board-line') ?? (line.getAttribute('data-board-divider') === 'build-target' ? 'build' : 'divider')).join('+')}`); continue; }
            const text = (el.textContent ?? '').trimStart();
            const name = names.find(candidate => text.startsWith(candidate));
            if (name) { found.push(name); }
        }
        return found;
    }, STORY_NAMES);
}

test.describe('Build and ship lines on a real extension host with a board on disk and no registry', () => {
    test.describe.configure({ retries: 0 });
    let workspace: string;
    let server: ChildProcess;
    let port: number;

    test.beforeAll(async () => {
        workspace = mkdtempSync(join(tmpdir(), 'notethink-board-lines-'));
        for (const [user, view] of [['kanbanuser', 'kanban'], ['docuser', 'document']]) {
            const dir = join(workspace, 'docstech', 'users', user);
            mkdirSync(dir, { recursive: true });
            writeFileSync(join(dir, 'todo.md'), board(view));
        }
        const long_dir = join(workspace, 'docstech', 'users', 'longuser');
        mkdirSync(long_dir, { recursive: true });
        writeFileSync(join(long_dir, 'todo.md'), longBoard());
        port = await freePort();
        server = await startWebHost(port, workspace);
    });

    test.afterAll(() => {
        stopWebHost(server);
        rmSync(workspace, { recursive: true, force: true });
    });

    test('the document view draws the dashed ship line after the review story and one build target line between the open stories, and no older build line', async ({ page }) => {
        test.setTimeout(240_000);
        await openBoardInViewer(page, port, 'docuser');
        await expect.poll(() => webviewFrame(page, 'board-line-ship'), { timeout: 90_000 }).toBeDefined();
        const frame = (await webviewFrame(page, 'board-line-ship')) as Frame;
        await expect(frame.locator(BUILD_TARGET)).toHaveCount(1);
        await expect(frame.getByTestId('board-line-ship')).toHaveCount(1);
        await expect(frame.locator('[data-board-line="build"], [data-board-line="idle"]')).toHaveCount(0);
        await expect.poll(() => sequenceIn(frame)).toEqual(['Review story', 'lines:ship', 'First story', 'lines:build', 'Second story']);
    });

    test('moving the build target line by key in the document view moves its text in the saved file, and moving it back restores the file', async ({ page }) => {
        test.setTimeout(300_000);
        await openBoardInViewer(page, port, 'docuser');
        const original = board('document');
        const text_tab = page.getByRole('tab', { name: 'todo.md' });
        const viewer_tab = page.getByRole('tab', { name: 'NoteThink' });
        const nonBlank = (text: string): string[] => text.split('\n').map(line => line.trimEnd()).filter(line => line.length > 0);
        // the board as the text editor holds it: the host's workspace is virtual, so the editor's text and saved state are read
        const editorLines = async (): Promise<string[]> => {
            await text_tab.click();
            await expect(page.locator('.monaco-editor .view-lines').first()).toBeVisible({ timeout: 30_000 });
            const lines = nonBlank((await page.locator('.monaco-editor .view-lines').first().innerText()).replace(/ /g, ' '));
            const dirty = await text_tab.evaluate(el => el.className.includes('dirty'));
            await viewer_tab.click();
            expect(dirty).toBe(false);
            return lines;
        };
        const viewerFrame = async (): Promise<Frame> => {
            await expect.poll(() => webviewFrame(page, 'board-line-ship'), { timeout: 60_000 }).toBeDefined();
            return (await webviewFrame(page, 'board-line-ship')) as Frame;
        };
        const moved_text = original.replace(`${BUILD_TARGET_LINE}\n\n\n### Second story [](?id=second-story)\n\n+ [ ] a task\n`, '### Second story [](?id=second-story)\n\n+ [ ] a task\n\n\n' + `${BUILD_TARGET_LINE}\n`);
        expect(moved_text).not.toBe(original);
        expect(await editorLines()).toEqual(nonBlank(original));
        let frame = await viewerFrame();
        const build = frame.locator(BUILD_TARGET);
        await expect(build).toHaveCount(1);
        // the line is focusable only once the board's lines are movable, so focus waits for its tabindex
        await expect(build).toHaveAttribute('tabindex', '0');
        await build.focus();
        await expect(build).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(build).toHaveAttribute('aria-valuetext', 'Move the build target line to include Second story in the next build?');
        await page.keyboard.press('Enter');
        await expect(frame.getByTestId('confirm-modal')).toContainText('Move the build target line to include Second story in the next build?');
        await frame.getByTestId('confirm-modal-ok').click();
        await expect.poll(() => sequenceIn(frame)).toEqual(['Review story', 'lines:ship', 'First story', 'Second story', 'lines:build']);
        await expect(frame.locator(BUILD_TARGET)).toHaveCount(1);
        expect(await editorLines()).toEqual(nonBlank(moved_text));
        // the board holds no sent tag, and exactly one build target line
        expect((await editorLines()).some(line => line.includes('sent='))).toBe(false);
        frame = await viewerFrame();
        // a ready-state wait: the line is focusable once it is drawn, which is as soon as it is drawn in its new place
        await expect(frame.locator(BUILD_TARGET)).toHaveAttribute('tabindex', '0');
        await frame.locator(BUILD_TARGET).focus();
        await expect(frame.locator(BUILD_TARGET)).toBeFocused();
        await page.keyboard.press('ArrowUp');
        await expect(frame.locator(BUILD_TARGET)).toHaveAttribute('aria-valuetext', 'Move the build target line to include First story in the next build?');
        await page.keyboard.press('Enter');
        await expect(frame.getByTestId('confirm-modal')).toContainText('Move the build target line to include First story in the next build?');
        await frame.getByTestId('confirm-modal-ok').click();
        await expect.poll(() => sequenceIn(frame)).toEqual(['Review story', 'lines:ship', 'First story', 'lines:build', 'Second story']);
        expect(await editorLines()).toEqual(nonBlank(original));
    });

    test('the kanban view draws the ship line and the build target line in each column, placed by the order of the board file, and a pointer drag moves the line', async ({ page }) => {
        test.setTimeout(300_000);
        await openBoardInViewer(page, port, 'kanbanuser');
        await expect.poll(() => webviewFrame(page, 'board-line-ship'), { timeout: 90_000 }).toBeDefined();
        const frame = (await webviewFrame(page, 'board-line-ship')) as Frame;
        await expect(frame.locator('[role="columnheader"]').first()).toBeVisible();
        await expect(frame.locator('[data-board-line="build"], [data-board-line="idle"]')).toHaveCount(0);
        // each column draws the lines between its own cards; the Review column's two lines share a gap and draw as one joined line
        await expect.poll(() => sequenceIn(frame)).toEqual(['lines:ship', 'First story', 'lines:build', 'Second story', 'Review story', 'lines:build']);
        await expect(frame.locator('[data-board-joined="ship"]')).toHaveText('build target & ready to push');
        const line = frame.locator(BUILD_TARGET).first();
        const second = frame.locator('[data-column-card-id]').filter({ hasText: 'Second story' }).first();
        const line_box = (await line.boundingBox())!;
        const second_box = (await second.boundingBox())!;
        await page.mouse.move(line_box.x + line_box.width / 2, line_box.y + line_box.height / 2);
        await page.mouse.down();
        await page.mouse.move(line_box.x + line_box.width / 2, (line_box.y + second_box.y) / 2, { steps: 4 });
        await page.mouse.move(line_box.x + line_box.width / 2, second_box.y + second_box.height + 8, { steps: 6 });
        await expect(frame.getByTestId('board-line-ghost')).toHaveCount(1);
        await page.mouse.up();
        await expect(frame.getByTestId('confirm-modal')).toContainText('Move the build target line to include Second story in the next build?');
        await frame.getByTestId('confirm-modal-ok').click();
        await expect.poll(() => sequenceIn(frame)).toEqual(['lines:ship', 'First story', 'Second story', 'lines:build', 'Review story', 'lines:build']);
        // the saved board as the text editor holds it (a web host keeps its workspace in memory, so the editor is the file)
        const text_tab = page.getByRole('tab', { name: 'todo.md' });
        await text_tab.click();
        await expect(page.locator('.monaco-editor .view-lines').first()).toBeVisible({ timeout: 30_000 });
        expect(await text_tab.evaluate(el => el.className.includes('dirty'))).toBe(false);
        const lines = (await page.locator('.monaco-editor .view-lines').first().innerText()).replace(/\u00a0/g, ' ').split('\n').map(line => line.trimEnd()).filter(line => line.length > 0);
        const expected = board('kanban').replace(`${BUILD_TARGET_LINE}\n\n\n### Second story [](?id=second-story)\n\n+ [ ] a task\n`, `### Second story [](?id=second-story)\n\n+ [ ] a task\n\n\n${BUILD_TARGET_LINE}\n`);
        expect(lines).toEqual(expected.split('\n').filter(line => line.length > 0));
    });

    test('a press on the build target line\'s label drags the line, selecting no text and moving no card', async ({ page }) => {
        test.setTimeout(300_000);
        await openBoardInViewer(page, port, 'longuser');
        await expect.poll(() => webviewFrame(page, 'board-divider'), { timeout: 90_000 }).toBeDefined();
        const frame = (await webviewFrame(page, 'board-divider')) as Frame;
        const line = frame.locator(BUILD_TARGET);
        await expect(line).toHaveAttribute('tabindex', '0');
        const before = await frame.locator('[data-column-card-id]').allTextContents();
        const label = (await line.locator('span').first().boundingBox())!;
        const second = (await frame.locator('[data-column-card-id]').nth(1).boundingBox())!;
        await page.mouse.move(label.x + label.width / 2, label.y + label.height / 2);
        await page.mouse.down();
        await page.mouse.move(label.x + label.width / 2, second.y + second.height + 8, { steps: 8 });
        await page.mouse.up();
        await expect(frame.getByTestId('confirm-modal')).toContainText('Move the build target line to include Story B in the next build?');
        expect(await frame.evaluate(() => String(window.getSelection()))).toBe('');
        await frame.getByTestId('confirm-modal-cancel').click();
        expect(await frame.locator('[data-column-card-id]').allTextContents()).toEqual(before);
    });

    test('six pointer drags in a row take the build target line six stories down, each started as soon as the line is drawn in its new place', async ({ page }) => {
        test.setTimeout(420_000);
        await openBoardInViewer(page, port, 'longuser');
        await expect.poll(() => webviewFrame(page, 'board-divider'), { timeout: 90_000 }).toBeDefined();
        const frame = (await webviewFrame(page, 'board-divider')) as Frame;
        // the first drag waits for the board's lines to arrive; every later one starts the moment the line is drawn
        await expect(frame.locator(BUILD_TARGET)).toHaveAttribute('tabindex', '0');
        const sequenceAfter = (stories_above: number): string[] => [...LONG_STORIES.slice(0, stories_above), 'lines:build', ...LONG_STORIES.slice(stories_above)];
        const longSequence = async (): Promise<string[]> => frame.evaluate(names => {
            const found: string[] = [];
            for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-board-lines], [data-column-card-id]'))) {
                if (el.hasAttribute('data-board-lines')) { found.push('lines:build'); continue; }
                const text = (el.textContent ?? '').trimStart();
                const name = names.find(candidate => text.startsWith(candidate));
                if (name) { found.push(name); }
            }
            return found;
        }, LONG_STORIES);
        await expect.poll(longSequence).toEqual(sequenceAfter(1));
        for (let above = 1; above <= 6; above += 1) {
            const line_box = (await frame.locator(BUILD_TARGET).boundingBox())!;
            const card_box = (await frame.locator('[data-column-card-id]').nth(above).boundingBox())!;
            await page.mouse.move(line_box.x + line_box.width / 2, line_box.y + Math.max(line_box.height / 2, 1));
            await page.mouse.down();
            await page.mouse.move(line_box.x + line_box.width / 2, card_box.y + card_box.height + 8, { steps: 8 });
            await page.mouse.up();
            await expect(frame.getByTestId('confirm-modal')).toContainText(`Move the build target line to include ${LONG_STORIES[above]} in the next build?`);
            await frame.getByTestId('confirm-modal-ok').click();
            await expect.poll(longSequence).toEqual(sequenceAfter(above + 1));
            await expect(frame.getByTestId('board-line-moving')).toHaveCount(0);
            await expect(frame.getByTestId('board-line-notice')).toHaveCount(0);
        }
        // the board the viewer redraws from is the saved file, which the host wrote six times and left saved
        const text_tab = page.getByRole('tab', { name: 'todo.md' });
        await text_tab.click();
        await expect(page.locator('.monaco-editor .view-lines').first()).toBeVisible({ timeout: 30_000 });
        expect(await text_tab.evaluate(el => el.className.includes('dirty'))).toBe(false);
    });
});
