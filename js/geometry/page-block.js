/**
 * Book page block geometry generator.
 * Creates the stack of pages visible between the covers.
 * The page block is slightly inset from the covers (the covers overhang it).
 * Edge faces show horizontal lines representing individual pages.
 */

import * as THREE from 'three';
import {
    BOOK_PAGE_INSET, BOOK_COVER_OVERHANG, PAGE_LINE_COUNT,
} from '../constants.js';


/**
 * Pure function, specific.
 * Creates a page block geometry — a rectangular block representing
 * the stack of pages inside a book. The block is inset from the cover
 * edges, and its edge faces will receive a page-line normal map.
 *
 * The geometry is positioned with x=0 at the spine edge (matching covers).
 * The page block starts at x=BOOK_PAGE_INSET (inset from spine) and extends
 * to x=pageWidth. Y is centered. Z is centered on its thickness.
 *
 * @param {number} coverWidth - Width of the cover
 * @param {number} coverHeight - Height of the cover
 * @param {number} pageThickness - Total thickness of the page stack
 * @returns {THREE.BoxGeometry} Box geometry for the page block
 *
 * @example
 * // createPageBlockGeometry(0.178, 0.248, 0.032) → inset page stack
 */
export function createPageBlockGeometry(coverWidth, coverHeight, pageThickness) {
    const pageWidth = coverWidth - BOOK_COVER_OVERHANG - BOOK_PAGE_INSET;
    const pageHeight = coverHeight - BOOK_COVER_OVERHANG * 2;

    const geometry = new THREE.BoxGeometry(
        pageWidth,
        pageHeight,
        pageThickness,
        1,
        PAGE_LINE_COUNT,
        1,
    );

    /* Offset so x=0 is at the spine edge area */
    /* The page block starts inset from the spine by BOOK_PAGE_INSET */
    /* and is inset from the fore-edge by BOOK_COVER_OVERHANG */
    geometry.translate(
        BOOK_PAGE_INSET + pageWidth / 2,
        0,
        0,
    );

    return geometry;
}


/**
 * Near-pure function, specific. (Creates canvas element — minor DOM side effect)
 * Generates a normal map texture for page block edges showing horizontal
 * page lines. Pages are parallel to the covers (horizontal lines when
 * viewed from the fore-edge with the book standing upright).
 *
 * @param {number} width - Texture width in pixels
 * @param {number} height - Texture height in pixels
 * @param {number} lineCount - Number of page lines to show
 * @returns {HTMLCanvasElement} Canvas with normal map data (RGB encoded normals)
 *
 * @example
 * // createPageEdgeNormalMap(256, 512, 40)
 * // → canvas with 40 horizontal line ridges encoded as normal map
 */
export function createPageEdgeNormalMap(width = 256, height = 512, lineCount = PAGE_LINE_COUNT) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    /* Base flat normal: (0.5, 0.5, 1.0) = pointing straight out */
    ctx.fillStyle = 'rgb(128, 128, 255)';
    ctx.fillRect(0, 0, width, height);

    /* Draw page line ridges as subtle normal perturbations */
    const lineSpacing = height / lineCount;
    const RIDGE_STRENGTH = 30;

    for (let i = 0; i < lineCount; i++) {
        const y = Math.floor(i * lineSpacing);
        const lineHeight = Math.max(1, Math.floor(lineSpacing * 0.3));

        /* Top edge of ridge: normal points slightly up (+Y in tangent space) */
        /* In normal map: G channel > 128 = normal tilts up */
        ctx.fillStyle = `rgb(128, ${128 + RIDGE_STRENGTH}, 255)`;
        ctx.fillRect(0, y, width, Math.ceil(lineHeight / 2));

        /* Bottom edge of ridge: normal points slightly down */
        ctx.fillStyle = `rgb(128, ${128 - RIDGE_STRENGTH}, 255)`;
        ctx.fillRect(0, y + Math.ceil(lineHeight / 2), width, Math.floor(lineHeight / 2));
    }

    return canvas;
}
