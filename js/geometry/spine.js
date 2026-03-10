/**
 * Book spine geometry generator.
 * Creates a curved spine strip with morph targets for open/closed states.
 * The spine is the most complex piece — it deforms from a smooth half-cylinder
 * (closed) to a V-shape (open) as the book opens.
 */

import * as THREE from 'three';


/**
 * Pure function, general.
 * Linearly interpolates between two values.
 *
 * @param {number} a - Start value
 * @param {number} b - End value
 * @param {number} t - Interpolation factor 0..1
 * @returns {number}
 *
 * @example
 * // lerp(0, 10, 0.5) → 5
 * // lerp(0, 10, 0.25) → 2.5
 */
function lerp(a, b, t) {
    return a + (b - a) * t;
}


/**
 * Pure function, specific.
 * Creates a spine geometry as a subdivided curved strip with morph targets.
 *
 * The spine connects the front cover's spine edge to the back cover's spine edge.
 * In the closed state, it forms a smooth half-cylinder. In the open state,
 * it forms a V-shape with a gap underneath.
 *
 * The geometry lies along the Y axis (height), curves in the X-Z plane.
 * Y goes from -height/2 to +height/2.
 * In closed state: arc from back cover edge to front cover edge.
 *
 * @param {number} bookDepth - Total book depth (thickness when closed)
 * @param {number} height - Spine height (= book height, no overhang)
 * @param {number} curveSegments - Segments along the curve (≥8 for smoothness)
 * @param {number} heightSegments - Segments along the height (≥2)
 * @param {number} openAngle - Target opening angle in radians (e.g., 155° = 2.705 rad)
 * @returns {THREE.BufferGeometry} Geometry with morph target for open state
 *
 * @example
 * // createSpineGeometry(0.04, 0.24, 12, 4, Math.PI * 0.86)
 */
export function createSpineGeometry(
    bookDepth,
    height,
    curveSegments = 12,
    heightSegments = 4,
    openAngle = Math.PI * 0.86,
) {
    const radius = bookDepth / 2;
    const vertCount = (curveSegments + 1) * (heightSegments + 1);

    /* Positions for closed state (half-cylinder) */
    const closedPositions = new Float32Array(vertCount * 3);
    /* Positions for open state (V-shape) */
    const openPositions = new Float32Array(vertCount * 3);
    /* UVs */
    const uvs = new Float32Array(vertCount * 2);

    const DROP_DISTANCE = 0.005;

    for (let iy = 0; iy <= heightSegments; iy++) {
        const v = iy / heightSegments;
        const y = lerp(-height / 2, height / 2, v);

        for (let ix = 0; ix <= curveSegments; ix++) {
            const u = ix / curveSegments;
            const idx = (iy * (curveSegments + 1) + ix);

            /* --- Closed state: half-cylinder arc --- */
            /* Arc goes from angle π/2 (back, +Z) to -π/2 (front, -Z) */
            /* Actually we want: back cover at z = -bookDepth/2, front at z = +bookDepth/2 */
            /* The spine center is at x=0 (spine edge of covers) */
            const angle = lerp(Math.PI / 2, -Math.PI / 2, u);
            const cx = -radius * Math.cos(angle);
            const cz = radius * Math.sin(angle);

            closedPositions[idx * 3 + 0] = cx;
            closedPositions[idx * 3 + 1] = y;
            closedPositions[idx * 3 + 2] = cz;

            /* --- Open state: V-shape --- */
            /* Two flat wings meeting at the bottom center */
            /* Back wing: u from 0 to 0.5 goes from back cover hinge to bottom */
            /* Front wing: u from 0.5 to 1 goes from bottom to front cover hinge */
            const halfAngle = openAngle / 2;
            let ox, oz;

            if (u <= 0.5) {
                /* Back wing */
                const t = u * 2;
                const wingAngle = Math.PI / 2 - halfAngle;
                ox = -lerp(0, radius * Math.PI / 2 * Math.cos(wingAngle), t);
                oz = lerp(-bookDepth / 2, 0, t);
            } else {
                /* Front wing */
                const t = (u - 0.5) * 2;
                const wingAngle = Math.PI / 2 - halfAngle;
                ox = -lerp(radius * Math.PI / 2 * Math.cos(wingAngle), 0, t);
                oz = lerp(0, bookDepth / 2, t);
            }
            /* Drop the center of the V down */
            const centerProximity = 1 - Math.abs(u - 0.5) * 2;
            const drop = centerProximity * DROP_DISTANCE;

            openPositions[idx * 3 + 0] = ox - drop;
            openPositions[idx * 3 + 1] = y;
            openPositions[idx * 3 + 2] = oz;

            /* UVs */
            uvs[idx * 2 + 0] = u;
            uvs[idx * 2 + 1] = v;
        }
    }

    /* Build index buffer (triangle strip grid) */
    const indices = [];
    for (let iy = 0; iy < heightSegments; iy++) {
        for (let ix = 0; ix < curveSegments; ix++) {
            const a = iy * (curveSegments + 1) + ix;
            const b = a + 1;
            const c = a + (curveSegments + 1);
            const d = c + 1;

            indices.push(a, c, b);
            indices.push(b, c, d);
        }
    }

    /* Assemble geometry */
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(closedPositions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);

    /* Morph target: open state */
    geometry.morphAttributes.position = [
        new THREE.BufferAttribute(openPositions, 3),
    ];

    /* Set morph targets metadata */
    geometry.morphTargetsRelative = false;

    geometry.computeVertexNormals();
    return geometry;
}
