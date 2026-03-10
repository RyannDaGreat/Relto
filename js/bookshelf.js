/**
 * Command, specific.
 * Procedural wooden bookshelf geometry with proper UV mapping for wood grain.
 * Mutates: adds meshes to provided scene.
 *
 * Wood grain rules:
 * - Horizontal boards: grain runs along width (X axis)
 * - Side panels: grain runs along height (Y axis)
 * - Back panel: grain runs along width (X axis)
 *
 * UV mapping uses BoxGeometry's default face layout, with texture repeat
 * scaled to real-world wood dimensions (~30cm per texture tile).
 */

import * as THREE from 'three';
import {
    SHELF_WIDTH, SHELF_HEIGHT, SHELF_DEPTH,
    SHELF_BOARD_THICKNESS, SHELF_SIDE_THICKNESS, SHELF_BACK_THICKNESS,
    SHELF_ROWS, SHELF_VERTICAL_CENTER,
    WOOD_ROUGHNESS, WOOD_METALNESS,
} from './constants.js';


/** Real-world size of one wood texture tile (meters).
 * At 0.8m, the 1.6m shelf tiles ~2x horizontally (acceptable).
 * With 4K textures, each tile has enough detail for this scale. */
const WOOD_TEXTURE_SCALE = 0.8;


/**
 * Pure function, general.
 * Scales UV coordinates on a BufferGeometry to match real-world texture tiling.
 * BoxGeometry UVs go 0→1 on each face; we scale them so the texture repeats
 * at the correct physical size.
 *
 * @param {THREE.BufferGeometry} geometry - Geometry to modify (mutated in place)
 * @param {number} scaleU - UV scale in U direction
 * @param {number} scaleV - UV scale in V direction
 * @returns {THREE.BufferGeometry} The same geometry (for chaining)
 *
 * @example
 * // scaleUVs(boxGeom, 2.0, 1.5) → tile texture 2x horizontally, 1.5x vertically
 */
function scaleUVs(geometry, scaleU, scaleV) {
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * scaleU, uv.getY(i) * scaleV);
    }
    uv.needsUpdate = true;
    return geometry;
}


/**
 * Command, specific.
 * Creates a complete wooden bookshelf and adds it to the scene.
 *
 * Structure: two side panels, a back panel, top/bottom boards,
 * and interior shelf dividers for SHELF_ROWS rows.
 * Each piece uses BoxGeometry with UV-scaled texture tiling
 * so wood grain runs in the correct direction.
 *
 * Mutates: adds a Group of meshes to the provided scene.
 *
 * @param {THREE.Scene} scene
 * @param {THREE.Material|null} woodMaterial - PBR wood material (null → placeholder)
 * @returns {THREE.Group} The bookshelf group (for exclusion from book raycasting)
 */
export function createBookshelf(scene, woodMaterial = null) {
    const mat = woodMaterial || new THREE.MeshStandardMaterial({
        color: 0x6b4226,
        roughness: WOOD_ROUGHNESS,
        metalness: WOOD_METALNESS,
    });

    const group = new THREE.Group();
    group.name = 'bookshelf';

    const innerWidth = SHELF_WIDTH - SHELF_SIDE_THICKNESS * 2;
    const bottomY = SHELF_VERTICAL_CENTER - SHELF_HEIGHT / 2;

    /* --- Side panels (grain runs vertically = along Y) --- */
    for (const sign of [-1, 1]) {
        const geom = new THREE.BoxGeometry(
            SHELF_SIDE_THICKNESS,
            SHELF_HEIGHT,
            SHELF_DEPTH,
        );
        /* Scale UVs: front/back faces show Y (height) as V, X (thickness) as U
         * For wood grain along height, we want the V axis to be the long dimension */
        scaleUVs(geom,
            SHELF_SIDE_THICKNESS / WOOD_TEXTURE_SCALE,
            SHELF_HEIGHT / WOOD_TEXTURE_SCALE,
        );

        const side = new THREE.Mesh(geom, mat);
        side.position.set(
            sign * (SHELF_WIDTH / 2 - SHELF_SIDE_THICKNESS / 2),
            SHELF_VERTICAL_CENTER,
            0,
        );
        side.castShadow = true;
        side.receiveShadow = true;
        group.add(side);
    }

    /* --- Back panel (grain runs horizontally = along X) --- */
    {
        const geom = new THREE.BoxGeometry(
            SHELF_WIDTH,
            SHELF_HEIGHT,
            SHELF_BACK_THICKNESS,
        );
        scaleUVs(geom,
            SHELF_WIDTH / WOOD_TEXTURE_SCALE,
            SHELF_HEIGHT / WOOD_TEXTURE_SCALE,
        );

        const back = new THREE.Mesh(geom, mat);
        back.position.set(
            0,
            SHELF_VERTICAL_CENTER,
            -SHELF_DEPTH / 2 + SHELF_BACK_THICKNESS / 2,
        );
        back.receiveShadow = true;
        group.add(back);
    }

    /* --- Horizontal boards (grain runs along width = X axis) --- */
    const totalBoards = SHELF_ROWS + 1;
    const usableHeight = SHELF_HEIGHT - SHELF_BOARD_THICKNESS * totalBoards;
    const rowHeight = usableHeight / SHELF_ROWS;

    for (let i = 0; i <= SHELF_ROWS; i++) {
        const geom = new THREE.BoxGeometry(
            innerWidth,
            SHELF_BOARD_THICKNESS,
            SHELF_DEPTH,
        );
        /* Top face: grain along X (width), repeat scaled to real dimensions */
        scaleUVs(geom,
            innerWidth / WOOD_TEXTURE_SCALE,
            SHELF_DEPTH / WOOD_TEXTURE_SCALE,
        );

        const board = new THREE.Mesh(geom, mat);
        const y = bottomY + i * (rowHeight + SHELF_BOARD_THICKNESS) + SHELF_BOARD_THICKNESS / 2;
        board.position.set(0, y, 0);
        board.castShadow = true;
        board.receiveShadow = true;
        group.add(board);
    }

    scene.add(group);
    return group;
}
