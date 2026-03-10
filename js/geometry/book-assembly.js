/**
 * Book assembly — combines the unified cover shell with page blocks
 * and interior pages into a complete book Group.
 *
 * Hierarchy:
 *   bookGroup (Group) — the whole book, positioned on shelf
 *     ├── coverShell (Mesh) — single continuous cover: back+spine+front
 *     ├── rightPageBlock (Mesh) — stays with back cover
 *     ├── leftPageBlock (Mesh) — animated with front cover opening
 *     ├── interiorLeft (Mesh) — visible when open, hidden when closed
 *     └── interiorRight (Mesh) — visible when open, hidden when closed
 */

import * as THREE from 'three';
import { createCoverShellGeometry } from './cover-shell.js';
import { createPageBlockGeometry, createPageEdgeNormalMap } from './page-block.js';
import {
    BOOK_HEIGHT, BOOK_WIDTH, BOOK_DEPTH_MIN, BOOK_DEPTH_MAX,
    BOOK_COVER_THICKNESS, BOOK_COVER_OVERHANG, BOOK_PAGE_INSET,
    BOOK_HEIGHT_VARIATION, BOOK_DEPTH_VARIATION,
    PAPER_COLOR, PAPER_ROUGHNESS, PAPER_METALNESS,
    LEATHER_ROUGHNESS, LEATHER_METALNESS,
    COVER_OPEN_ANGLE,
} from '../constants.js';


/**
 * Pure function, general.
 * Simple seeded pseudo-random number generator (mulberry32).
 *
 * @param {number} seed - Integer seed
 * @returns {function(): number} PRNG producing floats in [0, 1)
 *
 * @example
 * // const rng = seededRandom(42);
 * // rng() → 0.6011...
 */
function seededRandom(seed) {
    let t = seed | 0;
    return function () {
        t = (t + 0x6D2B79F5) | 0;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}


/**
 * Command, specific.
 * Assembles a complete book from geometry components.
 *
 * The cover shell is a single continuous mesh (back cover + spine + front cover).
 * Page blocks and interior pages are separate meshes.
 *
 * Mutates: creates Three.js objects and materials.
 *
 * @param {object} config - Book config from books.json
 * @param {THREE.Material|null} coverMaterial - PBR material for cover shell (null → placeholder)
 * @param {THREE.Material|null} pageMaterial - Material for page block (null → placeholder)
 * @returns {{
 *   group: THREE.Group,
 *   coverShell: THREE.Mesh,
 *   interiorLeft: THREE.Mesh,
 *   interiorRight: THREE.Mesh,
 *   bookHeight: number,
 *   bookDepth: number,
 * }}
 */
export function assembleBook(config, coverMaterial = null, pageMaterial = null) {
    const rng = seededRandom(config.colorIndex * 7919 + 13);

    /* Per-book dimension variation */
    const bookHeight = BOOK_HEIGHT + (rng() - 0.5) * BOOK_HEIGHT_VARIATION;
    const bookDepth = BOOK_DEPTH_MIN + rng() * (BOOK_DEPTH_MAX - BOOK_DEPTH_MIN)
                      + (rng() - 0.5) * BOOK_DEPTH_VARIATION;
    const coverWidth = BOOK_WIDTH;
    const pageThickness = bookDepth - BOOK_COVER_THICKNESS * 2;

    /* Materials */
    const cMat = coverMaterial || new THREE.MeshStandardMaterial({
        color: 0x8b4513,
        roughness: LEATHER_ROUGHNESS,
        metalness: LEATHER_METALNESS,
        side: THREE.DoubleSide,
    });
    /* Ensure double-sided for the shell interior visibility */
    cMat.side = THREE.DoubleSide;

    const pageEdgeCanvas = createPageEdgeNormalMap();
    const pageEdgeNormal = new THREE.CanvasTexture(pageEdgeCanvas);
    pageEdgeNormal.wrapS = THREE.RepeatWrapping;
    pageEdgeNormal.wrapT = THREE.RepeatWrapping;

    const pMat = pageMaterial || new THREE.MeshStandardMaterial({
        color: PAPER_COLOR,
        roughness: PAPER_ROUGHNESS,
        metalness: PAPER_METALNESS,
        normalMap: pageEdgeNormal,
        normalScale: new THREE.Vector2(0.5, 0.5),
    });

    /* --- Cover shell geometry --- */
    const coverShellGeom = createCoverShellGeometry(
        coverWidth,
        bookHeight,
        bookDepth,
        Math.abs(COVER_OPEN_ANGLE),
    );

    const coverShell = new THREE.Mesh(coverShellGeom, cMat);
    coverShell.name = 'coverShell';
    coverShell.morphTargetInfluences = [0];
    coverShell.castShadow = true;
    coverShell.receiveShadow = true;

    /* --- Page blocks --- */
    const pageBlockGeom = createPageBlockGeometry(
        coverWidth + BOOK_COVER_OVERHANG,
        bookHeight + BOOK_COVER_OVERHANG * 2,
        pageThickness * 0.48,
    );

    /* Right page block (stays with back cover, -Z side) */
    const rightPageBlock = new THREE.Mesh(pageBlockGeom, pMat);
    rightPageBlock.name = 'rightPageBlock';
    rightPageBlock.position.z = -pageThickness / 4;
    rightPageBlock.castShadow = true;

    /* Left page block (at +Z side, will deform/move with front cover) */
    const leftPageBlock = new THREE.Mesh(pageBlockGeom, pMat);
    leftPageBlock.name = 'leftPageBlock';
    leftPageBlock.position.z = pageThickness / 4;
    leftPageBlock.userData = { restZ: pageThickness / 4 };
    leftPageBlock.castShadow = true;

    /* --- Interior pages (visible when open) --- */
    const interiorWidth = BOOK_WIDTH * 0.88;
    const interiorHeight = bookHeight * 0.88;
    const interiorGeom = new THREE.PlaneGeometry(interiorWidth, interiorHeight);

    const interiorLeftMat = new THREE.MeshStandardMaterial({
        color: 0xf0e6d0,
        roughness: 0.95,
        metalness: 0.0,
        side: THREE.DoubleSide,
    });
    const interiorLeft = new THREE.Mesh(interiorGeom, interiorLeftMat);
    interiorLeft.name = 'interiorLeft';
    interiorLeft.visible = false;
    interiorLeft.position.set(BOOK_WIDTH * 0.48, 0, -0.002);

    const interiorRightMat = new THREE.MeshStandardMaterial({
        color: 0xf0e6d0,
        roughness: 0.95,
        metalness: 0.0,
        side: THREE.DoubleSide,
    });
    const interiorRight = new THREE.Mesh(interiorGeom, interiorRightMat);
    interiorRight.name = 'interiorRight';
    interiorRight.visible = false;
    interiorRight.position.set(BOOK_WIDTH * 0.48, 0, 0.002);

    /* --- Assemble group --- */
    const group = new THREE.Group();
    group.name = `book_${config.id}`;

    group.add(coverShell);
    group.add(rightPageBlock);
    group.add(leftPageBlock);
    group.add(interiorLeft);
    group.add(interiorRight);

    /* Store references for animation */
    group.userData = {
        config,
        bookHeight,
        bookDepth,
        coverShell,
        rightPageBlock,
        leftPageBlock,
        interiorLeft,
        interiorRight,
        restPosition: null,
        restRotation: null,
    };

    return {
        group,
        coverShell,
        interiorLeft,
        interiorRight,
        bookHeight,
        bookDepth,
    };
}
