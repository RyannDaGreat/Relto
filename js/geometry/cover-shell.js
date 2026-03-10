/**
 * Unified book cover shell geometry.
 *
 * Creates a single continuous BufferGeometry representing the entire
 * book cover: back board → French groove → spine curve → French groove → front board.
 * This is how real books work — one piece of leather wraps the whole exterior.
 *
 * The geometry is a thick strip with a U-shaped cross-section profile,
 * extruded along the Y (height) axis. Morph targets allow the shell
 * to deform from closed (U-shape) to open (flat/V spine).
 *
 * Coordinate system:
 *   - X: cover width direction (fore-edge to spine)
 *   - Y: height (bottom to top of book)
 *   - Z: thickness direction (back cover at -Z, front cover at +Z)
 *   - The spine center is at approximately x=0
 *   - Back cover extends toward +X, front cover extends toward +X (mirrored via the U-curve)
 *
 * Actually, to keep the pivot at the spine for animation:
 *   - Spine center at x=0, z=0
 *   - Back cover extends in -Z direction
 *   - Front cover extends in +Z direction
 *   - The cross-section curve goes: back cover (-Z) → spine (-X) → front cover (+Z)
 */

import * as THREE from 'three';
import {
    BOOK_COVER_THICKNESS, BOOK_BEVEL_RADIUS, BOOK_BEVEL_SEGMENTS,
} from '../constants.js';


/**
 * Pure function, general.
 * Linearly interpolates between two values.
 *
 * @param {number} a - Start
 * @param {number} b - End
 * @param {number} t - Factor 0..1
 * @returns {number}
 *
 * @example
 * // lerp(0, 10, 0.5) → 5
 */
function lerp(a, b, t) {
    return a + (b - a) * t;
}


/**
 * Pure function, specific.
 * Generates the cross-section profile points for the cover shell in the closed state.
 *
 * The profile traces (in the X-Z plane):
 *   Back cover flat (with bevel at fore-edge) →
 *   French groove (small dip) →
 *   Spine curve (half-circle) →
 *   French groove (small dip) →
 *   Front cover flat (with bevel at fore-edge)
 *
 * @param {number} coverWidth - Width of each cover board (spine to fore-edge)
 * @param {number} bookDepth - Total book thickness (back cover exterior to front cover exterior)
 * @param {number} boardThickness - Thickness of the cover material + board
 * @param {number} grooveWidth - French groove width
 * @param {number} grooveDepth - French groove depth (how much it dips inward)
 * @param {number} spineSegments - Number of segments for the spine curve
 * @param {number} coverSegments - Number of segments per cover flat section
 * @param {number} bevelRadius - Bevel radius on fore-edges
 * @param {number} bevelSegs - Bevel segments
 * @returns {{ outer: Array<{x:number, z:number}>, inner: Array<{x:number, z:number}>, uvU: number[] }}
 *   outer = exterior surface points, inner = interior surface points, uvU = U coordinates
 *
 * @example
 * // generateClosedProfile(0.17, 0.04, 0.004, 0.003, 0.001, 8, 4, 0.001, 2)
 */
function generateClosedProfile(
    coverWidth,
    bookDepth,
    boardThickness,
    grooveWidth,
    grooveDepth,
    spineSegments,
    coverSegments,
    bevelRadius,
    bevelSegs,
) {
    const outer = [];
    const inner = [];
    const uvU = [];

    const spineRadius = bookDepth / 2;
    let uAccum = 0;

    /**
     * Pure function, general.
     * Adds a point to both outer and inner profiles.
     */
    function addPoint(ox, oz, ix, iz) {
        const prevOuter = outer.length > 0 ? outer[outer.length - 1] : null;
        if (prevOuter) {
            const dx = ox - prevOuter.x;
            const dz = oz - prevOuter.z;
            uAccum += Math.sqrt(dx * dx + dz * dz);
        }
        outer.push({ x: ox, z: oz });
        inner.push({ x: ix, z: iz });
        uvU.push(uAccum);
    }

    /* --- Back cover: fore-edge bevel + flat section --- */

    /* Start at back cover fore-edge (far from spine, at -Z side) */
    const backForeEdgeZ = -bookDepth / 2;

    /* Bevel on back cover fore-edge */
    for (let i = 0; i <= bevelSegs; i++) {
        const t = i / bevelSegs;
        const angle = Math.PI / 2 * t;
        const bx = coverWidth + bevelRadius * (1 - Math.cos(angle));
        const bz = backForeEdgeZ - bevelRadius + bevelRadius * Math.sin(angle);
        const ibz = bz + boardThickness;
        addPoint(bx, bz, bx, ibz);
    }

    /* Flat section of back cover (from fore-edge toward spine) */
    for (let i = 1; i <= coverSegments; i++) {
        const t = i / coverSegments;
        const x = lerp(coverWidth, grooveWidth, t);
        addPoint(x, backForeEdgeZ, x, backForeEdgeZ + boardThickness);
    }

    /* --- French groove (back side) --- */
    /* Small dip inward at the joint between cover board and spine */
    addPoint(grooveWidth / 2, backForeEdgeZ + grooveDepth,
             grooveWidth / 2, backForeEdgeZ + boardThickness);

    /* --- Spine curve --- */
    /* Half-circle from back cover edge to front cover edge */
    for (let i = 0; i <= spineSegments; i++) {
        const t = i / spineSegments;
        const angle = Math.PI / 2 + Math.PI * t;
        const ox = spineRadius * Math.cos(angle);
        const oz = spineRadius * Math.sin(angle);
        const ix = (spineRadius - boardThickness) * Math.cos(angle);
        const iz = (spineRadius - boardThickness) * Math.sin(angle);
        addPoint(ox, oz, ix, iz);
    }

    /* --- French groove (front side) --- */
    const frontForeEdgeZ = bookDepth / 2;
    addPoint(grooveWidth / 2, frontForeEdgeZ - grooveDepth,
             grooveWidth / 2, frontForeEdgeZ - boardThickness);

    /* Flat section of front cover (from spine toward fore-edge) */
    for (let i = 0; i <= coverSegments; i++) {
        const t = i / (coverSegments + 1);
        const x = lerp(grooveWidth, coverWidth, t);
        addPoint(x, frontForeEdgeZ, x, frontForeEdgeZ - boardThickness);
    }

    /* Bevel on front cover fore-edge */
    for (let i = 0; i <= bevelSegs; i++) {
        const t = i / bevelSegs;
        const angle = Math.PI / 2 * (1 - t);
        const bx = coverWidth + bevelRadius * (1 - Math.cos(angle));
        const bz = frontForeEdgeZ + bevelRadius - bevelRadius * Math.sin(angle);
        const ibz = bz - boardThickness;
        addPoint(bx, bz, bx, ibz);
    }

    /* Normalize UV U to 0..1 */
    const maxU = uAccum;
    for (let i = 0; i < uvU.length; i++) {
        uvU[i] /= maxU;
    }

    return { outer, inner, uvU };
}


/**
 * Pure function, specific.
 * Generates the cross-section profile for the OPEN state.
 * The back cover stays put, the spine flattens/inverts to a V,
 * and the front cover swings open by the given angle.
 *
 * @param {number} coverWidth - Width of each cover board
 * @param {number} bookDepth - Book thickness when closed
 * @param {number} boardThickness - Cover board+material thickness
 * @param {number} openAngle - Opening angle in radians (e.g., 2.7 for ~155°)
 * @param {number} grooveWidth - French groove width
 * @param {number} spineSegments - Segments on spine curve
 * @param {number} coverSegments - Segments per cover flat
 * @param {number} bevelRadius - Bevel radius
 * @param {number} bevelSegs - Bevel segments
 * @returns {{ outer: Array<{x:number, z:number}>, inner: Array<{x:number, z:number}> }}
 *
 * @example
 * // generateOpenProfile(0.17, 0.04, 0.004, Math.PI*0.86, 0.003, 8, 4, 0.001, 2)
 */
function generateOpenProfile(
    coverWidth,
    bookDepth,
    boardThickness,
    openAngle,
    grooveWidth,
    spineSegments,
    coverSegments,
    bevelRadius,
    bevelSegs,
) {
    const outer = [];
    const inner = [];

    const spineRadius = bookDepth / 2;
    const spineDrop = 0.005;

    /* Back cover stays in place (same as closed) */
    const backForeEdgeZ = -bookDepth / 2;

    for (let i = 0; i <= bevelSegs; i++) {
        const t = i / bevelSegs;
        const angle = Math.PI / 2 * t;
        const bx = coverWidth + bevelRadius * (1 - Math.cos(angle));
        const bz = backForeEdgeZ - bevelRadius + bevelRadius * Math.sin(angle);
        outer.push({ x: bx, z: bz });
        inner.push({ x: bx, z: bz + boardThickness });
    }

    for (let i = 1; i <= coverSegments; i++) {
        const t = i / coverSegments;
        const x = lerp(coverWidth, grooveWidth, t);
        outer.push({ x, z: backForeEdgeZ });
        inner.push({ x, z: backForeEdgeZ + boardThickness });
    }

    /* Back groove — slightly open */
    outer.push({ x: grooveWidth / 2, z: backForeEdgeZ + boardThickness * 0.5 });
    inner.push({ x: grooveWidth / 2, z: backForeEdgeZ + boardThickness });

    /* Spine — flattened V shape dropping down */
    for (let i = 0; i <= spineSegments; i++) {
        const t = i / spineSegments;
        /* V shape: two flat wings meeting at the bottom */
        let x, z;
        const halfPoint = 0.5;
        if (t <= halfPoint) {
            /* Back wing: from back cover to bottom of V */
            const lt = t / halfPoint;
            x = lerp(0, -spineDrop, lt);
            z = lerp(backForeEdgeZ + boardThickness, 0, lt);
        } else {
            /* Front wing: from bottom of V to front cover position */
            const lt = (t - halfPoint) / (1 - halfPoint);
            /* Front cover has swung open by openAngle */
            const frontZ = Math.cos(openAngle) * bookDepth / 2;
            const frontX = -Math.sin(openAngle) * bookDepth / 2;
            x = lerp(-spineDrop, frontX * 0.3, lt);
            z = lerp(0, frontZ, lt);
        }
        outer.push({ x, z });
        inner.push({ x: x + boardThickness * 0.5, z });
    }

    /* Front groove — open position */
    const frontCoverAngle = openAngle;
    const frontBaseZ = Math.cos(frontCoverAngle) * bookDepth / 2;
    const frontBaseX = -Math.sin(frontCoverAngle) * bookDepth / 2;

    outer.push({ x: frontBaseX + grooveWidth * 0.3, z: frontBaseZ });
    inner.push({ x: frontBaseX + grooveWidth * 0.3, z: frontBaseZ });

    /* Front cover flat — rotated by openAngle */
    const cosA = Math.cos(frontCoverAngle + Math.PI / 2);
    const sinA = Math.sin(frontCoverAngle + Math.PI / 2);

    for (let i = 0; i <= coverSegments; i++) {
        const t = i / (coverSegments + 1);
        const dist = lerp(grooveWidth, coverWidth, t);
        const ox = frontBaseX + dist * cosA;
        const oz = frontBaseZ + dist * sinA;
        outer.push({ x: ox, z: oz });
        inner.push({ x: ox + boardThickness * sinA, z: oz - boardThickness * cosA });
    }

    /* Front bevel */
    for (let i = 0; i <= bevelSegs; i++) {
        const t = i / bevelSegs;
        const dist = coverWidth + bevelRadius * t;
        const ox = frontBaseX + dist * cosA;
        const oz = frontBaseZ + dist * sinA;
        outer.push({ x: ox, z: oz });
        inner.push({ x: ox + boardThickness * sinA, z: oz - boardThickness * cosA });
    }

    return { outer, inner };
}


/**
 * Pure function, specific.
 * Creates the unified cover shell geometry with morph targets.
 *
 * The geometry is a thick shell: exterior surface + interior surface + edge caps.
 * Profile is extruded along Y from -height/2 to +height/2.
 *
 * @param {number} coverWidth - Width of each cover board (spine to fore-edge)
 * @param {number} bookHeight - Book height
 * @param {number} bookDepth - Book thickness when closed
 * @param {number} openAngle - Target open angle (radians, ~2.7 for 155°)
 * @param {object} [opts] - Optional overrides
 * @param {number} [opts.boardThickness=BOOK_COVER_THICKNESS] - Board+material thickness
 * @param {number} [opts.grooveWidth=0.003] - French groove width
 * @param {number} [opts.grooveDepth=0.001] - French groove depth
 * @param {number} [opts.spineSegments=10] - Spine curve segments
 * @param {number} [opts.coverSegments=3] - Cover flat segments
 * @param {number} [opts.heightSegments=4] - Extrusion segments along height
 * @param {number} [opts.bevelRadius=BOOK_BEVEL_RADIUS] - Bevel on fore-edges
 * @param {number} [opts.bevelSegs=BOOK_BEVEL_SEGMENTS] - Bevel segments
 * @returns {THREE.BufferGeometry} Geometry with 1 morph target (open state)
 *
 * @example
 * // createCoverShellGeometry(0.17, 0.24, 0.04, Math.PI * 0.86)
 */
export function createCoverShellGeometry(
    coverWidth,
    bookHeight,
    bookDepth,
    openAngle,
    opts = {},
) {
    const boardThickness = opts.boardThickness ?? BOOK_COVER_THICKNESS;
    const grooveWidth = opts.grooveWidth ?? 0.003;
    const grooveDepth = opts.grooveDepth ?? 0.001;
    const spineSegments = opts.spineSegments ?? 10;
    const coverSegments = opts.coverSegments ?? 3;
    const heightSegments = opts.heightSegments ?? 4;
    const bevelRadius = opts.bevelRadius ?? BOOK_BEVEL_RADIUS;
    const bevelSegs = opts.bevelSegs ?? BOOK_BEVEL_SEGMENTS;

    /* Generate profiles */
    const closed = generateClosedProfile(
        coverWidth, bookDepth, boardThickness,
        grooveWidth, grooveDepth,
        spineSegments, coverSegments, bevelRadius, bevelSegs,
    );

    const open = generateOpenProfile(
        coverWidth, bookDepth, boardThickness, openAngle,
        grooveWidth, spineSegments, coverSegments, bevelRadius, bevelSegs,
    );

    const profileCount = closed.outer.length;
    const ringVerts = profileCount * 2; /* outer + inner */
    const totalVerts = ringVerts * (heightSegments + 1);

    /* Build vertex arrays */
    const positions = new Float32Array(totalVerts * 3);
    const morphPositions = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);

    for (let iy = 0; iy <= heightSegments; iy++) {
        const v = iy / heightSegments;
        const y = lerp(-bookHeight / 2, bookHeight / 2, v);

        for (let ip = 0; ip < profileCount; ip++) {
            /* Outer surface vertex */
            const outerIdx = iy * ringVerts + ip;
            positions[outerIdx * 3 + 0] = closed.outer[ip].x;
            positions[outerIdx * 3 + 1] = y;
            positions[outerIdx * 3 + 2] = closed.outer[ip].z;

            morphPositions[outerIdx * 3 + 0] = open.outer[ip].x;
            morphPositions[outerIdx * 3 + 1] = y;
            morphPositions[outerIdx * 3 + 2] = open.outer[ip].z;

            uvs[outerIdx * 2 + 0] = closed.uvU[ip];
            uvs[outerIdx * 2 + 1] = v;

            /* Inner surface vertex */
            const innerIdx = iy * ringVerts + profileCount + ip;
            positions[innerIdx * 3 + 0] = closed.inner[ip].x;
            positions[innerIdx * 3 + 1] = y;
            positions[innerIdx * 3 + 2] = closed.inner[ip].z;

            morphPositions[innerIdx * 3 + 0] = open.inner[ip].x;
            morphPositions[innerIdx * 3 + 1] = y;
            morphPositions[innerIdx * 3 + 2] = open.inner[ip].z;

            uvs[innerIdx * 2 + 0] = closed.uvU[ip];
            uvs[innerIdx * 2 + 1] = v;
        }
    }

    /* Build index buffer */
    const indices = [];

    for (let iy = 0; iy < heightSegments; iy++) {
        /* Outer surface triangles */
        for (let ip = 0; ip < profileCount - 1; ip++) {
            const a = iy * ringVerts + ip;
            const b = a + 1;
            const c = (iy + 1) * ringVerts + ip;
            const d = c + 1;
            indices.push(a, c, b);
            indices.push(b, c, d);
        }

        /* Inner surface triangles (reversed winding for inward normals) */
        for (let ip = 0; ip < profileCount - 1; ip++) {
            const a = iy * ringVerts + profileCount + ip;
            const b = a + 1;
            const c = (iy + 1) * ringVerts + profileCount + ip;
            const d = c + 1;
            indices.push(a, b, c);
            indices.push(b, d, c);
        }

        /* Edge caps: connect outer to inner at start and end of profile */
        /* Back fore-edge cap */
        {
            const o0 = iy * ringVerts;
            const i0 = iy * ringVerts + profileCount;
            const o1 = (iy + 1) * ringVerts;
            const i1 = (iy + 1) * ringVerts + profileCount;
            indices.push(o0, i0, o1);
            indices.push(i0, i1, o1);
        }
        /* Front fore-edge cap */
        {
            const last = profileCount - 1;
            const o0 = iy * ringVerts + last;
            const i0 = iy * ringVerts + profileCount + last;
            const o1 = (iy + 1) * ringVerts + last;
            const i1 = (iy + 1) * ringVerts + profileCount + last;
            indices.push(o0, o1, i0);
            indices.push(i0, o1, i1);
        }
    }

    /* Top and bottom caps (connect outer ring to inner ring at y extremes) */
    for (const iy of [0, heightSegments]) {
        for (let ip = 0; ip < profileCount - 1; ip++) {
            const o = iy * ringVerts + ip;
            const oNext = o + 1;
            const i = iy * ringVerts + profileCount + ip;
            const iNext = i + 1;
            if (iy === 0) {
                /* Bottom cap — normals point down */
                indices.push(o, oNext, i);
                indices.push(oNext, iNext, i);
            } else {
                /* Top cap — normals point up */
                indices.push(o, i, oNext);
                indices.push(oNext, i, iNext);
            }
        }
    }

    /* Assemble geometry */
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);

    /* Morph target */
    geometry.morphAttributes.position = [
        new THREE.BufferAttribute(morphPositions, 3),
    ];
    geometry.morphTargetsRelative = false;

    geometry.computeVertexNormals();
    return geometry;
}
