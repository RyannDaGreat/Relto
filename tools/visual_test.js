/**
 * Command, specific.
 * Puppeteer visual test — captures a screenshot of the Relto scene.
 * Usage: node tools/visual_test.js [output_path]
 *
 * Starts with a fresh browser, navigates to the local server,
 * waits for the scene to render, captures a screenshot.
 */

import puppeteer from 'puppeteer';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_OUTPUT = path.join(__dirname, '..', '.claude_logs', 'scene_test.png');
const SERVER_URL = 'http://localhost:8765';
const VIEWPORT_WIDTH = 1280;
const VIEWPORT_HEIGHT = 720;
const RENDER_WAIT_MS = 3000;

async function captureScene(outputPath = DEFAULT_OUTPUT) {
    /* Ensure output directory exists */
    const outDir = path.dirname(outputPath);
    const { mkdirSync } = await import('fs');
    mkdirSync(outDir, { recursive: true });

    const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setViewport({ width: VIEWPORT_WIDTH, height: VIEWPORT_HEIGHT });

    /* Collect console messages for debugging */
    const consoleMsgs = [];
    page.on('console', msg => {
        consoleMsgs.push(`[${msg.type()}] ${msg.text()}`);
    });
    page.on('pageerror', err => {
        consoleMsgs.push(`[ERROR] ${err.message}`);
    });

    console.log(`Navigating to ${SERVER_URL}...`);
    await page.goto(SERVER_URL, { waitUntil: 'networkidle2', timeout: 15000 });

    console.log(`Waiting ${RENDER_WAIT_MS}ms for scene to render...`);
    await new Promise(r => setTimeout(r, RENDER_WAIT_MS));

    await page.screenshot({ path: outputPath, type: 'png' });
    console.log(`Screenshot saved to: ${outputPath}`);

    /* Print console messages */
    if (consoleMsgs.length > 0) {
        console.log('\n--- Browser Console ---');
        consoleMsgs.forEach(m => console.log(m));
    }

    await browser.close();
}

const outputPath = process.argv[2] || DEFAULT_OUTPUT;
captureScene(outputPath);
