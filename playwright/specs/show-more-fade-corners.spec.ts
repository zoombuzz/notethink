import { test, expect, type Locator, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { injectMultipleDocsFromFixtures, selectFolderMode } from '../helpers/inject-multi-docs';
import { sendCommand } from '../helpers/send-command';
import { simulateSelectionChanged } from '../helpers/simulate-selection';
import { fixtureOffsetOf } from '../helpers/fixtures';

/*
 * The fade behind a clipped card's Show more bar, measured in the browser against the real bundle. It
 * stands FADE_INSET clear of the card's border on the sides and bottom, and rounds its bottom corners to the
 * card's inner radius less that inset. Read on the card as drawn, in columns, in rows, in a windowed group,
 * and on a focused card, whose border and ring differ.
 *
 * The geometry alone is not enough: an earlier fade sat flush with the inner edge and passed every geometric
 * assertion here, because a browser snaps a border to whole device pixels (1px is 1 device pixel at a 1.92
 * scale) while the flush fade's edge stayed at 1.92, so it painted over a fraction of the border that no box
 * measurement shows. The pixel tests below therefore screenshot the card with and without the fade and
 * compare every pixel outside the card's padding box, at four scales and in three themes whose card, group
 * and editor backgrounds all differ.
 */

// css px between the card's border and the fade's side and bottom edges
const FADE_INSET = 2;

// a corner is round to the card's own inner radius, give or take a subpixel rounding
const RADIUS_TOLERANCE = 0.5;

async function openBoard(page: Page, fixture: string, orientation: 'columns' | 'rows'): Promise<string> {
    await page.setViewportSize({ width: 520, height: 800 });
    await page.goto('/playwright/harness/index.html');
    await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    await page.evaluate((value) => {
        const harness = window as unknown as { __nt_settings: { workspace: { views: Record<string, Record<string, unknown>> } }; __nt_publishSettings?: () => void };
        harness.__nt_settings.workspace.views.line = { ...harness.__nt_settings.workspace.views.line, orientation: value };
        harness.__nt_publishSettings?.();
    }, orientation);
    const { path: doc_path } = await injectDocsFromFixture(page, fixture);
    await page.waitForSelector('[data-seq]', { timeout: 5000 });
    await simulateSelectionChanged(page, doc_path, 2);
    await page.waitForSelector('[data-auto-selected-viewtype="kanban"]', { timeout: 5000 });
    await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });
    return doc_path;
}

function cardNamed(page: Page, heading: string): Locator {
    return page.locator('[data-column-card-id]').filter({ has: page.getByRole('heading', { name: heading }) });
}

interface FadeShape {
    card_radius: number;
    card_border: number;
    bottom_left: number;
    bottom_right: number;
    top_left: number;
    top_right: number;
    inset_left: number;
    inset_right: number;
    inset_bottom: number;
}

/** the bottom fade of a clipped card: the box holding its Show more bar, read against the card's own box */
async function fadeShape(card: Locator): Promise<FadeShape> {
    return card.evaluate((el) => {
        const toggle = Array.from(el.querySelectorAll('span')).find(span => span.textContent === 'Show more');
        const fade = toggle ? toggle.closest('div') as HTMLElement : null;
        if (!fade) { throw new Error('the card shows no Show more bar'); }
        const card_style = getComputedStyle(el);
        const fade_style = getComputedStyle(fade);
        const card_box = el.getBoundingClientRect();
        const fade_box = fade.getBoundingClientRect();
        const border = parseFloat(card_style.borderBottomWidth);
        return {
            card_radius: parseFloat(card_style.borderBottomLeftRadius),
            card_border: border,
            bottom_left: parseFloat(fade_style.borderBottomLeftRadius),
            bottom_right: parseFloat(fade_style.borderBottomRightRadius),
            top_left: parseFloat(fade_style.borderTopLeftRadius),
            top_right: parseFloat(fade_style.borderTopRightRadius),
            inset_left: fade_box.left - card_box.left,
            inset_right: card_box.right - fade_box.right,
            inset_bottom: card_box.bottom - fade_box.bottom,
        };
    });
}

function expectCornersMatchCard(shape: FadeShape, context: string): void {
    const inner_radius = shape.card_radius - shape.card_border - FADE_INSET;
    const measured = `${context}: ${JSON.stringify(shape)}`;
    expect(shape.card_radius, measured).toBeGreaterThan(0);
    expect(Math.abs(shape.bottom_left - inner_radius), measured).toBeLessThanOrEqual(RADIUS_TOLERANCE);
    expect(Math.abs(shape.bottom_right - inner_radius), measured).toBeLessThanOrEqual(RADIUS_TOLERANCE);
    // the top edge of the fade is a soft gradient inside the card, not a corner
    expect(shape.top_left, measured).toBe(0);
    expect(shape.top_right, measured).toBe(0);
    // clear of the border by the inset on both sides
    expect(Math.abs(shape.inset_left - shape.card_border - FADE_INSET), measured).toBeLessThanOrEqual(RADIUS_TOLERANCE);
    expect(Math.abs(shape.inset_right - shape.card_border - FADE_INSET), measured).toBeLessThanOrEqual(RADIUS_TOLERANCE);
    // a row card's height is solved from a ratio, so its last row may stop a line short of the border, never beyond the inset
    expect(shape.inset_bottom - shape.card_border - FADE_INSET, measured).toBeGreaterThanOrEqual(-RADIUS_TOLERANCE);
    expect(shape.inset_bottom - shape.card_border - FADE_INSET, measured).toBeLessThanOrEqual(1.5);
}

for (const orientation of ['columns', 'rows'] as const) {
    test.describe(`Show more fade corners, ${orientation}`, () => {

        test('the fade rounds its bottom corners to the card\'s inner radius', async ({ page }) => {
            await openBoard(page, 'manual-expand.md', orientation);
            const card = cardNamed(page, 'Long Story');
            await expect(card.getByText('Show more', { exact: true }).first()).toBeAttached();
            expectCornersMatchCard(await fadeShape(card), `${orientation} card`);
        });

        test('a focused card keeps its fade corners matched to its own radius and border', async ({ page }) => {
            const doc_path = await openBoard(page, 'manual-expand.md', orientation);
            await simulateSelectionChanged(page, doc_path, fixtureOffsetOf('manual-expand.md', 'Long Story') + 3);
            const card = cardNamed(page, 'Long Story');
            await expect(card).toHaveAttribute('aria-current', 'true');
            await expect(card.getByText('Show more', { exact: true }).first()).toBeAttached();
            expectCornersMatchCard(await fadeShape(card), `${orientation} focused card`);
        });
    });
}

test.describe('Show more fade corners, windowed group', () => {

    test('a card in a group that windows its rows has the same corners, focused or not', async ({ page }) => {
        const doc_path = await openBoard(page, 'bullets-windowed.md', 'columns');
        const backlog = page.locator('[role="region"][aria-label="backlog"]');
        expect(await backlog.locator('[data-column-card-id]').count()).toBeLessThan(30);
        const card = cardNamed(page, 'Backlog Task 01');
        await expect(card.getByText('Show more', { exact: true }).first()).toBeAttached();
        expectCornersMatchCard(await fadeShape(card), 'windowed card');
        await simulateSelectionChanged(page, doc_path, fixtureOffsetOf('bullets-windowed.md', 'Backlog Task 01') + 3);
        await expect(card).toHaveAttribute('aria-current', 'true');
        expectCornersMatchCard(await fadeShape(card), 'windowed focused card');
    });
});

// the card, group and editor backgrounds all differ in the dark theme, as in a VS Code theme with a card fill set
const THEMES: Record<string, { vars: Record<string, string>; group_background?: string }> = {
    harness: { vars: {} },
    three_backgrounds: { vars: { '--vscode-editor-background': '#1b1d2b', '--nt-card-background': '#262a3d' }, group_background: '#34323f' },
    light: { vars: { '--vscode-editor-background': '#ffffff', '--vscode-editor-foreground': '#222222' } },
};

// a fractional scale (1.92 is the one the operator's window runs at) is the one that exposes the border snapping
const SCALES = [1, 1.5, 1.92, 2];

async function openFolderBoard(page: Page): Promise<void> {
    const root = '/mnt/workspace/in_development';
    await page.setViewportSize({ width: 1000, height: 2400 });
    await page.goto('/playwright/harness/index.html');
    await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    await injectMultipleDocsFromFixtures(page, [
        { fixture: 'show-more-fade-folder.md', doc_path: `${root}/alpha/docstech/board.md`, relative_path: 'alpha/docstech/board.md' },
        { fixture: 'show-more-fade-folder.md', doc_path: `${root}/beta/docstech/board.md`, relative_path: 'beta/docstech/board.md' },
    ], { workspace_root: root });
    await selectFolderMode(page);
    await page.waitForSelector('[data-folder-mode="true"]');
    await sendCommand(page, 'setViewType', { viewType: 'kanban' });
    await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });
}

interface FadePixels {
    outside_pixels: number;
    outside_differing: number;
    samples: Record<string, { got: number[]; want: number[] }>;
}

/**
 * Screenshots the clipped card as drawn and again with the fade's own background removed, then reads the
 * pixels in the page. Outside the card's padding box (the border and beyond, from the fade's top down) the
 * two must be identical, which is the border untouched all the way round, corners included. The card's real
 * fill is read from its computed style, and the fade's end, its side edge, the gap between it and the border
 * and the gap under it must each be that colour: no step between the faded area and the card, and no sliver
 * of unfaded text left at the side or the bottom.
 */
async function measureFadePixels(page: Page, card: Locator, scale: number): Promise<FadePixels> {
    await card.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(300);
    const pad = 4;
    async function shoot(): Promise<{ b64: string; x: number; y: number }> {
        const box = (await card.boundingBox())!;
        const x = Math.floor(box.x) - pad;
        const y = Math.floor(box.y) - pad;
        const buffer = await page.screenshot({ clip: { x, y, width: Math.ceil(box.x + box.width) + pad - x, height: Math.ceil(box.y + box.height) + pad - y } });
        return { b64: buffer.toString('base64'), x, y };
    }
    const faded = await shoot();
    await card.evaluate((el) => {
        const toggle = Array.from(el.querySelectorAll('span')).find(span => span.textContent === 'Show more')!;
        (toggle.closest('div') as HTMLElement).style.background = 'none';
    });
    const bare = await shoot();
    const geo = await card.evaluate((el) => {
        const toggle = Array.from(el.querySelectorAll('span')).find(span => span.textContent === 'Show more')!;
        const fade = toggle.closest('div') as HTMLElement;
        const style = getComputedStyle(el);
        const fade_box = fade.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return { border: parseFloat(style.borderBottomWidth), radius: parseFloat(style.borderBottomLeftRadius), fill: style.backgroundColor, x: box.x, y: box.y, w: box.width, h: box.height, fade_top: fade_box.top, fade_bottom: fade_box.bottom, fade_left: fade_box.left, fade_right: fade_box.right };
    });
    return page.evaluate(async ({ faded, bare, geo, scale }) => {
        async function decode(b64: string): Promise<ImageData> {
            const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
            const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
            context.drawImage(bitmap, 0, 0);
            return context.getImageData(0, 0, bitmap.width, bitmap.height);
        }
        const a = await decode(faded.b64);
        const b = await decode(bare.b64);
        const inner_x = geo.x + geo.border, inner_y = geo.y + geo.border;
        const inner_w = geo.w - 2 * geo.border, inner_h = geo.h - 2 * geo.border, inner_r = geo.radius - geo.border;
        function insidePadding(px: number, py: number): boolean {
            if (px < inner_x || px > inner_x + inner_w || py < inner_y || py > inner_y + inner_h) { return false; }
            const cx = px < inner_x + inner_r ? inner_x + inner_r : px > inner_x + inner_w - inner_r ? inner_x + inner_w - inner_r : px;
            const cy = py < inner_y + inner_r ? inner_y + inner_r : py > inner_y + inner_h - inner_r ? inner_y + inner_h - inner_r : py;
            return Math.hypot(px - cx, py - cy) <= inner_r;
        }
        let outside_pixels = 0;
        let outside_differing = 0;
        for (let j = 0; j < a.height; j++) {
            for (let i = 0; i < a.width; i++) {
                const px = faded.x + (i + 0.5) / scale, py = faded.y + (j + 0.5) / scale;
                if (py < geo.fade_top || insidePadding(px, py)) { continue; }
                outside_pixels++;
                const o = (j * a.width + i) * 4;
                if (a.data[o] !== b.data[o] || a.data[o + 1] !== b.data[o + 1] || a.data[o + 2] !== b.data[o + 2]) { outside_differing++; }
            }
        }
        const want = (geo.fill.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
        function at(px: number, py: number): number[] {
            const o = (Math.floor((py - faded.y) * scale) * a.width + Math.floor((px - faded.x) * scale)) * 4;
            return [a.data[o], a.data[o + 1], a.data[o + 2]];
        }
        const mid = geo.x + geo.w / 2;
        const side_y = geo.fade_bottom - 8;
        const samples: Record<string, { got: number[]; want: number[] }> = {
            fade_end: { got: at(mid, geo.fade_bottom - 0.75), want },
            fade_side_edge: { got: at(geo.fade_left + 0.75, side_y), want },
            gap_beside_fade: { got: at(inner_x + 0.5, side_y), want },
            gap_beside_fade_right: { got: at(geo.x + geo.w - geo.border - 0.5, side_y), want },
        };
        // under the fade only when the card's last row ends flush with the inset, which row cards may not
        if (Math.abs(geo.y + geo.h - geo.border - geo.fade_bottom - 2) < 0.5) {
            samples.gap_under_fade = { got: at(mid, geo.fade_bottom + 1), want };
        }
        return { outside_pixels, outside_differing, samples };
    }, { faded, bare, geo, scale });
}

function expectPixelsClean(pixels: FadePixels, context: string): void {
    expect(pixels.outside_pixels, context).toBeGreaterThan(1000);
    expect(pixels.outside_differing, `${context}: border and outside pixels the fade changed`).toBe(0);
    for (const [name, { got, want }] of Object.entries(pixels.samples)) {
        for (let channel = 0; channel < 3; channel++) {
            expect(Math.abs(got[channel] - want[channel]), `${context}: ${name} is ${got} where the card is ${want}`).toBeLessThanOrEqual(1);
        }
    }
}

for (const theme_name of Object.keys(THEMES)) {
    for (const scale of SCALES) {
        test.describe(`Show more fade pixels, ${theme_name} at ${scale}x`, () => {
            test.use({ deviceScaleFactor: scale });

            async function applyTheme(page: Page): Promise<void> {
                const theme = THEMES[theme_name];
                await page.evaluate((vars) => { for (const [name, value] of Object.entries(vars)) { document.documentElement.style.setProperty(name, value); } }, theme.vars);
                if (theme.group_background) {
                    await page.addStyleTag({ content: `[role="region"][aria-label] { background: ${theme.group_background} !important; }` });
                }
            }

            for (const orientation of ['columns', 'rows'] as const) {
                test(`a clipped card in a single board's ${orientation} leaves its border and the outside untouched`, async ({ page }) => {
                    await openBoard(page, 'manual-expand.md', orientation);
                    // large enough that the whole card is on screen, which a screenshot clip needs, and a row card is as wide as its content
                    await page.setViewportSize({ width: orientation === 'rows' ? 3400 : 1000, height: 2400 });
                    await applyTheme(page);
                    const card = cardNamed(page, 'Long Story');
                    await expect(card.getByText('Show more', { exact: true }).first()).toBeAttached();
                    expectPixelsClean(await measureFadePixels(page, card, scale), `single ${orientation}`);
                });
            }

            test('a clipped card in a folder board\'s columns leaves its border and the outside untouched', async ({ page }) => {
                await openFolderBoard(page);
                await applyTheme(page);
                const card = page.locator('[data-column-card-id]').filter({ has: page.getByText('Show more', { exact: true }) }).first();
                await expect(card).toBeAttached();
                expectPixelsClean(await measureFadePixels(page, card, scale), 'folder columns');
            });
        });
    }
}
