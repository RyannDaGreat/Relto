/**
 * Page fan geometry — spine-attached model with closed→open blend.
 *
 * Each page attaches to a specific point ON the spine Hermite curve.
 * When the spine deforms (opens/closes), attachment points move with it.
 * Each page exits perpendicular to the spine surface at its attachment point,
 * then follows the sqrt(t)·e^(-t) curve profile.
 *
 * Both fans (right, left) are direct children of bookGroup.
 * All positions computed in bookGroup coordinates from spine geometry.
 *
 * Blend between two states:
 *   blend=0 (closed): pages flat and stacked (solid block)
 *   blend=1 (open): pages spine-attached with sqrt*exp displacement
 *
 * curveSign: +1 for right fan, -1 for left fan.
 */

import * as THREE from 'three';
import {
    PAGE_FAN_COUNT, PAGE_FAN_WIDTH_SEGS,
    PAGE_FAN_T_MAX, PAGE_FAN_FULL_ANGLE,
    PAGE_FAN_AMPLITUDE, PAGE_FAN_HINGE_MARGIN,
} from '../constants.js';


/* ===== GENERAL UTILITIES ===== */


/**
 * Pure function, general.
 * Evaluates a cubic Hermite spline at parameter t.
 *
 * @param {number} p0 - Start position
 * @param {number} p1 - End position
 * @param {number} t0 - Start tangent
 * @param {number} t1 - End tangent
 * @param {number} t - Parameter [0, 1]
 * @returns {number}
 *
 * @example hermite(0, 1, 1, 1, 0.5) // 0.5
 */
function hermite(p0, p1, t0, t1, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p0
         + (t3 - 2 * t2 + t) * t0
         + (-2 * t3 + 3 * t2) * p1
         + (t3 - t2) * t1;
}


/**
 * Pure function, general.
 * Evaluates the derivative of a cubic Hermite spline at parameter t.
 *
 * @param {number} p0 - Start position
 * @param {number} p1 - End position
 * @param {number} t0 - Start tangent
 * @param {number} t1 - End tangent
 * @param {number} t - Parameter [0, 1]
 * @returns {number}
 *
 * @example hermiteDeriv(0, 1, 1, 1, 0) // 1 (matches start tangent)
 */
function hermiteDeriv(p0, p1, t0, t1, t) {
    const t2 = t * t;
    return (6 * t2 - 6 * t) * p0
         + (3 * t2 - 4 * t + 1) * t0
         + (-6 * t2 + 6 * t) * p1
         + (3 * t2 - 2 * t) * t1;
}


/* ===== SPECIFIC: PAGE FAN ===== */


/**
 * Pure function, specific.
 * Creates a page fan BufferGeometry with N page strips, both faces,
 * and 2 material groups. Initialized flat (closed state).
 *
 * @param {number} pageWidth - Width of each page
 * @param {number} pageHeight - Height of each page
 * @param {number} flatStartZ - Z of innermost page in flat state (bookGroup coords)
 * @param {number} flatEndZ - Z of outermost page in flat state (bookGroup coords)
 * @param {number} curveSign - +1 for right fan, -1 for left fan
 * @param {number} spineRadius - Half book thickness (for spine Hermite)
 * @param {number} [pageCount=PAGE_FAN_COUNT]
 * @param {number} [widthSegs=PAGE_FAN_WIDTH_SEGS]
 * @returns {{ geometry: THREE.BufferGeometry, config: object }}
 *
 * @example
 * // Right fan: flat z from 0 to -0.017
 * // const { geometry, config } = createPageFanGeometry(0.186, 0.27, 0, -0.017, +1, 0.04);
 */
export function createPageFanGeometry(
    pageWidth,
    pageHeight,
    flatStartZ,
    flatEndZ,
    curveSign,
    spineRadius,
    pageCount = PAGE_FAN_COUNT,
    widthSegs = PAGE_FAN_WIDTH_SEGS,
) {
    const colCount = widthSegs + 1;
    const vertsPerFace = 2 * colCount;
    const vertsPerPage = 2 * vertsPerFace;
    const totalVerts = pageCount * vertsPerPage;

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);

    /* Static UVs */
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

    /* Initialize flat (closed state) */
    const halfH = pageHeight / 2;
    const totalThickness = Math.abs(flatStartZ - flatEndZ);
    const ds = pageWidth / widthSegs;

    for (let p = 0; p < pageCount; p++) {
        const pageFrac = pageCount > 1 ? p / (pageCount - 1) : 0;
        const z = flatStartZ - pageFrac * totalThickness * Math.sign(flatStartZ - flatEndZ);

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

    /* Index buffer — page 0 face 0 = material group 0 (interior texture) */
    const indices = [];
    for (let p = 0; p < pageCount; p++) {
        for (let f = 0; f < 2; f++) {
            const base = p * vertsPerPage + f * vertsPerFace;
            for (let ix = 0; ix < widthSegs; ix++) {
                const bl = base + ix;
                const br = base + ix + 1;
                const tl = base + colCount + ix;
                const tr = base + colCount + ix + 1;
                if (f === 0) {
                    indices.push(bl, br, tl, br, tr, tl);
                } else {
                    indices.push(bl, tl, br, br, tl, tr);
                }
            }
        }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);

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
        flatStartZ,
        totalThickness,
        curveSign,
        spineRadius,
        /* For left fan flat position: frontHalf-local z values */
        flatLocalStartZ: curveSign < 0 ? flatStartZ - spineRadius : 0,
        flatLocalEndZ: curveSign < 0 ? flatEndZ - spineRadius : 0,
    };

    return { geometry, config };
}


/**
 * Command, specific.
 * Updates page fan positions using the spine-attached model with blend.
 *
 * For each page:
 * 1. Compute spine attachment point and exit direction
 * 2. Trace page curve from attachment point (sqrt*exp profile)
 * 3. Compute flat position (for closed state)
 * 4. Blend between flat and spine-attached
 *
 * Mutates: geometry position and normal buffer attributes.
 *
 * @param {THREE.BufferGeometry} geometry
 * @param {number} openAngle - 0=closed, PI=flat open
 * @param {object} config - From createPageFanGeometry()
 */
export function updatePageFanPositions(geometry, openAngle, config) {
    const {
        pageWidth, pageHeight, pageCount, widthSegs,
        colCount, vertsPerFace, vertsPerPage,
        flatStartZ, totalThickness, curveSign, spineRadius,
    } = config;

    const pos = geometry.attributes.position.array;
    const nor = geometry.attributes.normal.array;

    const blend = Math.min(1, openAngle / PAGE_FAN_FULL_ANGLE);
    const halfH = pageHeight / 2;
    const sx = pageWidth / PAGE_FAN_T_MAX;
    const ds = pageWidth / widthSegs;
    const aMax = PAGE_FAN_AMPLITUDE * blend;
    const isRight = curveSign > 0;

    /* Spine Hermite parameters (matching book-geometry.js) */
    const r = spineRadius;
    const m = 4 * r * Math.cos(openAngle / 2);
    const p0x = 0, p0z = -r;
    const p1x = 0, p1z = r;
    const t0x = -m, t0z = 0;
    const t1x = Math.cos(openAngle) * m;
    const t1z = Math.sin(openAngle) * m;

    /* Precompute rotation for left fan flat positions */
    const cosA = Math.cos(openAngle);
    const sinA = Math.sin(openAngle);

    const EPS = 1e-4;

    for (let p = 0; p < pageCount; p++) {
        const pageFrac = pageCount > 1 ? p / (pageCount - 1) : 0;

        /* --- Spine attachment --- */
        let spineT;
        if (isRight) {
            spineT = 0.5 - pageFrac * (0.5 - PAGE_FAN_HINGE_MARGIN);
        } else {
            spineT = 0.5 + pageFrac * (0.5 - PAGE_FAN_HINGE_MARGIN);
        }

        const ax = hermite(p0x, p1x, t0x, t1x, spineT);
        const az = hermite(p0z, p1z, t0z, t1z, spineT);

        const tdx = hermiteDeriv(p0x, p1x, t0x, t1x, spineT);
        const tdz = hermiteDeriv(p0z, p1z, t0z, t1z, spineT);
        const tLen = Math.sqrt(tdx * tdx + tdz * tdz) || 1;

        /* Exit direction: CW perpendicular to tangent (outward from spine) */
        const ex = tdz / tLen;
        const ez = -tdx / tLen;

        /* Displacement direction: perpendicular to exit, toward center gap */
        let dispX, dispZ;
        if (isRight) {
            dispX = -ez; dispZ = ex;     /* CCW rotation → toward +Z */
        } else {
            dispX = ez; dispZ = -ex;     /* CW rotation → toward -Z */
        }

        const pageAmp = aMax * (1 - pageFrac);

        for (let ix = 0; ix <= widthSegs; ix++) {
            const t = ix * PAGE_FAN_T_MAX / widthSegs;
            const tSafe = Math.max(t, EPS);

            /* --- Spine-attached position (open state) --- */
            const xAlong = t * sx;
            const sqrtT = Math.sqrt(tSafe);
            const expNegT = Math.exp(-tSafe);
            const zDisp = pageAmp * sqrtT * expNegT;

            const openX = ax + xAlong * ex + zDisp * dispX;
            const openZ = az + xAlong * ez + zDisp * dispZ;

            /* --- Flat position (closed state) --- */
            let flatX, flatZ;
            if (isRight) {
                flatX = ix * ds;
                flatZ = flatStartZ - pageFrac * totalThickness;
            } else {
                /* Left fan: frontHalf-local flat position, rotated to bookGroup */
                const xLocal = ix * ds;
                const zLocal = config.flatLocalStartZ - pageFrac * totalThickness;
                flatX = xLocal * cosA - zLocal * sinA;
                flatZ = xLocal * sinA + zLocal * cosA + r;
            }

            /* --- Blend --- */
            const x = flatX + blend * (openX - flatX);
            const z = flatZ + blend * (openZ - flatZ);

            /* --- Normal computation --- */
            const dzdt = pageAmp * expNegT * (1 - 2 * tSafe) / (2 * sqrtT);

            /* Tangent along page in bookGroup coords:
             * d/dt of (ax + t*sx*ex + zDisp*dispX, az + t*sx*ez + zDisp*dispZ)
             * = (sx*ex + dzdt*dispX, sx*ez + dzdt*dispZ)
             * Normal = perpendicular to tangent in XZ plane */
            const tangX = sx * ex + dzdt * dispX;
            const tangZ = sx * ez + dzdt * dispZ;
            const tangLen = Math.sqrt(tangX * tangX + tangZ * tangZ) || 1;

            /* Outward normal: CW perpendicular to tangent gives the correct
             * direction for the right fan (toward +Z center gap).
             * For left fan we flip below via nSign. */
            let nxOpen = tangZ / tangLen;
            let nzOpen = -tangX / tangLen;

            /* Blend normals with flat state */
            let nxOut, nzOut;
            if (blend < 0.01) {
                nxOut = 0;
                nzOut = isRight ? 1 : -1;
            } else {
                const flatNx = 0;
                const flatNz = isRight ? 1 : -1;
                nxOut = flatNx + blend * (nxOpen - flatNx);
                nzOut = flatNz + blend * (nzOpen - flatNz);
                const nLen = Math.sqrt(nxOut * nxOut + nzOut * nzOut) || 1;
                nxOut /= nLen;
                nzOut /= nLen;
            }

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
