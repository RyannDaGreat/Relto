/**
 * Command, specific.
 * Close-up screenshot of an open book — opens programmatically, waits for animation,
 * then captures zoomed-in views for inspection of page fan geometry.
 */
import puppeteer from 'puppeteer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_DIR = path.join(__dirname, '..', '.claude_logs');

async function closeUpTest() {
    fs.mkdirSync(LOG_DIR, { recursive: true });

    const browser = await puppeteer.launch({
        headless: false,
        args: ['--window-size=1920,1080'],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    const consoleMsgs = [];
    page.on('console', msg => consoleMsgs.push(`[${msg.type()}] ${msg.text()}`));
    page.on('pageerror', err => consoleMsgs.push(`[ERROR] ${err.message}`));

    await page.goto('http://localhost:8765', { waitUntil: 'networkidle2', timeout: 15000 });
    await new Promise(r => setTimeout(r, 3000));

    /* Full scene idle */
    await page.screenshot({ path: path.join(LOG_DIR, 'closeup_1_idle.png') });
    console.log('Shot 1: idle shelf');

    /* Open a book programmatically */
    const result = await page.evaluate(() => {
        const r = window.__relto;
        if (!r) return 'no __relto';
        const { interaction } = r;

        if (interaction.state !== 'IDLE') {
            interaction.state = 'IDLE';
            interaction.selectedBookId = null;
            interaction.hoveredBookId = null;
        }

        const firstBookId = [...interaction.booksMap.keys()][0];
        if (!firstBookId) return 'no books';

        interaction.hoveredBookId = firstBookId;
        interaction.state = 'HOVERING';
        interaction.callbacks.onSelect?.(firstBookId, () => {
            interaction.state = 'OPEN';
        });
        return `Opening: ${firstBookId}`;
    });
    console.log('Open result:', result);
    await new Promise(r => setTimeout(r, 4000));

    /* Full scene with book open */
    await page.screenshot({ path: path.join(LOG_DIR, 'closeup_2_open_full.png') });
    console.log('Shot 2: open full');

    /* Crop the center area for close-up */
    await page.screenshot({
        path: path.join(LOG_DIR, 'closeup_3_open_center.png'),
        clip: { x: 560, y: 200, width: 800, height: 680 },
    });
    console.log('Shot 3: open center');

    /* Even tighter crop on the spine area */
    await page.screenshot({
        path: path.join(LOG_DIR, 'closeup_4_spine_detail.png'),
        clip: { x: 760, y: 300, width: 400, height: 480 },
    });
    console.log('Shot 4: spine detail');

    if (consoleMsgs.length > 0) {
        console.log('\n--- Browser Console ---');
        consoleMsgs.forEach(m => console.log(m));
    }

    await browser.close();
    console.log('\nClose-up screenshots saved to .claude_logs/');
}

closeUpTest();
