/**
 * Command, specific.
 * Multi-viewpoint screenshot test for page fan and spine geometry.
 * Opens a book programmatically, then captures from front, side, top, and
 * at various open angles.
 *
 * Mutates: filesystem (.claude_logs/multiview_*.png), browser state.
 */
import puppeteer from 'puppeteer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_DIR = path.join(__dirname, '..', '.claude_logs');

async function multiviewTest() {
    fs.mkdirSync(LOG_DIR, { recursive: true });

    const browser = await puppeteer.launch({
        headless: false,
        args: ['--window-size=1920,1080'],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => {
        if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('http://localhost:8080', { waitUntil: 'networkidle2', timeout: 15000 });
    await new Promise(r => setTimeout(r, 3000));

    /* Open the first book */
    const openResult = await page.evaluate(() => {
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
        interaction.selectedBookId = firstBookId;
        interaction.state = 'EXTRACTING';
        interaction.callbacks.onSelect?.(firstBookId, () => {
            interaction.state = 'OPEN';
        });
        return `Opening: ${firstBookId}`;
    });
    console.log('Open result:', openResult);
    await new Promise(r => setTimeout(r, 4000));

    /* Get the open book's ACTUAL world position */
    const bookCenter = await page.evaluate(() => {
        const r = window.__relto;
        const bookId = r.interaction.selectedBookId;
        if (!bookId) return null;
        const { group } = r.interaction.booksMap.get(bookId);
        /* Can't use THREE.Vector3 directly — compute manually */
        group.updateMatrixWorld(true);
        const m = group.matrixWorld.elements;
        return [m[12], m[13], m[14]];
    });

    if (!bookCenter) {
        console.log('ERROR: Could not get book position');
        await browser.close();
        return;
    }
    const [bx, by, bz] = bookCenter;
    console.log(`Book world position: (${bx.toFixed(3)}, ${by.toFixed(3)}, ${bz.toFixed(3)})`);

    /* Helper: set camera position and target, render one frame, screenshot */
    async function captureView(name, cameraPos, targetPos) {
        await page.evaluate(({ cp, tp }) => {
            const r = window.__relto;
            r.camera.position.set(cp[0], cp[1], cp[2]);
            r.controls.target.set(tp[0], tp[1], tp[2]);
            r.controls.update();
        }, { cp: cameraPos, tp: targetPos });
        await new Promise(r => setTimeout(r, 300));
        const filePath = path.join(LOG_DIR, `multiview_${name}.png`);
        await page.screenshot({ path: filePath });
        console.log(`Captured: ${name}`);
    }

    const DIST = 0.5;

    /* View 1: Front view (from +Z, looking at book) */
    await captureView('01_front', [bx, by, bz + DIST], [bx, by, bz]);

    /* View 2: Side view — from +X (looking at spine area from the right) */
    await captureView('02_side_right', [bx + DIST, by, bz], [bx, by, bz]);

    /* View 3: Side view — from -X (looking at fore-edge) */
    await captureView('03_side_left', [bx - DIST, by, bz], [bx, by, bz]);

    /* View 4: Top-down */
    await captureView('04_top_down', [bx, by + DIST, bz + 0.05], [bx, by, bz]);

    /* View 5: 3/4 view */
    await captureView('05_three_quarter', [bx + 0.3, by + 0.25, bz + 0.35], [bx, by, bz]);

    /* View 6: Low angle */
    await captureView('06_low_angle', [bx, by - 0.2, bz + 0.4], [bx, by, bz]);

    /* Now test at different open angles using setBookOpenAngle */
    const testAngles = [
        { deg: 30, rad: Math.PI / 6 },
        { deg: 60, rad: Math.PI / 3 },
        { deg: 90, rad: Math.PI / 2 },
        { deg: 135, rad: Math.PI * 0.75 },
        { deg: 180, rad: Math.PI },
    ];

    for (const { deg, rad } of testAngles) {
        /* Call setBookOpenAngle directly via the module */
        await page.evaluate(({ angle }) => {
            const r = window.__relto;
            const bookId = r.interaction.selectedBookId;
            if (!bookId) return;
            const { group } = r.interaction.booksMap.get(bookId);
            const ud = group.userData;

            /* Manually do what setBookOpenAngle does */
            ud.frontHalf.rotation.y = -angle;

            /* Rebuild spine — need to access the function from the module.
             * Since we can't import, we just trigger the proxy value
             * which drives GSAP → setBookOpenAngle. Use setMaxOpenAngle instead. */
            r.setMaxOpenAngle(angle, group);
        }, { angle: rad });

        await new Promise(r => setTimeout(r, 500));

        /* Side view (best for seeing spine + page fan profile) */
        await captureView(`07_${deg}deg_side`, [bx + DIST, by, bz], [bx, by, bz]);
        /* 3/4 view */
        await captureView(`07_${deg}deg_3q`, [bx + 0.3, by + 0.2, bz + 0.3], [bx, by, bz]);
    }

    if (errors.length > 0) {
        console.log('\n--- JS ERRORS ---');
        errors.forEach(e => console.log(e));
    } else {
        console.log('\nNo JS errors!');
    }

    await browser.close();
    console.log('\nAll screenshots saved to .claude_logs/multiview_*.png');
}

multiviewTest();
