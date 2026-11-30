import { expect, type Frame, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { resolve } from 'node:path';

/*
 * Shared driving of a real VS Code web host (@vscode/test-web serving the built extension) over a generated
 * workspace, for the specs that must prove what the extension host does rather than what a posted message
 * says. The webview lives in a nested iframe, so a spec reads the page through `webviewFrame`.
 */
const REPO_ROOT = resolve(__dirname, '../..');

export function freePort(): Promise<number> {
    return new Promise((resolve_port, reject) => {
        const server = createServer();
        server.once('error', reject);
        server.listen(0, () => {
            const { port } = server.address() as { port: number };
            server.close(() => resolve_port(port));
        });
    });
}

async function waitForServer(url: string): Promise<void> {
    await expect.poll(async () => {
        try { return (await fetch(url)).ok; } catch { return false; }
    }, { timeout: 60_000 }).toBe(true);
}

// the webview lives in a nested iframe, so each frame is asked in turn for the element
export async function webviewFrame(page: Page, test_id: string): Promise<Frame | undefined> {
    for (const frame of page.frames()) {
        const found = await frame.locator(`[data-testid="${test_id}"]`).count().catch(() => 0);
        if (found > 0) { return frame; }
    }
    return undefined;
}

export async function openBoardInViewer(page: Page, port: number, user: string): Promise<void> {
    await page.goto(`http://localhost:${port}/`);
    // the explorer lists the workspace once the workbench has booted; single-child folders are shown compacted
    await expect(page.getByText('docstech', { exact: false }).first()).toBeVisible({ timeout: 60_000 });
    await page.getByText('docstech', { exact: false }).first().click();
    const user_row = page.getByText(user, { exact: true }).first();
    await expect(user_row).toBeVisible({ timeout: 30_000 });
    await user_row.click();
    await page.getByText('todo.md', { exact: true }).first().dblclick();
    await expect(page.getByRole('tab', { name: 'todo.md' })).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press('F1');
    await page.keyboard.type('NoteThink: Open Viewer');
    await page.getByRole('option', { name: /NoteThink: Open Viewer/ }).first().waitFor();
    await page.keyboard.press('Enter');
}

/** serves the workspace with the built extension loaded, once the host answers */
export async function startWebHost(port: number, workspace: string): Promise<ChildProcess> {
    const server = spawn('pnpm', ['-C', REPO_ROOT, 'exec', 'vscode-test-web', '--browser=none', `--port=${port}`, `--extensionDevelopmentPath=${REPO_ROOT}`, workspace], { detached: true, stdio: 'ignore' });
    await waitForServer(`http://localhost:${port}/`);
    return server;
}

/** stops the host and everything it started */
export function stopWebHost(server: ChildProcess | undefined): void {
    if (server?.pid) { try { process.kill(-server.pid); } catch { /* already gone */ } }
}
