import { test, expect, type Locator, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { simulateSelectionChanged } from '../helpers/simulate-selection';

/*
 * Where a story card's content starts and stops, measured in the browser against the real bundle. The
 * description, the linetag rows, the bullet lists and a section's row take the title's own inset on both
 * sides, so a column of cards has one left edge and one right edge down it, whether the board is drawn in
 * columns or in rows. An arrow (a section's or a bullet's) is judged by where its glyph's ink is drawn, not
 * its button box, and sits on the text edge to within a pixel; a section's title is drawn at the body's size
 * and weight, as normal text. Other views keep the indent they always had.
 */

const FIXTURE = 'story-sections.md';

// how far the drawn ink of an arrow, a checkbox or a title may sit from the text edge, in px
const INK_TOLERANCE = 1;

test.use({ deviceScaleFactor: 4 });

async function openBoard(page: Page, orientation: 'columns' | 'rows'): Promise<void> {
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.goto('/playwright/harness/index.html');
    await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    await page.evaluate((value) => {
        const harness = window as unknown as { __nt_settings: { workspace: { views: Record<string, Record<string, unknown>> } }; __nt_publishSettings?: () => void };
        harness.__nt_settings.workspace.views.line = { ...harness.__nt_settings.workspace.views.line, orientation: value };
        harness.__nt_publishSettings?.();
    }, orientation);
    const { path: doc_path } = await injectDocsFromFixture(page, FIXTURE);
    await page.waitForSelector('[data-seq]', { timeout: 5000 });
    await simulateSelectionChanged(page, doc_path, 2);
    await page.waitForSelector('[data-auto-selected-viewtype="kanban"]', { timeout: 5000 });
    await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });
    await expect(page.locator('[data-flip-root]')).toHaveAttribute('data-orientation', orientation);
}

function cardNamed(page: Page, heading: string): Locator {
    return page.locator('[data-column-card-id]').filter({ has: page.getByRole('heading', { name: heading }) });
}

interface Edges {
    title_left: number;
    title_right: number;
    description_left: number;
    description_right: number;
    tag_key_left: number;
    tag_row_right: number;
}

/** the first drawn glyph's left edge in an element's text, which is where a reader sees the line start */
const TEXT_LEFT = `(el) => {
    const node = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode();
    const range = document.createRange();
    range.setStart(node, 0);
    range.setEnd(node, 1);
    return range.getBoundingClientRect().left;
}`;

async function edgesOf(card: Locator): Promise<Edges> {
    return card.evaluate((el, text_left_source) => {
        const text_left = new Function('return ' + text_left_source)() as (e: Element) => number;
        const title = el.querySelector('h3')!;
        const title_row = el.querySelector('[role="rowheader"]') as HTMLElement;
        const row_style = getComputedStyle(title_row);
        const paragraph = el.querySelector('p')!;
        const tag_row = el.querySelector('[role="listitem"][aria-label="owner"]')!;
        return {
            title_left: text_left(title),
            title_right: title_row.getBoundingClientRect().right - parseFloat(row_style.paddingRight),
            description_left: text_left(paragraph),
            description_right: paragraph.getBoundingClientRect().right,
            tag_key_left: text_left(tag_row.children[0]),
            tag_row_right: tag_row.getBoundingClientRect().right,
        };
    }, TEXT_LEFT);
}

/**
 * The left edge of what is actually drawn inside an element's box, in CSS px: the leftmost pixel that differs
 * from the card's background, read off a 4x screenshot so a thin diagonal stroke or a glyph's side bearing
 * counts as a reader sees it. The clip reaches a few px left of the box so ink starting outside it is found.
 */
async function inkLeft(page: Page, target: Locator): Promise<number> {
    const box = (await target.boundingBox())!;
    const clip = { x: box.x - 4, y: box.y, width: box.width + 4, height: box.height };
    const png = await page.screenshot({ clip });
    return page.evaluate(async ({ b64, clip_x }) => {
        const response = await fetch(`data:image/png;base64,${b64}`);
        const bitmap = await createImageBitmap(await response.blob());
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d')!;
        context.drawImage(bitmap, 0, 0);
        const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
        const scale = bitmap.width / (bitmap.width / window.devicePixelRatio);
        const background = [data[0], data[1], data[2]];
        for (let x = 0; x < bitmap.width; x += 1) {
            for (let y = 0; y < bitmap.height; y += 1) {
                const at = (y * bitmap.width + x) * 4;
                const distance = Math.abs(data[at] - background[0]) + Math.abs(data[at + 1] - background[1]) + Math.abs(data[at + 2] - background[2]);
                // about a third of the way to full contrast, so an antialiased fringe is not the edge
                if (distance > 220) { return clip_x + x / scale; }
            }
        }
        return NaN;
    }, { b64: png.toString('base64'), clip_x: clip.x });
}

for (const orientation of ['columns', 'rows'] as const) {
    test.describe(`Card edges, ${orientation}`, () => {

        test.beforeEach(async ({ page }) => {
            await openBoard(page, orientation);
        });

        test('the title, description and linetag rows share one left edge and one right edge', async ({ page }) => {
            for (const name of ['Alpha story', 'Gamma story']) {
                const edges = await edgesOf(cardNamed(page, name));
                const measured = `${name}: ${JSON.stringify(edges)}`;
                expect(Math.abs(edges.description_left - edges.title_left), measured).toBeLessThanOrEqual(INK_TOLERANCE);
                expect(Math.abs(edges.tag_key_left - edges.title_left), measured).toBeLessThanOrEqual(INK_TOLERANCE);
                expect(Math.abs(edges.description_right - edges.title_right), measured).toBeLessThanOrEqual(INK_TOLERANCE);
                expect(Math.abs(edges.tag_row_right - edges.title_right), measured).toBeLessThanOrEqual(INK_TOLERANCE);
            }
        });

        test('a section arrow, closed or open, draws its ink on the description and linetag ink', async ({ page }) => {
            const alpha = cardNamed(page, 'Alpha story');
            // a clipped card fades its lower rows toward the background, which would hide the arrow's ink
            const show_more = alpha.getByRole('button', { name: /show more/i }).first();
            if (await show_more.count() > 0) { await show_more.dispatchEvent('click'); }
            const toggle = alpha.locator('[data-section="true"] > [role="rowheader"] > button[aria-expanded]').first();
            const key = alpha.locator('[role="listitem"][aria-label="owner"]').first().locator('> *').first();
            const arrowAgainstText = async (): Promise<number> => {
                const arrow = await inkLeft(page, toggle);
                const description = await inkLeft(page, alpha.locator('p').first());
                const linetag = await inkLeft(page, key);
                return Math.max(Math.abs(arrow - description), Math.abs(arrow - linetag));
            };
            await expect.poll(arrowAgainstText, { message: 'closed arrow ink against the description and linetag ink' }).toBeLessThanOrEqual(INK_TOLERANCE);
            await toggle.click();
            await expect(toggle).toHaveAttribute('aria-expanded', 'true');
            // read once the card has settled, as a card drawn in rows is resized by what opens in it
            await expect.poll(arrowAgainstText, { message: 'open arrow ink against the description and linetag ink' }).toBeLessThanOrEqual(INK_TOLERANCE);
            // a section's content is held in from the arrow by the title's own offset, as a nested level
            const first_task_left = await alpha.getByText('alpha open task').evaluate(el => el.getBoundingClientRect().left);
            expect(first_task_left).toBeGreaterThan((await edgesOf(alpha)).description_left);
        });

        test('a section title is drawn at the description\'s size and weight, not larger and not bold', async ({ page }) => {
            const alpha = cardNamed(page, 'Alpha story');
            const [description, title] = await Promise.all([
                alpha.locator('p').first().evaluate(el => ({ size: getComputedStyle(el).fontSize, weight: getComputedStyle(el).fontWeight })),
                alpha.locator('[data-section="true"] [data-vc-title] h4').first().evaluate(el => ({ size: getComputedStyle(el).fontSize, weight: getComputedStyle(el).fontWeight })),
            ]);
            expect(title.size).toBe(description.size);
            expect(title.weight).toBe(description.weight);
            expect(['400', 'normal']).toContain(title.weight);
        });

        test('a bullet arrow and a task checkbox sit on the description ink, and a plain bullet keeps its disc inside it', async ({ page }) => {
            const gamma = cardNamed(page, 'Gamma story');
            // a clipped card fades its lower rows toward the background, which would hide the ink
            const show_more = gamma.getByRole('button', { name: /show more/i }).first();
            if (await show_more.count() > 0) { await show_more.dispatchEvent('click'); }
            const edges = await edgesOf(gamma);
            const description = await inkLeft(page, gamma.locator('p').first());
            const arrow = await inkLeft(page, gamma.locator('li[data-expandable="true"] > button[aria-expanded]').first());
            expect(Math.abs(arrow - description), `bullet arrow ink ${arrow} vs description ink ${description}`).toBeLessThanOrEqual(INK_TOLERANCE);
            const checkbox = await inkLeft(page, gamma.locator('input[type="checkbox"]').first());
            expect(Math.abs(checkbox - description), `checkbox ink ${checkbox} vs description ink ${description}`).toBeLessThanOrEqual(INK_TOLERANCE);
            // the plain bullet's text starts to the right of the edge, the disc being drawn in the gutter before it
            const plain_left = await gamma.getByText('gamma plain bullet').evaluate(el => el.getBoundingClientRect().left);
            expect(plain_left).toBeGreaterThan(edges.description_left + 4);
            // the list ends where the description does
            const list_right = await gamma.locator('li[data-mdast-type="listItem"]').first().locator('xpath=ancestor::ul[1]').evaluate(el => el.getBoundingClientRect().right);
            expect(Math.abs(list_right - edges.description_right)).toBeLessThanOrEqual(INK_TOLERANCE);
        });
    });
}
