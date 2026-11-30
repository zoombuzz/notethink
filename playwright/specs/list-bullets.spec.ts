import { test, expect, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';

/*
 * A bullet with sub-bullets is an expandable, contracted, with a chevron where the disc was; a bullet
 * without sub-bullets keeps its disc, beside an expandable one. The rule holds bullet by bullet, so the
 * checkbox children of one parent never take the disc away from a sibling or from a parent of plain children.
 */

// pairs { text, listStyleType, expandable } by walking up to the nearest <li>: hasText on <li> would match ancestors too
async function bulletRows(page: Page): Promise<Array<{ text: string; listStyleType: string; expandable: boolean }>> {
    return page.evaluate(() => {
        const headlines = Array.from(document.querySelectorAll('[role="rowheader"]')) as HTMLElement[];
        const out: Array<{ text: string; listStyleType: string; expandable: boolean }> = [];
        for (const h of headlines) {
            const li = h.closest('li[data-mdast-type="listItem"]') as HTMLElement | null;
            if (!li) { continue; }
            out.push({
                text: (h.textContent || '').trim(),
                listStyleType: getComputedStyle(li).listStyleType,
                expandable: li.dataset.expandable === 'true',
            });
        }
        return out;
    });
}

test.describe('List bullets', () => {

    test.beforeEach(async ({ page }) => {
        await page.goto('/playwright/harness/index.html');
        await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    });

    test('a parent bullet is an expandable whatever its children, and a childless bullet keeps its disc', async ({ page }) => {
        await injectDocsFromFixture(page, 'list-bullets.md');
        await page.waitForSelector('[data-seq]', { timeout: 5000 });

        const rows = await bulletRows(page);
        const find = (needle: string): { text: string; listStyleType: string; expandable: boolean } | undefined => rows.find((r) => r.text.startsWith(needle));

        expect(find('plain parent item with no children')).toMatchObject({ listStyleType: 'disc', expandable: false });
        // the chevron stands where the disc was, for a parent of checkbox children and for a parent of plain ones alike
        expect(find('parent item with nested checkbox children')).toMatchObject({ listStyleType: 'none', expandable: true });
        expect(find('another plain parent with non-checkbox nested children')).toMatchObject({ listStyleType: 'none', expandable: true });

        // contracted: the children are drawn hidden, so no row of theirs is visible until the parent opens
        await expect(page.locator('[role="rowheader"]', { hasText: 'first checkbox child' })).toBeHidden();
        await expect(page.locator('[role="rowheader"]', { hasText: 'nested plain child' }).first()).toBeHidden();
    });

    test('opening a parent shows its children with their own markers, a checkbox none and a plain child a disc', async ({ page }) => {
        await injectDocsFromFixture(page, 'list-bullets.md');
        await page.waitForSelector('[data-seq]', { timeout: 5000 });

        const parents = page.locator('li[data-expandable="true"] > button[aria-expanded]');
        await expect(parents).toHaveCount(2);
        await parents.nth(0).click();
        await parents.nth(1).click();

        const rows = await bulletRows(page);
        const find = (needle: string): { text: string; listStyleType: string; expandable: boolean } | undefined => rows.find((r) => r.text.startsWith(needle));
        expect(find('first checkbox child')?.listStyleType).toBe('none');
        expect(find('second checkbox child')?.listStyleType).toBe('none');
        expect(find('nested plain child')?.listStyleType).toBe('disc');
        expect(find('another nested plain child')?.listStyleType).toBe('disc');
        await expect(page.locator('[role="rowheader"]', { hasText: 'first checkbox child' })).toBeVisible();
    });
});
