/**
 * Book cover geometry generator.
 * Creates a beveled rectangular slab representing a book cover,
 * with the pivot at the spine edge (x=0) for proper hinge rotation.
 */

import * as THREE from 'three';
import {
    BOOK_COVER_THICKNESS, BOOK_BEVEL_RADIUS, BOOK_BEVEL_SEGMENTS,
} from '../constants.js';


/**
 * Pure function, general.
 * Creates a rounded rectangle Shape for extrusion.
 *
 * @param {number} w - Width
 * @param {number} h - Height
 * @param {number} r - Corner radius
 * @returns {THREE.Shape}
 *
 * @example
 * // roundedRectShape(0.17, 0.24, 0.002) → rounded rect 17cm × 24cm, 2mm radius
 */
function roundedRectShape(w, h, r) {
    const shape = new THREE.Shape();
    shape.moveTo(r, 0);
    shape.lineTo(w - r, 0);
    shape.quadraticCurveTo(w, 0, w, r);
    shape.lineTo(w, h - r);
    shape.quadraticCurveTo(w, h, w - r, h);
    shape.lineTo(r, h);
    shape.quadraticCurveTo(0, h, 0, h - r);
    shape.lineTo(0, r);
    shape.quadraticCurveTo(0, 0, r, 0);
    return shape;
}


/**
 * Pure function, specific.
 * Creates a book cover geometry with beveled edges.
 * The geometry is positioned so that x=0 is the spine edge (hinge axis),
 * y is centered, and z is centered on thickness.
 *
 * The cover is slightly larger than the page block (overhang) on three
 * sides: top, bottom, and fore-edge (right). The spine edge (left) is flush.
 *
 * @param {number} width - Cover width (includes overhang)
 * @param {number} height - Cover height (includes overhang)
 * @param {number} thickness - Cover thickness (default BOOK_COVER_THICKNESS)
 * @param {number} bevelRadius - Edge bevel radius (default BOOK_BEVEL_RADIUS)
 * @returns {THREE.BufferGeometry} Geometry with pivot at spine edge
 *
 * @example
 * // createCoverGeometry(0.178, 0.248) → cover with spine pivot at x=0
 */
export function createCoverGeometry(
    width,
    height,
    thickness = BOOK_COVER_THICKNESS,
    bevelRadius = BOOK_BEVEL_RADIUS,
) {
    const shape = roundedRectShape(width, height, bevelRadius * 2);

    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: thickness,
        bevelEnabled: true,
        bevelThickness: bevelRadius,
        bevelSize: bevelRadius,
        bevelSegments: BOOK_BEVEL_SEGMENTS,
    });

    /* Reposition so pivot is at spine edge (x=0), centered on Y and Z */
    geometry.translate(0, -height / 2, -thickness / 2);

    geometry.computeVertexNormals();
    return geometry;
}
