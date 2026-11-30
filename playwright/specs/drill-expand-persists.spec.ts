import { test, expect, type Locator, type Page } from '@playwright/test';
import { fixtureOffsetOf } from '../helpers/fixtures';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { sendCommand } from '../helpers/send-command';
import { simulateSelectionChanged } from '../helpers/simulate-selection';

/*
 * An opened section is keyed on the note's stable_id, so a section whose id churned on every edit above it
 * would silently drop out of the view's view_expanded_ids and fold shut under a reader who had opened it. A
 * descendant derives an ordinal child path under its story root (`${story}:1`), so only a sibling insert or
 * remove within the story moves it: growing an earlier sibling's body leaves the opened section's identity,
 * and therefore its open state, alone.
 *
 * The view is drilled into the story, so its `####` children are the headings the view scopes to; each is a
 * section of the story, contracted until opened. The edit arrives as a full doc re-injection over the same
 * path, the way the extension echoes an edited file back, because the harness has no extension host to apply
 * an editText and echo it.
 */

const FIXTURE = 'drill-expand.md';
const DOC_PATH = `/workspace/${FIXTURE}`;

test.describe('An opened section survives an edit to an earlier sibling', () => {

    test.beforeEach(async ({ page }) => {
        await page.goto('/playwright/harness/index.html');
        await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    });

    async function drillIntoStory(page: Page): Promise<void> {
        await injectDocsFromFixture(page, FIXTURE);
        await page.waitForSelector('[data-seq]', { timeout: 5000 });
        // put the caret in the story headline so the deepest focused note is the story drillIn scopes to
        await simulateSelectionChanged(page, DOC_PATH, fixtureOffsetOf(FIXTURE, '### Parent Story') + 4);
        await expect(page.getByRole('heading', { name: 'Parent Story' })).toBeVisible({ timeout: 5000 });
        await sendCommand(page, 'navigate', { direction: 'drillIn' });
        // scoped to the story: its ## epic is off screen and the #### children are the top-level notes
        await expect(page.getByRole('heading', { name: 'Delivery Epic' })).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Second Child' })).toBeVisible();
    }

    function secondChildToggle(page: Page): Locator {
        return page.locator('[data-section="true"]').filter({ has: page.getByRole('heading', { name: 'Second Child' }) }).first().locator('> [role="rowheader"] > button[aria-expanded]');
    }

    async function expandSecondChild(page: Page): Promise<void> {
        // both children are contracted sections, so the second one's tall list is out of view until it is opened
        await expect(secondChildToggle(page)).toHaveAttribute('aria-expanded', 'false');
        await expect(page.getByText('line 1 of a deliberately tall body')).toBeHidden();
        await secondChildToggle(page).click();
        await expect(secondChildToggle(page)).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByText('line 1 of a deliberately tall body')).toBeVisible();
    }

    test('growing an earlier sibling keeps the opened section open', async ({ page }) => {
        await drillIntoStory(page);
        await expandSecondChild(page);

        await injectDocsFromFixture(page, 'drill-expand-grown.md', DOC_PATH);
        // the first child grew, so every offset below it moved; as a contracted section its new line is in the page, not drawn
        await expect(page.getByText('grown line 8 added to the first child by the edit')).toBeAttached({ timeout: 5000 });

        // the second section kept its identity across the re-parse, so it kept its place in view_expanded_ids
        await expect(secondChildToggle(page)).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByText('line 1 of a deliberately tall body')).toBeVisible();
    });
});
