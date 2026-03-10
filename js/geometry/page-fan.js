/**
 * Page fan geometry — individually curved page strips replacing rigid page blocks.
 *
 * Each side of the book (left/right) gets one fan mesh containing N page strips.
 * When closed, all pages are flat and stacked (solid block appearance).
 * When open, inner pages curve more than outer pages, creating a wing shape.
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
 * The curve model traces each page numerically:
 *   angle(s) = exitAngle × (1 - s/pageWidth)^curvePower
 *   posX += ds × cos(angle), posZ += ds × sin(angle)
 *
 * This preserves arc length (inextensible pages) and creates the
 * characteristic "steep near spine, flat near fore-edge" wing profile.
 */

import * as THREE from 'three';
import {
    BOOK_PAGE_INSET,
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
 * @param {number} pageWidth - Width of each page (spine inset to fore-edge)
 * @param {number} pageHeight - Height of each page
 * @param {number} startZ - Z position of innermost page (page 0)
 * @param {number} endZ - Z position of outermost page (page N-1)
 * @param {number} [pageCount=PAGE_FAN_COUNT]
 * @param {number} [widthSegs=PAGE_FAN_WIDTH_SEGS]
 * @returns {{ geometry: THREE.BufferGeometry, config: object }}
 *   config contains pre-computed layout data for updatePageFanPositions()
 *
 * @example
 * // Right fan: innermost at z=0, outermost at z=-0.02
 * // const { geometry, config } = createPageFanGeometry(0.17, 0.26, 0, -0.02);
 */
export function createPageFanGeometry(
    pageWidth,
    pageHeight,
    startZ,
    endZ,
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

    /* Pre-compute z_base for each page */
    const zBases = new Float32Array(pageCount);
    for (let i = 0; i < pageCount; i++) {
        const t = pageCount > 1 ? i / (pageCount - 1) : 0;
        zBases[i] = startZ + (endZ - startZ) * t;
    }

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

    /* Initialize positions flat (closed state) */
    const ds = pageWidth / widthSegs;
    for (let p = 0; p < pageCount; p++) {
        for (let f = 0; f < 2; f++) {
            const nSign = f === 0 ? 1 : -1;
            for (let iy = 0; iy < 2; iy++) {
                for (let ix = 0; ix <= widthSegs; ix++) {
                    const vi = p * vertsPerPage + f * vertsPerFace + iy * colCount + ix;
                    positions[vi * 3] = BOOK_PAGE_INSET + ix * ds;
                    positions[vi * 3 + 1] = (iy === 0 ? -1 : 1) * pageHeight / 2;
                    positions[vi * 3 + 2] = zBases[p];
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
        zBases,
        ds: pageWidth / widthSegs,
    };

    return { geometry, config };
}


/**
 * Command, specific.
 * Updates page fan positions and normals in-place for the current open angle.
 *
 * Each page's curve is traced numerically:
 *   exitAngle_i = MAX_EXIT * (1 - i/(N-1)) * min(1, openAngle/FAN_FULL_ANGLE)
 *   angle(s) = exitAngle * (1 - s/pageWidth)^curvePower
 *   posX += ds * cos(angle), posZ += ds * sin(angle)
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
        colCount, vertsPerFace, vertsPerPage, zBases, ds,
    } = config;

    const pos = geometry.attributes.position.array;
    const nor = geometry.attributes.normal.array;

    const openBlend = Math.min(1, openAngle / PAGE_FAN_FULL_ANGLE);
    const halfH = pageHeight / 2;

    for (let p = 0; p < pageCount; p++) {
        /* Exit angle: inner pages (p=0) get max, outer (p=N-1) get 0 */
        const pageFraction = pageCount > 1 ? p / (pageCount - 1) : 0;
        const exitAngle = PAGE_FAN_MAX_EXIT_ANGLE * (1 - pageFraction) * openBlend;

        /* Numerical trace of page curve */
        let traceX = 0;
        let traceZ = 0;

        for (let ix = 0; ix <= widthSegs; ix++) {
            if (ix > 0) {
                /* Forward Euler: advance using angle at previous vertex */
                const prevT = (ix - 1) / widthSegs;
                const prevAngle = exitAngle * Math.pow(1 - prevT, PAGE_FAN_CURVE_POWER);
                traceX += ds * Math.cos(prevAngle);
                traceZ += ds * Math.sin(prevAngle);
            }

            const x = BOOK_PAGE_INSET + traceX;
            const z = zBases[p] + traceZ;

            /* Normal at this vertex */
            const curAngle = exitAngle * Math.pow(1 - ix / widthSegs, PAGE_FAN_CURVE_POWER);
            const nxOut = -Math.sin(curAngle);
            const nzOut = Math.cos(curAngle);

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
