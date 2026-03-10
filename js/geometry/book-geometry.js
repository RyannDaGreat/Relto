/**
 * Book geometry with proper parent-child hierarchy.
 *
 * The book is modeled as TWO HALVES hinged at the spine:
 *
 *   bookGroup (the whole book)
 *     ├── spine (deformable curved strip — the ONLY deforming mesh)
 *     ├── backHalf (Group — fixed, no rotation)
 *     │   ├── backCover (Mesh — flat board)
 *     │   ├── rightPages (Mesh — rigid page block)
 *     │   └── interiorRight (Mesh — flat page plane, hidden when closed)
 *     └── frontHalf (Group — ROTATES around Y at spine edge)
 *         ├── frontCover (Mesh — flat board)
 *         ├── leftPages (Mesh — rigid page block)
 *         └── interiorLeft (Mesh — flat page plane, hidden when closed)
 *
 * When opening:
 *   1. frontHalf.rotation.y = -openAngle (swings cover + pages + interior together)
 *   2. spine geometry is rebuilt to smoothly connect the two halves
 *   3. That's it. No vertex deformation on covers or pages.
 *
 * The spine is the only mesh that deforms. Everything else is rigid,
 * parented correctly so it moves naturally.
 *
 * Coordinate system (closed, looking from front):
 *   X: spine (x=0) toward fore-edge (+X)
 *   Y: height (bottom to top)
 *   Z: thickness. Back cover at -Z, front cover at +Z.
 */

import * as THREE from 'three';
import {
    BOOK_COVER_THICKNESS, BOOK_PAGE_INSET,
    BOOK_COVER_OVERHANG, PAGE_LINE_COUNT,
    PAPER_ROUGHNESS, PAPER_METALNESS,
    LEATHER_ROUGHNESS, LEATHER_METALNESS,
} from '../constants.js';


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
    /* Tangent magnitude: 4*r gives best semicircle approximation for a single
     * Hermite segment spanning the full half-circle. */
    const m = 4 * spineRadius;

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


/* ===== PAGE EDGE NORMAL MAP ===== */


/**
 * Near-pure function, specific. (Creates canvas)
 * Normal map showing horizontal page line ridges for edge faces only.
 *
 * @param {number} [width=256]
 * @param {number} [height=512]
 * @param {number} [lineCount=PAGE_LINE_COUNT]
 * @returns {HTMLCanvasElement}
 *
 * @example
 * // createPageEdgeNormalMap() → canvas with horizontal ridges
 */
function createPageEdgeNormalMap(width = 256, height = 512, lineCount = PAGE_LINE_COUNT) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgb(128, 128, 255)';
    ctx.fillRect(0, 0, width, height);

    const spacing = height / lineCount;
    const STRENGTH = 30;

    for (let i = 0; i < lineCount; i++) {
        const y = Math.floor(i * spacing);
        const h = Math.max(1, Math.floor(spacing * 0.3));
        ctx.fillStyle = `rgb(128, ${128 + STRENGTH}, 255)`;
        ctx.fillRect(0, y, width, Math.ceil(h / 2));
        ctx.fillStyle = `rgb(128, ${128 - STRENGTH}, 255)`;
        ctx.fillRect(0, y + Math.ceil(h / 2), width, Math.floor(h / 2));
    }
    return canvas;
}


/* ===== PAGE BLOCK MATERIALS ===== */


/** @type {THREE.Material[]|null} Cached multi-material array for page blocks */
let _pageMultiMat = null;

/**
 * Query, specific.
 * Returns the shared multi-material for page blocks.
 * Smooth cream on face surfaces (groups 4,5), page line ridges on edges (groups 0,2,3).
 *
 * @returns {THREE.Material[]}
 */
function getPageMultiMaterial() {
    if (_pageMultiMat) return _pageMultiMat;

    const edgeNormalTex = new THREE.CanvasTexture(createPageEdgeNormalMap());
    edgeNormalTex.wrapS = THREE.RepeatWrapping;
    edgeNormalTex.wrapT = THREE.RepeatWrapping;

    const faceMat = new THREE.MeshStandardMaterial({
        color: 0xf5efe6,
        roughness: PAPER_ROUGHNESS,
        metalness: PAPER_METALNESS,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
        color: 0xf5efe6,
        roughness: PAPER_ROUGHNESS,
        metalness: PAPER_METALNESS,
        normalMap: edgeNormalTex,
        normalScale: new THREE.Vector2(0.5, 0.5),
    });

    /* BoxGeometry groups: 0=+X, 1=-X, 2=+Y, 3=-Y, 4=+Z, 5=-Z */
    _pageMultiMat = [
        edgeMat,  /* 0: +X fore-edge — page lines */
        faceMat,  /* 1: -X spine edge — smooth */
        edgeMat,  /* 2: +Y top — page lines */
        edgeMat,  /* 3: -Y bottom — page lines */
        faceMat,  /* 4: +Z front face — smooth cream */
        faceMat,  /* 5: -Z back face — smooth cream */
    ];
    return _pageMultiMat;
}


/* ===== BOOK ASSEMBLY ===== */


/**
 * Command, specific.
 * Builds a complete book with proper parent-child hierarchy.
 *
 * The frontHalf group is the "armature" — rotating it swings the front cover,
 * left page block, and left interior page all together. Nothing deforms
 * except the spine strip.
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

    /* Right page block: rigid, sits against back cover */
    const pageWidth = coverWidth - BOOK_COVER_OVERHANG - BOOK_PAGE_INSET;
    const pageHeight = bookHeight - BOOK_COVER_OVERHANG * 2;
    const rightGeom = new THREE.BoxGeometry(pageWidth, pageHeight, pageThickness / 2, 1, PAGE_LINE_COUNT, 1);
    rightGeom.translate(BOOK_PAGE_INSET + pageWidth / 2, 0, 0);
    const rightPages = new THREE.Mesh(rightGeom, getPageMultiMaterial());
    rightPages.name = 'rightPages';
    rightPages.position.z = -pageThickness / 4;
    rightPages.castShadow = true;
    backHalf.add(rightPages);

    /* Interior pages (visible when open).
     * Both are in backHalf so they always face the camera (+Z).
     * Right page: at positive X (over the right page block) — linking panel.
     * Left page: at negative X (revealed when frontHalf swings away) — D'ni text. */
    const intW = BOOK_WIDTH * 0.88;
    const intH = bookHeight * 0.88;
    const fallbackMat = new THREE.MeshStandardMaterial({
        color: 0xf5efe6, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide,
    });

    const interiorRight = new THREE.Mesh(
        new THREE.PlaneGeometry(intW, intH),
        config._rightPageMat || fallbackMat,
    );
    interiorRight.name = 'interiorRight';
    interiorRight.visible = false;
    interiorRight.position.set(BOOK_PAGE_INSET + intW / 2, 0, 0.001);
    backHalf.add(interiorRight);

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

    /* Left page block: rigid, sits against front cover */
    const leftGeom = new THREE.BoxGeometry(pageWidth, pageHeight, pageThickness / 2, 1, PAGE_LINE_COUNT, 1);
    leftGeom.translate(BOOK_PAGE_INSET + pageWidth / 2, 0, 0);
    const leftPages = new THREE.Mesh(leftGeom, getPageMultiMaterial());
    leftPages.name = 'leftPages';
    /* In frontHalf local: sits at z = -(BOOK_COVER_THICKNESS + pageThickness/4) from pivot */
    leftPages.position.z = -BOOK_COVER_THICKNESS - pageThickness / 4;
    leftPages.castShadow = true;
    frontHalf.add(leftPages);

    /* Interior left page: positioned at NEGATIVE X (left of spine).
     * When the frontHalf swings open, this area is revealed to the viewer.
     * Stays in backHalf so it always faces the camera. */
    const interiorLeft = new THREE.Mesh(
        new THREE.PlaneGeometry(intW, intH),
        config._leftPageMat || fallbackMat,
    );
    interiorLeft.name = 'interiorLeft';
    interiorLeft.visible = false;
    interiorLeft.position.set(-(BOOK_PAGE_INSET + intW / 2), 0, 0.003);
    backHalf.add(interiorLeft);

    /* --- Assemble --- */
    const group = new THREE.Group();
    group.name = `book_${config.id}`;
    group.add(spine);
    group.add(backHalf);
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
        rightPages,
        leftPages,
        interiorRight,
        interiorLeft,
        restPosition: null,
        restRotation: null,
    };

    return { group, bookHeight, bookDepth };
}


/**
 * Command, specific.
 * Sets the book to a given open angle by rotating the front half
 * and rebuilding the spine curve.
 *
 * This is the ONLY function needed for the open/close animation.
 * The parent-child hierarchy handles everything else.
 *
 * Mutates: frontHalf rotation, spine geometry, interior visibility.
 *
 * @param {THREE.Group} bookGroup - Book group from buildBook()
 * @param {number} openAngle - 0 = closed, PI = fully open flat
 */
export function setBookOpenAngle(bookGroup, openAngle) {
    const ud = bookGroup.userData;

    /* 1. Rotate front half (cover + pages + interior all move together) */
    ud.frontHalf.rotation.y = -openAngle;

    /* 2. Rebuild spine to smoothly connect the two halves */
    const newGeom = createSpineGeometry(
        ud.spineRadius, ud.bookHeight, BOOK_COVER_THICKNESS, openAngle,
    );
    ud.spine.geometry.dispose();
    ud.spine.geometry = newGeom;

    /* 3. Show/hide interior pages */
    const show = openAngle > 0.3;
    ud.interiorRight.visible = show;
    ud.interiorLeft.visible = show;
}
