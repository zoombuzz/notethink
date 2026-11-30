import { test, expect, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { clearCapturedMessages, getCapturedMessages } from '../helpers/capture-messages';
import { simulateSelectionChanged } from '../helpers/simulate-selection';

/*
 * A click on a section's heading row in a production build. The row toggles the section like its arrow and
 * places no caret on the heading text: the click never reaches the card, so the editor is not asked to move
 * its caret there. The control is a click on the story's own title, which does ask. This runs against the
 * minified bundle because the dev bundle's typing prototype listens for title clicks on its own.
 */

async function openBoard(page: Page): Promise<void> {
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.goto('/playwright/harness/index.html');
    await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    const { path: doc_path } = await injectDocsFromFixture(page, 'story-sections.md');
    await page.waitForSelector('[data-seq]', { timeout: 5000 });
    await simulateSelectionChanged(page, doc_path, 2);
    await page.waitForSelector('[data-auto-selected-viewtype="kanban"]', { timeout: 5000 });
    await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });
}

async function editorMoves(page: Page): Promise<number> {
    return (await getCapturedMessages(page)).filter(m => m.type === 'selectRange' || m.type === 'revealRange').length;
}

test.describe('A section heading click in a production build', () => {

    test('toggles the section and asks the editor to move nowhere, where a story title click does', async ({ page }) => {
        await openBoard(page);
        const beta = page.locator('[data-column-card-id]').filter({ has: page.getByRole('heading', { name: 'Beta story' }) });

        await clearCapturedMessages(page);
        await beta.getByRole('heading', { name: 'Beta story' }).click();
        await expect.poll(() => editorMoves(page)).toBeGreaterThan(0);

        await clearCapturedMessages(page);
        const toggle = beta.locator('[data-section="true"] > [role="rowheader"] > button[aria-expanded]').first();
        await beta.locator('[data-section="true"] [data-vc-title]').first().click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await page.waitForTimeout(300);
        expect(await editorMoves(page)).toBe(0);
        await expect(page.getByTestId('virtual-caret')).toHaveCount(0);
    });
});
