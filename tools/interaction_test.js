/**
 * Command, specific.
 * Puppeteer test for book interaction — clicks a book, waits for open animation,
 * captures screenshots at each stage.
 *
 * Usage: node tools/interaction_test.js
 */

import puppeteer from 'puppeteer';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_DIR = path.join(__dirname, '..', '.claude_logs');
const SERVER_URL = 'http://localhost:8765';
const VIEWPORT_WIDTH = 1280;
const VIEWPORT_HEIGHT = 720;

async function testInteraction() {
    fs.mkdirSync(LOG_DIR, { recursive: true });

    const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setViewport({ width: VIEWPORT_WIDTH, height: VIEWPORT_HEIGHT });

    const consoleMsgs = [];
    page.on('console', msg => consoleMsgs.push(`[${msg.type()}] ${msg.text()}`));
    page.on('pageerror', err => consoleMsgs.push(`[ERROR] ${err.message}`));

    console.log('Loading scene...');
    await page.goto(SERVER_URL, { waitUntil: 'networkidle2', timeout: 15000 });
    await new Promise(r => setTimeout(r, 3000));

    /* Screenshot 1: initial state */
    await page.screenshot({ path: path.join(LOG_DIR, 'interact_1_idle.png') });
    console.log('1. Idle state captured');

    /* Hover over a book in the middle of the top shelf */
    /* Books are roughly centered, top shelf is in upper portion */
    const hoverX = 640;
    const hoverY = 260;
    await page.mouse.move(hoverX, hoverY);
    await new Promise(r => setTimeout(r, 500));
    await page.screenshot({ path: path.join(LOG_DIR, 'interact_2_hover.png') });
    console.log('2. Hover state captured');

    /* Click the book */
    await page.mouse.click(hoverX, hoverY);

    /* Wait for extract + center + open animation */
    await new Promise(r => setTimeout(r, 1000));
    await page.screenshot({ path: path.join(LOG_DIR, 'interact_3_extracting.png') });
    console.log('3. Extracting/centering captured');

    await new Promise(r => setTimeout(r, 2000));
    await page.screenshot({ path: path.join(LOG_DIR, 'interact_4_open.png') });
    console.log('4. Open state captured');

    /* Press Escape to close */
    await page.keyboard.press('Escape');
    await new Promise(r => setTimeout(r, 500));
    await page.screenshot({ path: path.join(LOG_DIR, 'interact_5_closing.png') });
    console.log('5. Closing captured');

    await new Promise(r => setTimeout(r, 2000));
    await page.screenshot({ path: path.join(LOG_DIR, 'interact_6_returned.png') });
    console.log('6. Returned to shelf captured');

    /* Print console messages */
    if (consoleMsgs.length > 0) {
        console.log('\n--- Browser Console ---');
        consoleMsgs.forEach(m => console.log(m));
    }

    await browser.close();
    console.log('\nAll interaction screenshots saved to .claude_logs/');
}

testInteraction();
