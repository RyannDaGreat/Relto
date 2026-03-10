/**
 * Page fan geometry — offset curve model for individually curved page strips.
 *
 * Each side of the book (left/right) gets one fan mesh containing N page strips.
 * When closed, all pages are flat and stacked (solid block appearance).
 * When open, the innermost page (page 0) defines a base curve, and each
 * subsequent page is an offset curve at increasing distance from page 0.
 *
 * Offset curves naturally produce:
 *   - Uniform separation between pages (no intersection guaranteed)
 *   - Outer pages with less curvature than inner pages
 *   - A smooth wing/fan shape matching real book physics
 *
 * Pages start at x=0 (spine hinge line). In a real book, pages are glued
 * to the spine — no gap at the spine edge. Cover overhang only applies
 * to the three outer edges (fore-edge, head, tail).
 *
 * Each fan mesh has 2 material groups:
 *   - Group 0: page 0 outward face (interior texture — linking panel or D'ni text)
 *   - Group 1: everything else (cream paper)
 *
 * Vertex layout per fan (for N pages, W width segments):
 *   For each page i (0=innermost, N-1=outermost):
 *     For each face f (0=outward/+Z, 1=inward/-Z):
 *       For each height row iy (0=bottom, 1=top):
 *         For each width col ix (0..W):
 *           → vertex
 *
 * Offset curve math:
 *   Base curve angle(s) = exitAngle × (1 - s/pageWidth)^curvePower
 *   Base trace: posX += ds × cos(angle), posZ += curveSign × ds × sin(angle)
 *   Offset: x_i = baseX + curveSign × D_i × sin(angle)
 *           z_i = startZ + baseZ - D_i × cos(angle)
 *
 * curveSign: +1 for right fan (curves toward +Z), -1 for left fan (curves toward -Z).
 */

import * as THREE from 'three';
import {
    PAGE_FAN_COUNT, PAGE_FAN_WIDTH_SEGS,
    PAGE_FAN_CURVE_POWER, PAGE_FAN_FULL_ANGLE,
    PAGE_FAN_MAX_EXIT_ANGLE,
} from '../constants.js';


/**
 * Pure function, specific.
 * Creates a page fan BufferGeometry with N page strips, both faces,
 * and 2 material groups.
 *
 * The geometry is initialized flat (closed state). Call updatePageFanPositions()
 * each frame to animate the fan curve.
 *
 * @param {number} pageWidth - Width of each page (spine to fore-edge, no inset)
 * @param {number} pageHeight - Height of each page
 * @param {number} startZ - Z position of innermost page (page 0)
 * @param {number} endZ - Z position of outermost page (page N-1)
 * @param {number} curveSign - +1 for right fan (curves +Z), -1 for left fan (curves -Z)
 * @param {number} [pageCount=PAGE_FAN_COUNT]
 * @param {number} [widthSegs=PAGE_FAN_WIDTH_SEGS]
 * @returns {{ geometry: THREE.BufferGeometry, config: object }}
 *   config contains pre-computed layout data for updatePageFanPositions()
 *
 * @example
 * // Right fan: innermost at z=0, outermost at z=-0.02, curves toward +Z
 * // const { geometry, config } = createPageFanGeometry(0.186, 0.272, 0, -0.027, +1);
 */
export function createPageFanGeometry(
    pageWidth,
    pageHeight,
    startZ,
    endZ,
    curveSign,
    pageCount = PAGE_FAN_COUNT,
    widthSegs = PAGE_FAN_WIDTH_SEGS,
) {
    const colCount = widthSegs + 1;
    const vertsPerFace = 2 * colCount;          /* 2 height rows × colCount */
    const vertsPerPage = 2 * vertsPerFace;      /* 2 faces × vertsPerFace */
    const totalVerts = pageCount * vertsPerPage;

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);

    /* Initialize UVs (static — don't change during animation) */
    for (let p = 0; p < pageCount; p++) {
        for (let f = 0; f < 2; f++) {
            for (let iy = 0; iy < 2; iy++) {
                for (let ix = 0; ix <= widthSegs; ix++) {
                    const vi = p * vertsPerPage + f * vertsPerFace + iy * colCount + ix;
                    uvs[vi * 2] = ix / widthSegs;
                    uvs[vi * 2 + 1] = iy;
                }
            }
        }
    }

    /* Initialize positions flat (closed state).
     * Pages start at x=0 (spine edge) and extend to x=pageWidth.
     * Page 0 at z=startZ, page N-1 at z=endZ. */
    const ds = pageWidth / widthSegs;
    const totalThickness = Math.abs(startZ - endZ);
    const halfH = pageHeight / 2;

    for (let p = 0; p < pageCount; p++) {
        const pageFrac = pageCount > 1 ? p / (pageCount - 1) : 0;
        const offsetD = pageFrac * totalThickness;
        const z = startZ - offsetD;

        for (let f = 0; f < 2; f++) {
            const nSign = f === 0 ? 1 : -1;
            for (let iy = 0; iy < 2; iy++) {
                for (let ix = 0; ix <= widthSegs; ix++) {
                    const vi = p * vertsPerPage + f * vertsPerFace + iy * colCount + ix;
                    positions[vi * 3] = ix * ds;
                    positions[vi * 3 + 1] = iy === 0 ? -halfH : halfH;
                    positions[vi * 3 + 2] = z;
                    normals[vi * 3] = 0;
                    normals[vi * 3 + 1] = 0;
                    normals[vi * 3 + 2] = nSign;
                }
            }
        }
    }

    /* Build index buffer — page 0 face 0 FIRST (material group 0) */
    const indices = [];

    for (let p = 0; p < pageCount; p++) {
        for (let f = 0; f < 2; f++) {
            const base = p * vertsPerPage + f * vertsPerFace;
            for (let ix = 0; ix < widthSegs; ix++) {
                const bl = base + ix;               /* bottom-left */
                const br = base + ix + 1;           /* bottom-right */
                const tl = base + colCount + ix;    /* top-left */
                const tr = base + colCount + ix + 1;/* top-right */

                if (f === 0) {
                    /* Outward face: CCW when viewed from +Z */
                    indices.push(bl, br, tl);
                    indices.push(br, tr, tl);
                } else {
                    /* Inward face: CCW when viewed from -Z */
                    indices.push(bl, tl, br);
                    indices.push(br, tl, tr);
                }
            }
        }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);

    /* Material groups: page 0 outward face → group 0 (interior texture) */
    const trisPerFace = widthSegs * 2;
    const indicesPerFace = trisPerFace * 3;
    geometry.addGroup(0, indicesPerFace, 0);
    geometry.addGroup(indicesPerFace, indices.length - indicesPerFace, 1);

    geometry.computeBoundingSphere();

    const config = {
        pageWidth,
        pageHeight,
        pageCount,
        widthSegs,
        colCount,
        vertsPerFace,
        vertsPerPage,
        startZ,
        totalThickness,
        curveSign,
        ds: pageWidth / widthSegs,
    };

    return { geometry, config };
}


/**
 * Command, specific.
 * Updates page fan positions and normals in-place using the offset curve model.
 *
 * The innermost page (page 0) defines a base curve traced numerically:
 *   exitAngle = MAX_EXIT × min(1, openAngle / FAN_FULL_ANGLE)
 *   angle(s) = exitAngle × (1 - s/pageWidth)^curvePower
 *
 * Each subsequent page i is an offset curve at distance D_i from page 0:
 *   x_i = baseX + curveSign × D_i × sin(angle)
 *   z_i = startZ + baseZ - D_i × cos(angle)
 *
 * Offset curves guarantee:
 *   - Uniform separation (no intersection)
 *   - Outer pages naturally less curved than inner pages
 *   - Closed state = flat rectangular stack
 *
 * Mutates: geometry position and normal buffer attributes.
 *
 * @param {THREE.BufferGeometry} geometry - Fan geometry from createPageFanGeometry()
 * @param {number} openAngle - Current book open angle (0=closed, PI=flat)
 * @param {object} config - Config from createPageFanGeometry()
 */
export function updatePageFanPositions(geometry, openAngle, config) {
    const {
        pageWidth, pageHeight, pageCount, widthSegs,
        colCount, vertsPerFace, vertsPerPage,
        startZ, totalThickness, curveSign, ds,
    } = config;

    const pos = geometry.attributes.position.array;
    const nor = geometry.attributes.normal.array;

    const openBlend = Math.min(1, openAngle / PAGE_FAN_FULL_ANGLE);
    const halfH = pageHeight / 2;

    /* 1. Trace base page (page 0): maximum curvature */
    const baseExitAngle = PAGE_FAN_MAX_EXIT_ANGLE * openBlend;

    const baseAngles = new Float32Array(colCount);
    const baseX = new Float32Array(colCount);
    const baseZ = new Float32Array(colCount);

    for (let ix = 0; ix <= widthSegs; ix++) {
        const t = ix / widthSegs;
        baseAngles[ix] = baseExitAngle * Math.pow(1 - t, PAGE_FAN_CURVE_POWER);
    }

    baseX[0] = 0;
    baseZ[0] = 0;
    for (let ix = 1; ix <= widthSegs; ix++) {
        baseX[ix] = baseX[ix - 1] + ds * Math.cos(baseAngles[ix - 1]);
        baseZ[ix] = baseZ[ix - 1] + curveSign * ds * Math.sin(baseAngles[ix - 1]);
    }

    /* 2. Compute each page as offset curve of the base */
    for (let p = 0; p < pageCount; p++) {
        const pageFrac = pageCount > 1 ? p / (pageCount - 1) : 0;
        const offsetD = pageFrac * totalThickness;

        for (let ix = 0; ix <= widthSegs; ix++) {
            const a = baseAngles[ix];
            const x = baseX[ix] + curveSign * offsetD * Math.sin(a);
            const z = startZ + baseZ[ix] - offsetD * Math.cos(a);

            /* Surface normal: perpendicular to page tangent, outward face (+Z when flat) */
            const nxOut = -curveSign * Math.sin(a);
            const nzOut = Math.cos(a);

            /* Write to all 4 vertex instances (2 faces × 2 heights) */
            for (let f = 0; f < 2; f++) {
                const nSign = f === 0 ? 1 : -1;
                for (let iy = 0; iy < 2; iy++) {
                    const vi = p * vertsPerPage + f * vertsPerFace + iy * colCount + ix;
                    const vi3 = vi * 3;
                    pos[vi3] = x;
                    pos[vi3 + 1] = iy === 0 ? -halfH : halfH;
                    pos[vi3 + 2] = z;
                    nor[vi3] = nxOut * nSign;
                    nor[vi3 + 1] = 0;
                    nor[vi3 + 2] = nzOut * nSign;
                }
            }
        }
    }

    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.normal.needsUpdate = true;
    geometry.computeBoundingSphere();
}
