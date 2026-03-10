/**
 * Command, specific.
 * Close-up screenshot of an open book — clicks a book, waits for it to open,
 * then captures zoomed-in views for inspection.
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
        headless: true,
        args: ['--no-sandbox'],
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

    /* Click a book on the top shelf center */
    await page.mouse.click(960, 350);
    await new Promise(r => setTimeout(r, 4000));

    /* Full scene with book open */
    await page.screenshot({ path: path.join(LOG_DIR, 'closeup_2_open_full.png') });

    /* Crop the center area for close-up */
    await page.screenshot({
        path: path.join(LOG_DIR, 'closeup_3_open_center.png'),
        clip: { x: 560, y: 200, width: 800, height: 680 },
    });

    /* Even tighter crop */
    await page.screenshot({
        path: path.join(LOG_DIR, 'closeup_4_open_tight.png'),
        clip: { x: 760, y: 300, width: 400, height: 480 },
    });

    if (consoleMsgs.length > 0) {
        console.log('--- Browser Console ---');
        consoleMsgs.forEach(m => console.log(m));
    }

    await browser.close();
    console.log('Close-up screenshots saved to .claude_logs/');
}

closeUpTest();
