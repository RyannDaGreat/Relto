/**
 * Command, specific.
 * Creates procedural interior page textures for linking books.
 *
 * Left page: aged parchment with D'ni-styled geometric border and glyph placeholders.
 * Right page: aged parchment with linking panel frame (rectangular window).
 *
 * Uses Canvas2D for procedural generation — no external texture files needed.
 *
 * Mutates: creates canvas elements (minor DOM side effect).
 */

import * as THREE from 'three';


/* ===== GENERAL UTILITIES ===== */

/** Parchment base color — warm aged cream */
const PARCHMENT_BASE = [235, 225, 205];
/** Parchment dark variation for aging spots */
const PARCHMENT_DARK = [195, 180, 155];
/** Border color — dark brown D'ni ink */
const BORDER_COLOR = '#3a2a18';
/** Accent color — muted gold for decorative lines */
const ACCENT_COLOR = '#8b7340';
/** Linking panel frame color */
const PANEL_FRAME_COLOR = '#2a1e10';
/** Linking panel inner glow — subtle teal (like D'ni linking portals) */
const PANEL_GLOW_COLOR = 'rgba(100, 180, 170, 0.15)';
/** Canvas resolution for interior pages */
const PAGE_TEX_SIZE = 512;
/** Border margin as fraction of page size */
const BORDER_MARGIN = 0.06;
/** Border line width in pixels */
const BORDER_WIDTH = 3;


/**
 * Near-pure function, general. (Creates canvas)
 * Fills a canvas with a noisy parchment base texture.
 * Uses simple per-pixel noise for an aged paper look.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} w - Canvas width
 * @param {number} h - Canvas height
 *
 * @example
 * // fillParchmentBase(ctx, 512, 512) → canvas filled with aged paper
 */
function fillParchmentBase(ctx, w, h) {
    const imageData = ctx.createImageData(w, h);
    const data = imageData.data;

    for (let i = 0; i < data.length; i += 4) {
        const px = (i / 4) % w;
        const py = Math.floor((i / 4) / w);

        /* Simple hash-based noise for aging variation */
        const hash = ((px * 2654435761) ^ (py * 2246822519)) >>> 0;
        const noise = (hash % 1000) / 1000;

        /* Blend base color with dark spots for aged look */
        const blend = noise * 0.3;
        for (let c = 0; c < 3; c++) {
            data[i + c] = Math.round(
                PARCHMENT_BASE[c] * (1 - blend) + PARCHMENT_DARK[c] * blend,
            );
        }
        data[i + 3] = 255;

        /* Subtle edge darkening (vignette effect on parchment) */
        const ex = Math.abs(px / w - 0.5) * 2;
        const ey = Math.abs(py / h - 0.5) * 2;
        const edgeFade = Math.max(ex, ey);
        if (edgeFade > 0.85) {
            const darken = (edgeFade - 0.85) / 0.15 * 0.15;
            for (let c = 0; c < 3; c++) {
                data[i + c] = Math.round(data[i + c] * (1 - darken));
            }
        }
    }
    ctx.putImageData(imageData, 0, 0);
}


/**
 * Near-pure function, specific. (Creates canvas)
 * Draws a D'ni-styled double-line geometric border with corner ornaments.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} w - Canvas width
 * @param {number} h - Canvas height
 * @param {number} margin - Margin from edge in pixels
 */
function drawDniBorder(ctx, w, h, margin) {
    const innerMargin = margin + 8;

    ctx.strokeStyle = BORDER_COLOR;
    ctx.lineWidth = BORDER_WIDTH;

    /* Outer border */
    ctx.strokeRect(margin, margin, w - margin * 2, h - margin * 2);

    /* Inner border (thinner) */
    ctx.lineWidth = 1.5;
    ctx.strokeRect(innerMargin, innerMargin, w - innerMargin * 2, h - innerMargin * 2);

    /* Corner ornaments — small D'ni-inspired geometric marks */
    ctx.strokeStyle = ACCENT_COLOR;
    ctx.lineWidth = 2;
    const cornerSize = 12;
    const corners = [
        [margin, margin],
        [w - margin, margin],
        [margin, h - margin],
        [w - margin, h - margin],
    ];
    for (const [cx, cy] of corners) {
        const dx = cx < w / 2 ? 1 : -1;
        const dy = cy < h / 2 ? 1 : -1;

        ctx.beginPath();
        ctx.moveTo(cx + dx * cornerSize, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * cornerSize);
        ctx.stroke();

        /* Small diamond at corner */
        ctx.beginPath();
        ctx.moveTo(cx + dx * 4, cy + dy * 4);
        ctx.lineTo(cx + dx * 7, cy + dy * 1);
        ctx.lineTo(cx + dx * 10, cy + dy * 4);
        ctx.lineTo(cx + dx * 7, cy + dy * 7);
        ctx.closePath();
        ctx.fillStyle = ACCENT_COLOR;
        ctx.fill();
    }
}


/**
 * Near-pure function, specific. (Creates canvas)
 * Draws placeholder D'ni glyph lines — horizontal bars of varying width
 * that suggest text without requiring actual D'ni font rendering.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x - Left edge of text area
 * @param {number} y - Top edge of text area
 * @param {number} w - Width of text area
 * @param {number} h - Height of text area
 * @param {number} [lineCount=14] - Number of text lines
 */
function drawDniTextPlaceholder(ctx, x, y, w, h, lineCount = 14) {
    const lineSpacing = h / (lineCount + 1);

    ctx.fillStyle = BORDER_COLOR;
    ctx.globalAlpha = 0.4;

    /* Seeded "random" for consistent glyph widths */
    let seed = 42;
    function next() {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed / 0x7fffffff;
    }

    for (let i = 0; i < lineCount; i++) {
        const ly = y + lineSpacing * (i + 1);
        const lineWidth = w * (0.6 + next() * 0.35);
        const lineH = lineSpacing * 0.25;

        /* Main line bar (like a line of D'ni script) */
        ctx.fillRect(x, ly - lineH / 2, lineWidth, lineH);

        /* Small gaps to simulate word breaks */
        const gapCount = 2 + Math.floor(next() * 3);
        ctx.fillStyle = '#ebe1cd'; /* match parchment to "erase" gaps */
        for (let g = 0; g < gapCount; g++) {
            const gx = x + lineWidth * (0.1 + next() * 0.8);
            ctx.fillRect(gx, ly - lineH / 2, lineSpacing * 0.3, lineH);
        }
        ctx.fillStyle = BORDER_COLOR;
    }

    ctx.globalAlpha = 1.0;
}


/**
 * Near-pure function, specific. (Creates canvas)
 * Creates the LEFT interior page texture: parchment + D'ni border + glyph text.
 *
 * @param {number} [size=PAGE_TEX_SIZE]
 * @returns {HTMLCanvasElement}
 *
 * @example
 * // createLeftPageTexture() → canvas with D'ni-styled left page
 */
export function createLeftPageTexture(size = PAGE_TEX_SIZE) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const margin = Math.round(size * BORDER_MARGIN);

    /* Parchment base */
    fillParchmentBase(ctx, size, size);

    /* D'ni border */
    drawDniBorder(ctx, size, size, margin);

    /* Horizontal decorative line dividing header from body */
    const headerY = margin + (size - margin * 2) * 0.12;
    ctx.strokeStyle = ACCENT_COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(margin + 8, headerY);
    ctx.lineTo(size - margin - 8, headerY);
    ctx.stroke();

    /* D'ni text placeholders */
    const textMargin = margin + 16;
    drawDniTextPlaceholder(
        ctx,
        textMargin, headerY + 8,
        size - textMargin * 2, size - headerY - margin - 24,
    );

    return canvas;
}


/**
 * Near-pure function, specific. (Creates canvas)
 * Creates the RIGHT interior page texture: parchment + linking panel frame.
 * The linking panel is a dark rectangular frame in the upper portion of the page,
 * where a project screenshot or animated portal will be displayed.
 *
 * @param {number} [size=PAGE_TEX_SIZE]
 * @returns {HTMLCanvasElement}
 *
 * @example
 * // createRightPageTexture() → canvas with linking panel frame
 */
export function createRightPageTexture(size = PAGE_TEX_SIZE) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const margin = Math.round(size * BORDER_MARGIN);

    /* Parchment base */
    fillParchmentBase(ctx, size, size);

    /* D'ni border */
    drawDniBorder(ctx, size, size, margin);

    /* Linking panel frame — occupies the upper ~60% of the page area */
    const panelMargin = margin + 16;
    const panelX = panelMargin;
    const panelY = panelMargin;
    const panelW = size - panelMargin * 2;
    const panelH = (size - panelMargin * 2) * 0.62;

    /* Panel background — dark with subtle teal glow */
    ctx.fillStyle = PANEL_FRAME_COLOR;
    ctx.fillRect(panelX, panelY, panelW, panelH);

    /* Subtle inner glow */
    const grad = ctx.createRadialGradient(
        panelX + panelW / 2, panelY + panelH / 2, 0,
        panelX + panelW / 2, panelY + panelH / 2, panelW * 0.6,
    );
    grad.addColorStop(0, PANEL_GLOW_COLOR);
    grad.addColorStop(1, 'rgba(100, 180, 170, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(panelX, panelY, panelW, panelH);

    /* Panel border */
    ctx.strokeStyle = ACCENT_COLOR;
    ctx.lineWidth = 2;
    ctx.strokeRect(panelX, panelY, panelW, panelH);

    /* Inner panel border */
    ctx.lineWidth = 1;
    ctx.strokeRect(panelX + 4, panelY + 4, panelW - 8, panelH - 8);

    /* D'ni text below the panel (caption area) */
    const captionY = panelY + panelH + 12;
    const captionH = size - panelMargin - captionY - 8;
    if (captionH > 20) {
        drawDniTextPlaceholder(
            ctx,
            panelMargin, captionY,
            panelW, captionH,
            Math.min(5, Math.floor(captionH / 20)),
        );
    }

    return canvas;
}


/**
 * Command, specific.
 * Creates Three.js materials for the left and right interior pages.
 *
 * @returns {{ leftMat: THREE.MeshStandardMaterial, rightMat: THREE.MeshStandardMaterial }}
 */
export function createInteriorPageMaterials() {
    const leftTex = new THREE.CanvasTexture(createLeftPageTexture());
    leftTex.colorSpace = THREE.SRGBColorSpace;

    const rightTex = new THREE.CanvasTexture(createRightPageTexture());
    rightTex.colorSpace = THREE.SRGBColorSpace;

    const leftMat = new THREE.MeshStandardMaterial({
        map: leftTex,
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.DoubleSide,
    });

    const rightMat = new THREE.MeshStandardMaterial({
        map: rightTex,
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.DoubleSide,
    });

    return { leftMat, rightMat };
}
