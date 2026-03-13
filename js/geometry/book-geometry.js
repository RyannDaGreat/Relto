/**
 * Book geometry with proper parent-child hierarchy.
 *
 * The book is modeled as TWO HALVES hinged at the spine:
 *
 *   bookGroup (the whole book)
 *     ├── spine (deformable curved strip — the ONLY deforming mesh)
 *     ├── backHalf (Group — fixed, no rotation)
 *     │   ├── backCover (Mesh — flat board)
 *     │   └── rightFan (Mesh — spine-attached page fan, materials: [interiorRightMat, paperMat])
 *     ├── leftFan (Mesh — spine-attached page fan, positions computed in bookGroup coords)
 *     └── frontHalf (Group — ROTATES around Y at spine edge)
 *         └── frontCover (Mesh — flat board)
 *
 * When opening:
 *   1. frontHalf.rotation.y = -openAngle (swings front cover)
 *   2. spine geometry is rebuilt to smoothly connect the two halves
 *   3. Both page fans update vertex positions: spine-attached with closed→open blend
 *
 * The spine rebuilds each frame. The page fans update vertex positions in-place.
 * Covers are rigid, parented correctly so they move naturally.
 *
 * Coordinate system (closed, looking from front):
 *   X: spine (x=0) toward fore-edge (+X)
 *   Y: height (bottom to top)
 *   Z: thickness. Back cover at -Z, front cover at +Z.
 */

import * as THREE from 'three';
import {
    BOOK_COVER_THICKNESS,
    BOOK_COVER_OVERHANG,
    PAPER_COLOR, PAPER_ROUGHNESS, PAPER_METALNESS,
    LEATHER_ROUGHNESS, LEATHER_METALNESS,
} from '../constants.js';
import { createPageFanGeometry, updatePageFanPositions } from './page-fan.js';


/* ===== GENERAL UTILITIES ===== */


/**
 * Pure function, general.
 * Linear interpolation.
 *
 * @param {number} a - Start
 * @param {number} b - End
 * @param {number} t - Factor [0, 1]
 * @returns {number}
 *
 * @example
 * // lerp(0, 10, 0.5) → 5
 */
function lerp(a, b, t) {
    return a + (b - a) * t;
}


/**
 * Pure function, general.
 * Seeded PRNG (mulberry32).
 *
 * @param {number} seed - Integer seed
 * @returns {function(): number} Floats in [0, 1)
 *
 * @example
 * // const rng = seededRandom(42); rng() → 0.6011...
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


/* ===== SPINE GEOMETRY ===== */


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
 * @example
 * // hermite(0, 1, 1, 1, 0.5) → 0.5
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
 * @example
 * // hermiteDeriv(0, 1, 1, 1, 0) → 1 (matches start tangent)
 */
function hermiteDeriv(p0, p1, t0, t1, t) {
    const t2 = t * t;
    return (6 * t2 - 6 * t) * p0
         + (3 * t2 - 4 * t + 1) * t0
         + (-6 * t2 + 6 * t) * p1
         + (3 * t2 - 2 * t) * t1;
}


/**
 * Pure function, specific.
 * Creates a spine strip geometry using a Hermite spline that smoothly
 * flattens as the book opens.
 *
 * When closed: the spline approximates a semicircle (bulging toward -X).
 * When fully open (PI): the spline flattens to nearly straight.
 *
 * The tangent at the back hinge points toward -X. The tangent at the front
 * hinge rotates with the front cover, causing the spine to naturally
 * flatten as the book opens wider.
 *
 * Endpoints are always at (0, y, ±spineRadius) — guaranteed.
 *
 * @param {number} spineRadius - Half book thickness when closed
 * @param {number} height - Book height
 * @param {number} thickness - Cover board thickness
 * @param {number} openAngle - 0 = closed, PI = flat open
 * @param {number} [arcSegs=12] - Curve segments
 * @param {number} [heightSegs=4] - Height segments
 * @returns {THREE.BufferGeometry}
 *
 * @example
 * // createSpineGeometry(0.03, 0.28, 0.003, 0) → semicircle spine
 * // createSpineGeometry(0.03, 0.28, 0.003, PI) → nearly flat spine
 */
function createSpineGeometry(spineRadius, height, thickness, openAngle, arcSegs = 12, heightSegs = 4) {
    /* Tangent magnitude scales with cos(openAngle/2):
     * At openAngle=0: m=4r (semicircle approximation).
     * At openAngle=π: m=0 (straight line — spine is flat).
     * This eliminates the S-curve zigzag at wide angles. */
    const m = 4 * spineRadius * Math.cos(openAngle / 2);

    /* Hermite endpoints in the XZ plane (Y is height, handled separately) */
    const p0x = 0, p0z = -spineRadius;
    const p1x = 0, p1z = spineRadius;

    /* Spine bulges toward -X (which becomes +Z world after PI/2 shelf rotation,
     * i.e., toward the camera). Back hinge tangent: -X direction. */
    const t0x = -m, t0z = 0;

    /* Front hinge tangent: when closed, points toward +X. As cover opens
     * by angle α, rotates with the front cover direction.
     * Closed: (+1, 0). Open α: (cos(α), sin(α)). */
    const t1x = Math.cos(openAngle) * m;
    const t1z = Math.sin(openAngle) * m;

    const vertCount = (arcSegs + 1) * (heightSegs + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);

    let vi = 0;
    for (let surface = 0; surface < 2; surface++) {
        const isOuter = surface === 0;
        const nSign = isOuter ? 1 : -1;
        const offset = isOuter ? 0 : -thickness;

        for (let iy = 0; iy <= heightSegs; iy++) {
            const v = iy / heightSegs;
            const y = lerp(-height / 2, height / 2, v);

            for (let ia = 0; ia <= arcSegs; ia++) {
                const u = ia / arcSegs;

                /* Evaluate Hermite curve in XZ */
                const cx = hermite(p0x, p1x, t0x, t1x, u);
                const cz = hermite(p0z, p1z, t0z, t1z, u);

                /* Tangent vector (derivative) for normal calculation */
                const dx = hermiteDeriv(p0x, p1x, t0x, t1x, u);
                const dz = hermiteDeriv(p0z, p1z, t0z, t1z, u);

                /* Normal = perpendicular to tangent in XZ plane.
                 * Spine bulges toward -X; outward normal points toward +X
                 * (away from center of curvature).
                 * Tangent (dx, dz) → outward normal (dz, -dx) — rotated 90° CW.
                 * Normalize it. */
                const nLen = Math.sqrt(dz * dz + dx * dx) || 1;
                const nx = (dz / nLen) * nSign;
                const nz = (-dx / nLen) * nSign;

                /* Offset position along normal for inner surface */
                positions[vi * 3] = cx + nx * offset;
                positions[vi * 3 + 1] = y;
                positions[vi * 3 + 2] = cz + nz * offset;

                normals[vi * 3] = nx;
                normals[vi * 3 + 1] = 0;
                normals[vi * 3 + 2] = nz;

                uvs[vi * 2] = u;
                uvs[vi * 2 + 1] = v;
                vi++;
            }
        }
    }

    const indices = [];
    const ring = arcSegs + 1;
    for (let surface = 0; surface < 2; surface++) {
        const base = surface * ring * (heightSegs + 1);
        for (let iy = 0; iy < heightSegs; iy++) {
            for (let ia = 0; ia < arcSegs; ia++) {
                const a = base + iy * ring + ia;
                const b = a + 1;
                const c = a + ring;
                const d = c + 1;
                if (surface === 0) {
                    indices.push(a, c, b, b, c, d); /* outer: CCW */
                } else {
                    indices.push(a, b, c, b, d, c); /* inner: CW */
                }
            }
        }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    return geom;
}


/* ===== BOOK ASSEMBLY ===== */


/**
 * Command, specific.
 * Builds a complete book with proper parent-child hierarchy.
 *
 * The frontHalf group swings the front cover. Left fan is a direct child of
 * bookGroup — its positions are computed in bookGroup coords each frame.
 * Only the spine strip deforms; page fan vertices are updated in-place.
 *
 * Mutates: creates Three.js scene graph objects.
 *
 * @param {object} config - Book config from books.json
 * @param {THREE.Material|null} coverMaterial - PBR leather material
 * @returns {{ group: THREE.Group, bookHeight: number, bookDepth: number }}
 */
export function buildBook(config, coverMaterial = null) {
    const rng = seededRandom(config.colorIndex * 7919 + 13);

    const BOOK_HEIGHT = 0.28;
    const BOOK_WIDTH = 0.19;
    const BOOK_DEPTH_MIN = 0.040;
    const BOOK_DEPTH_MAX = 0.080;
    const BOOK_HEIGHT_VARIATION = 0.03;
    const BOOK_DEPTH_VARIATION = 0.020;

    const bookHeight = BOOK_HEIGHT + (rng() - 0.5) * BOOK_HEIGHT_VARIATION;
    const bookDepth = BOOK_DEPTH_MIN + rng() * (BOOK_DEPTH_MAX - BOOK_DEPTH_MIN)
                      + (rng() - 0.5) * BOOK_DEPTH_VARIATION;

    const coverWidth = BOOK_WIDTH;
    const pageThickness = bookDepth - BOOK_COVER_THICKNESS * 2;
    const spineRadius = bookDepth / 2;

    /* --- Cover material --- */
    const cMat = coverMaterial || new THREE.MeshStandardMaterial({
        color: 0x8b4513, roughness: LEATHER_ROUGHNESS, metalness: LEATHER_METALNESS,
        side: THREE.DoubleSide,
    });
    cMat.side = THREE.DoubleSide;

    /* --- Spine (the only deforming mesh) --- */
    const spineGeom = createSpineGeometry(spineRadius, bookHeight, BOOK_COVER_THICKNESS, 0);
    const spine = new THREE.Mesh(spineGeom, cMat);
    spine.name = 'spine';
    spine.castShadow = true;

    /* --- Back Half (fixed, no rotation) --- */
    const backHalf = new THREE.Group();
    backHalf.name = 'backHalf';

    /* Back cover: flat board at z = -spineRadius */
    const backCoverGeom = new THREE.BoxGeometry(coverWidth, bookHeight, BOOK_COVER_THICKNESS, 1, 1, 1);
    backCoverGeom.translate(coverWidth / 2, 0, 0);
    const backCover = new THREE.Mesh(backCoverGeom, cMat);
    backCover.name = 'backCover';
    backCover.position.z = -spineRadius + BOOK_COVER_THICKNESS / 2;
    backCover.castShadow = true;
    backCover.receiveShadow = true;
    backHalf.add(backCover);

    /* Page dimensions.
     * Pages extend from x=0 (spine edge) to x=pageWidth.
     * No spine inset — pages attach directly to the spine.
     * Cover overhang only at fore-edge, head, and tail. */
    const pageWidth = coverWidth - BOOK_COVER_OVERHANG;
    const pageHeight = bookHeight - BOOK_COVER_OVERHANG * 2;
    const pageThicknessHalf = pageThickness / 2;

    /* Shared paper material for page fan bulk (material group 1) */
    const paperMat = new THREE.MeshStandardMaterial({
        color: PAPER_COLOR,
        roughness: PAPER_ROUGHNESS,
        metalness: PAPER_METALNESS,
    });

    /* Interior page material fallback */
    const fallbackMat = new THREE.MeshStandardMaterial({
        color: 0xf5efe6, roughness: 0.9, metalness: 0.0,
    });

    /* Right fan: pages attach at spine (x=0), curve toward +Z when open.
     * Page 0 (innermost) at z=0, page N-1 (outermost) at z=-pageThicknessHalf.
     * Material group 0 = interior right texture (page 0 outward face).
     * Material group 1 = cream paper (everything else).
     * curveSign = +1: right fan curves toward +Z (upward from back cover). */
    const rightFanResult = createPageFanGeometry(
        pageWidth, pageHeight,
        0,                      /* flatStartZ: innermost page at z=0 */
        -pageThicknessHalf,     /* flatEndZ: outermost page against back cover */
        +1,                     /* curveSign: right fan */
        spineRadius,
    );
    const rightFan = new THREE.Mesh(
        rightFanResult.geometry,
        [config._rightPageMat || fallbackMat, paperMat],
    );
    rightFan.name = 'rightFan';
    rightFan.castShadow = true;
    backHalf.add(rightFan);

    /* --- Front Half (rotates around spine hinge) --- */
    /* The pivot is positioned at the spine edge: x=0, z=+spineRadius.
     * When rotation.y = 0, the front half is closed (matching +Z side).
     * When rotation.y = -PI, the front half is fully open (swung to -Z side). */
    const frontHalf = new THREE.Group();
    frontHalf.name = 'frontHalf';
    frontHalf.position.set(0, 0, spineRadius);

    /* Front cover: flat board.
     * In the frontHalf local space, the cover starts at the pivot (z=0)
     * and extends inward (toward -Z, which is toward the page block). */
    const frontCoverGeom = new THREE.BoxGeometry(coverWidth, bookHeight, BOOK_COVER_THICKNESS, 1, 1, 1);
    frontCoverGeom.translate(coverWidth / 2, 0, 0);
    const frontCover = new THREE.Mesh(frontCoverGeom, cMat);
    frontCover.name = 'frontCover';
    frontCover.position.z = -BOOK_COVER_THICKNESS / 2;
    frontCover.castShadow = true;
    frontCover.receiveShadow = true;
    frontHalf.add(frontCover);

    /* Left fan: direct child of bookGroup (NOT frontHalf).
     * Positions computed in bookGroup coords by updatePageFanPositions().
     * Flat state tracks frontHalf rotation via openAngle rotation transform.
     * flatStartZ/flatEndZ: where pages sit when closed, in bookGroup coords. */
    const leftFanResult = createPageFanGeometry(
        pageWidth, pageHeight,
        spineRadius - BOOK_COVER_THICKNESS,                     /* flatStartZ: innermost (bookGroup coords) */
        spineRadius - BOOK_COVER_THICKNESS - pageThicknessHalf, /* flatEndZ: outermost (bookGroup coords) */
        -1,                                                     /* curveSign: left fan */
        spineRadius,
    );
    const leftFan = new THREE.Mesh(
        leftFanResult.geometry,
        [config._leftPageMat || fallbackMat, paperMat],
    );
    leftFan.name = 'leftFan';
    leftFan.castShadow = true;

    /* --- Assemble --- */
    const group = new THREE.Group();
    group.name = `book_${config.id}`;
    group.add(spine);
    group.add(backHalf);
    group.add(leftFan);
    group.add(frontHalf);

    group.userData = {
        config,
        bookHeight,
        bookDepth,
        spineRadius,
        spine,
        backHalf,
        frontHalf,
        backCover,
        frontCover,
        rightFan,
        leftFan,
        rightFanConfig: rightFanResult.config,
        leftFanConfig: leftFanResult.config,
        restPosition: null,
        restRotation: null,
    };

    return { group, bookHeight, bookDepth };
}


/**
 * Command, specific.
 * Sets the book to a given open angle by rotating the front half,
 * rebuilding the spine curve, and updating page fan positions.
 *
 * This is the ONLY function needed for the open/close animation.
 * The parent-child hierarchy handles everything else.
 *
 * Mutates: frontHalf rotation, spine geometry, page fan vertex positions.
 *
 * @param {THREE.Group} bookGroup - Book group from buildBook()
 * @param {number} openAngle - 0 = closed, PI = fully open flat
 */
export function setBookOpenAngle(bookGroup, openAngle) {
    const ud = bookGroup.userData;

    /* 1. Rotate front cover (leftFan positions handled by updatePageFanPositions) */
    ud.frontHalf.rotation.y = -openAngle;

    /* 2. Rebuild spine to smoothly connect the two halves */
    const newGeom = createSpineGeometry(
        ud.spineRadius, ud.bookHeight, BOOK_COVER_THICKNESS, openAngle,
    );
    ud.spine.geometry.dispose();
    ud.spine.geometry = newGeom;

    /* 3. Update page fan curves — pages go from flat (closed) to wing-shaped (open) */
    updatePageFanPositions(ud.rightFan.geometry, openAngle, ud.rightFanConfig);
    updatePageFanPositions(ud.leftFan.geometry, openAngle, ud.leftFanConfig);
}
