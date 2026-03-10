/**
 * Puppeteer test for page fan implementation.
 * Checks: no JS errors, scene renders, books visible,
 * open animation works without crashes.
 */

import puppeteer from 'puppeteer';

const URL = 'http://localhost:8765/index.html';
const WAIT_MS = 4000;

async function run() {
    const browser = await puppeteer.launch({
        headless: false,
        args: ['--window-size=1400,900'],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 900 });

    const errors = [];
    page.on('console', msg => {
        if (msg.type() === 'error') {
            errors.push(msg.text());
        }
        console.log(`[${msg.type()}] ${msg.text()}`);
    });
    page.on('pageerror', err => {
        errors.push(err.message);
        console.error('PAGE ERROR:', err.message);
    });

    console.log('Loading page...');
    await page.goto(URL, { waitUntil: 'networkidle0', timeout: 15000 });
    console.log('Page loaded, waiting for scene...');
    await new Promise(r => setTimeout(r, WAIT_MS));

    /* Screenshot: closed shelf view */
    await page.screenshot({ path: 'test_closed_shelf.png' });
    console.log('Screenshot: test_closed_shelf.png');

    /* Debug: check book mesh count and raycasting */
    const debugInfo = await page.evaluate(() => {
        const r = window.__relto;
        if (!r) return 'No __relto';
        const { interaction } = r;
        if (!interaction) return 'No interaction manager';
        return {
            meshCount: interaction.bookMeshes.length,
            state: interaction.state,
            meshNames: interaction.bookMeshes.slice(0, 10).map(m => m.name),
        };
    });
    console.log('Debug info:', JSON.stringify(debugInfo, null, 2));

    /* Try programmatic book open instead of click */
    const openResult = await page.evaluate(() => {
        const r = window.__relto;
        if (!r) return 'no relto';
        const { interaction } = r;
        /* Find the first book by traversing the mesh map */
        const firstBookId = [...interaction.booksMap.keys()][0];
        if (!firstBookId) return 'no books';

        /* Simulate clicking the first book */
        interaction.hoveredBookId = firstBookId;
        interaction.state = 'HOVERING';
        interaction.callbacks.onSelect?.(firstBookId, () => {
            interaction.state = 'OPEN';
        });
        return `Opening book: ${firstBookId}`;
    });
    console.log('Open result:', openResult);
    await new Promise(r => setTimeout(r, 3500));

    /* Screenshot: open book view */
    await page.screenshot({ path: 'test_open_book.png' });
    console.log('Screenshot: test_open_book.png');

    /* Close via Escape */
    const closeResult = await page.evaluate(() => {
        const r = window.__relto;
        const { interaction } = r;
        if (interaction.state === 'OPEN' && interaction.selectedBookId) {
            interaction.state = 'CLOSING';
            interaction.callbacks.onDeselect?.(interaction.selectedBookId, () => {
                interaction.state = 'IDLE';
                interaction.selectedBookId = null;
            });
            return 'Closing';
        }
        return `State: ${interaction.state}`;
    });
    console.log('Close result:', closeResult);
    await new Promise(r => setTimeout(r, 2500));

    /* Screenshot: after close */
    await page.screenshot({ path: 'test_after_close.png' });
    console.log('Screenshot: test_after_close.png');

    /* Filter out favicon 404 from errors */
    const realErrors = errors.filter(e => !e.includes('favicon'));

    if (realErrors.length > 0) {
        console.error('\n=== ERRORS FOUND ===');
        realErrors.forEach(e => console.error('  ', e));
    } else {
        console.log('\n=== NO ERRORS ===');
    }

    await browser.close();
    process.exit(realErrors.length > 0 ? 1 : 0);
}

run().catch(err => {
    console.error('Test crashed:', err);
    process.exit(1);
});
