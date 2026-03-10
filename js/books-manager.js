/**
 * Command, specific.
 * Creates and positions all books on the shelf from books.json data.
 * Books are packed tightly left-to-right with slight random tilt.
 *
 * Shelf orientation (looking at shelf from front):
 *   - X axis = left-right across the shelf
 *   - Y axis = up (height)
 *   - Z axis = toward viewer (depth, positive = toward camera)
 *
 * Book local space (before rotation):
 *   - X axis = cover width (spine at x=0, fore-edge at x=coverWidth)
 *   - Y axis = height
 *   - Z axis = thickness (back cover at -depth/2, front cover at +depth/2)
 *
 * After rotation.y = +π/2:
 *   - Local X → World -Z (cover width extends INTO the shelf)
 *   - Local Z → World +X (book thickness spans left-right)
 *   - Spine (local x=0) sits at the front edge (positive Z side)
 *
 * Mutates: adds book groups to the scene.
 */

import * as THREE from 'three';
import { buildBook } from './geometry/book-geometry.js';
import { createBookLeatherMaterial } from './textures.js';
import { createInteriorPageMaterials } from './interior-pages.js';
import {
    SHELF_WIDTH, SHELF_HEIGHT, SHELF_DEPTH,
    SHELF_BOARD_THICKNESS, SHELF_SIDE_THICKNESS,
    SHELF_ROWS, SHELF_VERTICAL_CENTER,
    BOOK_SPACING, BOOK_TILT_MAX_DEG, BOOK_COLORS, BOOK_WIDTH,
    LEATHER_ROUGHNESS, LEATHER_METALNESS,
    BOOKS_PER_ROW,
} from './constants.js';


/**
 * Pure function, general.
 * Converts HSL to a Three.js Color.
 *
 * @param {number} h - Hue in degrees (0-360)
 * @param {number} s - Saturation (0-1)
 * @param {number} l - Lightness (0-1)
 * @returns {THREE.Color}
 *
 * @example
 * // hslToColor(0, 0.65, 0.22) → deep crimson Color
 */
function hslToColor(h, s, l) {
    const color = new THREE.Color();
    color.setHSL(h / 360, s, l);
    return color;
}


/**
 * Command, specific.
 * Creates all books from the provided data array, assigns PBR leather
 * materials (hue-shifted per book), and positions them tightly packed
 * on the bookshelf.
 *
 * Mutates: adds book Groups to the scene, stores rest positions in userData.
 *
 * @param {THREE.Scene} scene
 * @param {Array<object>} booksData - Array of book configs from books.json
 * @param {{ color: THREE.Texture, normal: THREE.Texture, roughness: THREE.Texture }|null} leatherTextures
 * @returns {Map<string, object>} Map from book ID to { group, coverShell, ... }
 */
export function createAllBooks(scene, booksData, leatherTextures = null) {
    const booksMap = new Map();

    /* Calculate shelf geometry */
    const innerWidth = SHELF_WIDTH - SHELF_SIDE_THICKNESS * 2;
    const bottomY = SHELF_VERTICAL_CENTER - SHELF_HEIGHT / 2;
    const usableHeight = SHELF_HEIGHT - SHELF_BOARD_THICKNESS * (SHELF_ROWS + 1);
    const rowHeight = usableHeight / SHELF_ROWS;

    /* Group books by shelf row */
    const rows = new Map();
    for (const bookData of booksData) {
        const row = bookData.shelf;
        if (!rows.has(row)) rows.set(row, []);
        rows.get(row).push(bookData);
    }

    /* Seeded RNG for consistent randomness */
    let seed = 42;
    function nextRandom() {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed / 0x7fffffff;
    }

    /* Create shared interior page materials (same for all books for now) */
    const { leftMat: interiorLeftMat, rightMat: interiorRightMat } = createInteriorPageMaterials();

    for (const [shelfRow, rowBooks] of rows) {
        /* Sort by position within the row */
        rowBooks.sort((a, b) => a.position - b.position);

        /* First pass: assemble all books to know their depths */
        const assembled = [];
        for (const bookData of rowBooks) {
            const colorDef = BOOK_COLORS[bookData.colorIndex % BOOK_COLORS.length];

            /* Use PBR hue-shifted leather if textures loaded, else flat color */
            const coverMat = leatherTextures
                ? createBookLeatherMaterial(leatherTextures, colorDef)
                : new THREE.MeshStandardMaterial({
                    color: hslToColor(colorDef.hue, colorDef.saturation, colorDef.lightness),
                    roughness: LEATHER_ROUGHNESS,
                    metalness: LEATHER_METALNESS,
                });

            /* Attach interior page materials to config for buildBook */
            bookData._leftPageMat = interiorLeftMat;
            bookData._rightPageMat = interiorRightMat;

            const bookResult = buildBook(bookData, coverMat);
            assembled.push({ bookData, bookResult });
        }

        /* Calculate total width of all books packed tightly */
        const totalBooksWidth = assembled.reduce(
            (sum, { bookResult }) => sum + bookResult.bookDepth + BOOK_SPACING,
            -BOOK_SPACING, /* don't count last spacing */
        );

        /* Center the row of books on the shelf */
        let cursorX = -totalBooksWidth / 2;

        /* Y position: top of the shelf board for this row */
        const boardY = bottomY
            + shelfRow * (rowHeight + SHELF_BOARD_THICKNESS)
            + SHELF_BOARD_THICKNESS;

        for (const { bookData, bookResult } of assembled) {
            const { group, bookHeight, bookDepth } = bookResult;

            /* X position: cumulative packing
             * After rotation, book thickness (local Z) maps to world X.
             * The book center in X is at cursorX + bookDepth/2 */
            const x = cursorX + bookDepth / 2;
            cursorX += bookDepth + BOOK_SPACING;

            /* Y position: standing on the shelf */
            const y = boardY + bookHeight / 2;

            /* Z position: pushed against back panel.
             * After rotation, cover width (local X) maps to world -Z.
             * The book extends from group_z to group_z - BOOK_WIDTH (approx).
             * We want the back of the book near -SHELF_DEPTH/2.
             * group_z - BOOK_WIDTH ≈ -SHELF_DEPTH/2
             * group_z ≈ -SHELF_DEPTH/2 + BOOK_WIDTH */
            const z = -SHELF_DEPTH / 2 + BOOK_WIDTH + 0.01;

            group.position.set(x, y, z);

            /* Rotate so spine faces camera (+Z) */
            const tiltAngle = (nextRandom() - 0.5) * 2 * BOOK_TILT_MAX_DEG * (Math.PI / 180);
            group.rotation.y = Math.PI / 2 + tiltAngle;

            /* Store rest state for animation */
            group.userData.restPosition = group.position.clone();
            group.userData.restRotation = group.rotation.clone();

            scene.add(group);
            booksMap.set(bookData.id, bookResult);
        }
    }

    return booksMap;
}
