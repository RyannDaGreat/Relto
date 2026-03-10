/**
 * Realistic book geometry with proper opening mechanics.
 *
 * The key insight: pages, covers, and spine all share the spine edge.
 * When the spine curves, everything attached to it curves too — no clipping.
 *
 * Architecture:
 *   - The spine is a circular arc in the X-Z plane, extruded along Y
 *   - Covers are flat boards attached to the ends of the spine arc
 *   - Pages are deformable sheets: the spine-edge vertices follow the
 *     spine curve, the fore-edge vertices stay flat. Interior vertices
 *     interpolate between curved spine edge and flat fore-edge.
 *
 * Everything is parameterized by openAngle (0 = closed, PI = fully open).
 * Call setBookOpenAngle() each frame to update all geometry.
 *
 * Coordinate system (closed, looking from front):
 *   X: spine (x=0) toward fore-edge (+X)
 *   Y: height (bottom to top)
 *   Z: thickness. Back cover at -Z, front cover at +Z.
 *      Spine center at (−spineRadius, 0) when closed.
 */

import * as THREE from 'three';
import {
    BOOK_COVER_THICKNESS, BOOK_PAGE_INSET,
    BOOK_COVER_OVERHANG, PAGE_LINE_COUNT,
    PAPER_ROUGHNESS, PAPER_METALNESS,
    LEATHER_ROUGHNESS, LEATHER_METALNESS,
} from '../constants.js';


/* ===== GENERAL UTILITY FUNCTIONS ===== */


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
 * @returns {function(): number} Returns floats in [0, 1)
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


/**
 * Pure function, specific.
 * Computes the spine arc parameters for a given open angle.
 *
 * The spine is a circular arc connecting the back cover edge to the front
 * cover edge. When closed, it's a semicircle. As the book opens, the arc
 * widens. The arc always curves in the -X direction (away from fore-edges).
 *
 * @param {number} spineRadius - Half the book thickness when closed
 * @param {number} openAngle - 0 = closed, PI = fully open flat
 * @returns {{ effectiveRadius: number, startAngle: number, endAngle: number }}
 *
 * @example
 * // getSpineArc(0.03, 0) → { effectiveRadius: 0.03, startAngle: -PI/2, endAngle: PI/2 }
 * // getSpineArc(0.03, PI/2) → wider arc, smaller radius
 */
function getSpineArc(spineRadius, openAngle) {
    const totalAngle = Math.PI + openAngle;
    /* Keep arc length constant: L = R * theta.
     * Closed arc length: L = spineRadius * PI.
     * Open arc length: L = effectiveRadius * (PI + openAngle).
     * So effectiveRadius = spineRadius * PI / (PI + openAngle). */
    const effectiveRadius = spineRadius * Math.PI / totalAngle;
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + totalAngle;
    return { effectiveRadius, startAngle, endAngle };
}


/**
 * Pure function, specific.
 * Returns (x, z) position on the spine arc at parameter t (0 = back edge, 1 = front edge).
 *
 * @param {number} spineRadius - Half book thickness when closed
 * @param {number} openAngle - Current open angle
 * @param {number} t - Parameter along spine arc [0, 1]
 * @returns {{ x: number, z: number }}
 *
 * @example
 * // spinePoint(0.03, 0, 0) → back cover edge position
 * // spinePoint(0.03, 0, 0.5) → spine apex (most curved point)
 * // spinePoint(0.03, 0, 1) → front cover edge position
 */
function spinePoint(spineRadius, openAngle, t) {
    const { effectiveRadius, startAngle, endAngle } = getSpineArc(spineRadius, openAngle);
    const angle = lerp(startAngle, endAngle, t);
    return {
        x: effectiveRadius * Math.cos(angle),
        z: effectiveRadius * Math.sin(angle),
    };
}


/* ===== GEOMETRY BUILDERS ===== */


/**
 * Near-pure function, specific. (Creates canvas)
 * Normal map for page edges — horizontal line ridges.
 *
 * @param {number} [width=256]
 * @param {number} [height=512]
 * @param {number} [lineCount=PAGE_LINE_COUNT]
 * @returns {HTMLCanvasElement}
 *
 * @example
 * // createPageEdgeNormalMap() → canvas with 40 page line ridges
 */
function createPageEdgeNormalMap(width = 256, height = 512, lineCount = PAGE_LINE_COUNT) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgb(128, 128, 255)';
    ctx.fillRect(0, 0, width, height);

    const lineSpacing = height / lineCount;
    const RIDGE_STRENGTH = 30;

    for (let i = 0; i < lineCount; i++) {
        const y = Math.floor(i * lineSpacing);
        const lineHeight = Math.max(1, Math.floor(lineSpacing * 0.3));

        ctx.fillStyle = `rgb(128, ${128 + RIDGE_STRENGTH}, 255)`;
        ctx.fillRect(0, y, width, Math.ceil(lineHeight / 2));

        ctx.fillStyle = `rgb(128, ${128 - RIDGE_STRENGTH}, 255)`;
        ctx.fillRect(0, y + Math.ceil(lineHeight / 2), width, Math.floor(lineHeight / 2));
    }

    return canvas;
}


/**
 * Command, specific.
 * Creates a deformable page half mesh.
 *
 * The mesh is a curved sheet: spine-edge vertices follow the spine arc,
 * fore-edge vertices stay flat, interior vertices interpolate.
 * This ensures pages never clip through the spine.
 *
 * The mesh has:
 *   - widthSegs + 1 columns (from spine edge at u=0 to fore-edge at u=1)
 *   - heightSegs + 1 rows (along Y)
 *   - depthSegs + 1 layers (for thickness, from inner face to outer face)
 *
 * Page faces (+Z/-Z) use smooth cream material.
 * Page edges (top/bottom/fore-edge) use the line normal map.
 *
 * Mutates: creates BufferGeometry. Vertex positions are updated by setBookOpenAngle().
 *
 * @param {number} pageWidth - Width from spine inset to fore-edge
 * @param {number} pageHeight - Page height
 * @param {number} halfThickness - Half the total page stack thickness
 * @param {number} spineRadius - Half the total book depth
 * @param {boolean} isRight - True = right half (back side), false = left half (front side)
 * @param {number} [widthSegs=6] - Segments along width (more = smoother curve at spine)
 * @param {number} [heightSegs=1] - Segments along height
 * @returns {{ mesh: THREE.Mesh, update: function(number): void }}
 */
function createDeformablePageHalf(
    pageWidth, pageHeight, halfThickness, spineRadius,
    isRight, widthSegs = 6, heightSegs = 1,
) {
    /* We build a flat quad grid and update positions dynamically.
     * Top face (visible page surface) and bottom face (other side).
     *
     * For a "thick" page block we create two surfaces (top and bottom)
     * plus edge strips connecting them. */

    /* Simplification: model as a thick slab with 6 faces like a box,
     * but the spine-edge vertices follow the spine arc.
     *
     * Grid: (widthSegs+1) x (heightSegs+1) vertices per face.
     * We need: top face, bottom face, fore-edge, top-edge, bottom-edge, spine-edge.
     *
     * Actually, let's use THREE.BoxGeometry as a base and move vertices. */

    const geom = new THREE.BoxGeometry(
        pageWidth, pageHeight, halfThickness,
        widthSegs, heightSegs, 1,
    );

    /* Shift so spine edge is at x=0 and page extends toward +X */
    geom.translate(BOOK_PAGE_INSET + pageWidth / 2, 0, 0);

    /* Store the U coordinate (0 = spine edge, 1 = fore-edge) for each vertex.
     * We'll use this to interpolate between curved spine and flat fore-edge. */
    const pos = geom.getAttribute('position');
    const spineEdgeX = BOOK_PAGE_INSET;
    const foreEdgeX = BOOK_PAGE_INSET + pageWidth;

    /* Store original positions and U values */
    const originalPositions = new Float32Array(pos.count * 3);
    const uValues = new Float32Array(pos.count);

    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        originalPositions[i * 3 + 0] = x;
        originalPositions[i * 3 + 1] = y;
        originalPositions[i * 3 + 2] = z;

        /* U value: how far along the width from spine to fore-edge */
        uValues[i] = Math.max(0, Math.min(1, (x - spineEdgeX) / pageWidth));
    }

    /* Page materials: multi-material for different faces.
     * BoxGeometry groups: 0=+X(fore), 1=-X(spine), 2=+Y(top), 3=-Y(bottom), 4=+Z, 5=-Z */
    const edgeNormalCanvas = createPageEdgeNormalMap();
    const edgeNormalTex = new THREE.CanvasTexture(edgeNormalCanvas);
    edgeNormalTex.wrapS = THREE.RepeatWrapping;
    edgeNormalTex.wrapT = THREE.RepeatWrapping;

    const pageFaceMat = new THREE.MeshStandardMaterial({
        color: 0xf5efe6,
        roughness: PAPER_ROUGHNESS,
        metalness: PAPER_METALNESS,
    });

    const pageEdgeMat = new THREE.MeshStandardMaterial({
        color: 0xf5efe6,
        roughness: PAPER_ROUGHNESS,
        metalness: PAPER_METALNESS,
        normalMap: edgeNormalTex,
        normalScale: new THREE.Vector2(0.5, 0.5),
    });

    const materials = [
        pageEdgeMat,  /* 0: +X fore-edge — page lines */
        pageFaceMat,  /* 1: -X spine edge */
        pageEdgeMat,  /* 2: +Y top — page lines */
        pageEdgeMat,  /* 3: -Y bottom — page lines */
        pageFaceMat,  /* 4: +Z face — smooth cream */
        pageFaceMat,  /* 5: -Z face — smooth cream */
    ];

    const mesh = new THREE.Mesh(geom, materials);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    /**
     * Command, specific.
     * Updates vertex positions for the given open angle.
     * Spine-edge vertices follow the spine arc. Fore-edge vertices stay flat.
     * Interior vertices interpolate with an ease-out curve.
     *
     * Mutates: geometry position attribute.
     *
     * @param {number} openAngle - 0 = closed, PI = fully open
     */
    function update(openAngle) {
        const posAttr = geom.getAttribute('position');

        for (let i = 0; i < posAttr.count; i++) {
            const u = uValues[i];
            const origX = originalPositions[i * 3 + 0];
            const origZ = originalPositions[i * 3 + 2];

            if (u < 0.01) {
                /* Spine edge: follow the spine arc.
                 * The Z position maps to a t value along the spine arc.
                 * For the right half, we use t from 0 to 0.5 (back half of arc).
                 * For the left half, we use t from 0.5 to 1 (front half of arc). */
                const zNorm = (origZ + halfThickness / 2) / halfThickness;
                let t;
                if (isRight) {
                    t = zNorm * 0.5; /* 0 to 0.5 */
                } else {
                    t = 0.5 + zNorm * 0.5; /* 0.5 to 1.0 */
                }
                const sp = spinePoint(spineRadius, openAngle, t);
                posAttr.setX(i, sp.x + BOOK_PAGE_INSET);
                posAttr.setZ(i, sp.z);
            } else {
                /* Interior/fore-edge vertices: interpolate between spine curve and flat.
                 * Use cubic ease-out so most of the curvature is near the spine. */
                const eased = 1 - Math.pow(1 - u, 3);

                /* Spine position for this vertex's Z */
                const zNorm = (origZ + halfThickness / 2) / halfThickness;
                let t;
                if (isRight) {
                    t = zNorm * 0.5;
                } else {
                    t = 0.5 + zNorm * 0.5;
                }
                const sp = spinePoint(spineRadius, openAngle, t);
                const spineX = sp.x + BOOK_PAGE_INSET;
                const spineZ = sp.z;

                /* Flat (original) position */
                const flatX = origX;
                const flatZ = origZ;

                /* For the left half when open: the flat fore-edge needs to be
                 * rotated to match the front cover angle */
                let targetX = flatX;
                let targetZ = flatZ;
                if (!isRight && openAngle > 0.001) {
                    /* Rotate the flat target around z=spineRadius by -openAngle */
                    const pivotZ = spineRadius;
                    const localZ = flatZ - pivotZ;
                    const cosA = Math.cos(-openAngle);
                    const sinA = Math.sin(-openAngle);
                    targetX = flatX; /* X stays the same (rotates in Z plane only) */
                    targetZ = pivotZ + localZ * cosA;
                }

                /* Interpolate: near spine → spine curve, near fore-edge → flat target */
                posAttr.setX(i, lerp(spineX, targetX, eased));
                posAttr.setZ(i, lerp(spineZ, targetZ, eased));
            }
        }

        posAttr.needsUpdate = true;
        geom.computeVertexNormals();
    }

    return { mesh, update };
}


/* ===== BOOK ASSEMBLY ===== */


/**
 * Command, specific.
 * Builds a complete book with proper opening mechanics.
 *
 * Structure:
 *   bookGroup (Group)
 *     ├── backCover (Mesh) — fixed board, stays in place
 *     ├── frontCoverPivot (Group) — rotates around spine Y-axis
 *     │   └── frontCover (Mesh) — hinged on the pivot
 *     ├── spine (Mesh) — rebuilt each frame for smooth curve
 *     ├── rightPages (Mesh) — deformable, curves at spine edge
 *     ├── leftPages (Mesh) — deformable, curves at spine edge, tracks front cover
 *     ├── interiorRight (Mesh) — visible when open, flat page surface
 *     └── interiorLeft (Mesh) — visible when open, moves with front cover
 *
 * Mutates: creates Three.js objects.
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
    const halfPageThickness = pageThickness / 2;
    const spineRadius = bookDepth / 2;

    /* --- Materials --- */
    const cMat = coverMaterial || new THREE.MeshStandardMaterial({
        color: 0x8b4513,
        roughness: LEATHER_ROUGHNESS,
        metalness: LEATHER_METALNESS,
        side: THREE.DoubleSide,
    });
    cMat.side = THREE.DoubleSide;

    /* --- Back Cover (fixed) --- */
    const backCoverGeom = new THREE.BoxGeometry(coverWidth, bookHeight, BOOK_COVER_THICKNESS, 4, 4, 1);
    backCoverGeom.translate(coverWidth / 2, 0, 0);
    const backCover = new THREE.Mesh(backCoverGeom, cMat);
    backCover.name = 'backCover';
    backCover.position.z = -spineRadius + BOOK_COVER_THICKNESS / 2;
    backCover.castShadow = true;
    backCover.receiveShadow = true;

    /* --- Front Cover (pivots at spine) --- */
    const frontCoverPivot = new THREE.Group();
    frontCoverPivot.name = 'frontCoverPivot';
    frontCoverPivot.position.set(0, 0, spineRadius);

    const frontCoverGeom = new THREE.BoxGeometry(coverWidth, bookHeight, BOOK_COVER_THICKNESS, 4, 4, 1);
    frontCoverGeom.translate(coverWidth / 2, 0, 0);
    const frontCover = new THREE.Mesh(frontCoverGeom, cMat);
    frontCover.name = 'frontCover';
    frontCover.position.z = -BOOK_COVER_THICKNESS / 2;
    frontCover.castShadow = true;
    frontCover.receiveShadow = true;
    frontCoverPivot.add(frontCover);

    /* --- Spine (rebuilt on angle change) --- */
    const spineArcSegs = 12;
    const spineHeightSegs = 4;
    const spineGeom = createSpineGeometry(spineRadius, bookHeight, BOOK_COVER_THICKNESS, 0, spineArcSegs, spineHeightSegs);
    const spine = new THREE.Mesh(spineGeom, cMat);
    spine.name = 'spine';
    spine.castShadow = true;

    /* --- Deformable Page Halves --- */
    const pageWidth = coverWidth - BOOK_COVER_OVERHANG - BOOK_PAGE_INSET;
    const pageHeight = bookHeight - BOOK_COVER_OVERHANG * 2;

    const rightPagesResult = createDeformablePageHalf(
        pageWidth, pageHeight, halfPageThickness, spineRadius, true,
    );
    rightPagesResult.mesh.name = 'rightPages';

    const leftPagesResult = createDeformablePageHalf(
        pageWidth, pageHeight, halfPageThickness, spineRadius, false,
    );
    leftPagesResult.mesh.name = 'leftPages';

    /* --- Interior page planes (visible when open) --- */
    const interiorWidth = BOOK_WIDTH * 0.88;
    const interiorHeight = bookHeight * 0.88;
    const interiorGeom = new THREE.PlaneGeometry(interiorWidth, interiorHeight);

    const interiorMat = new THREE.MeshStandardMaterial({
        color: 0xf5efe6,
        roughness: 0.95,
        metalness: 0.0,
        side: THREE.DoubleSide,
    });

    const interiorRight = new THREE.Mesh(interiorGeom, interiorMat);
    interiorRight.name = 'interiorRight';
    interiorRight.visible = false;
    interiorRight.position.set(BOOK_PAGE_INSET + interiorWidth / 2, 0, -0.001);

    const interiorLeft = new THREE.Mesh(interiorGeom.clone(), interiorMat);
    interiorLeft.name = 'interiorLeft';
    interiorLeft.visible = false;
    /* Will be positioned dynamically in setBookOpenAngle */

    /* --- Assemble --- */
    const group = new THREE.Group();
    group.name = `book_${config.id}`;

    group.add(backCover);
    group.add(frontCoverPivot);
    group.add(spine);
    group.add(rightPagesResult.mesh);
    group.add(leftPagesResult.mesh);
    group.add(interiorRight);
    group.add(interiorLeft);

    group.userData = {
        config,
        bookHeight,
        bookDepth,
        spineRadius,
        halfPageThickness,
        backCover,
        frontCoverPivot,
        frontCover,
        spine,
        rightPages: rightPagesResult,
        leftPages: leftPagesResult,
        interiorRight,
        interiorLeft,
        restPosition: null,
        restRotation: null,
    };

    return { group, bookHeight, bookDepth };
}


/**
 * Pure function, specific.
 * Creates a spine strip geometry — a curved surface connecting back and front cover edges.
 * The arc adjusts based on openAngle: semicircle when closed, wider/flatter when open.
 *
 * Normals point outward on the exterior surface and inward on the interior surface.
 *
 * @param {number} spineRadius - Half book thickness when closed
 * @param {number} height - Book height
 * @param {number} thickness - Cover board thickness
 * @param {number} openAngle - 0 = closed, PI = fully open
 * @param {number} [arcSegs=12]
 * @param {number} [heightSegs=4]
 * @returns {THREE.BufferGeometry}
 *
 * @example
 * // createSpineGeometry(0.03, 0.28, 0.003, 0) → closed semicircular spine
 * // createSpineGeometry(0.03, 0.28, 0.003, Math.PI/2) → 90° open
 */
function createSpineGeometry(spineRadius, height, thickness, openAngle, arcSegs = 12, heightSegs = 4) {
    const { effectiveRadius, startAngle, endAngle } = getSpineArc(spineRadius, openAngle);

    const vertCount = (arcSegs + 1) * (heightSegs + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const spineNormals = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);

    let vi = 0;

    for (let surface = 0; surface < 2; surface++) {
        const isOuter = surface === 0;
        const r = isOuter ? effectiveRadius : effectiveRadius - thickness;
        const normalSign = isOuter ? 1 : -1;

        for (let iy = 0; iy <= heightSegs; iy++) {
            const v = iy / heightSegs;
            const y = lerp(-height / 2, height / 2, v);

            for (let ia = 0; ia <= arcSegs; ia++) {
                const u = ia / arcSegs;
                const angle = lerp(startAngle, endAngle, u);

                positions[vi * 3 + 0] = r * Math.cos(angle);
                positions[vi * 3 + 1] = y;
                positions[vi * 3 + 2] = r * Math.sin(angle);

                spineNormals[vi * 3 + 0] = Math.cos(angle) * normalSign;
                spineNormals[vi * 3 + 1] = 0;
                spineNormals[vi * 3 + 2] = Math.sin(angle) * normalSign;

                uvs[vi * 2 + 0] = u;
                uvs[vi * 2 + 1] = v;

                vi++;
            }
        }
    }

    const indices = [];
    const ringSize = arcSegs + 1;

    for (let surface = 0; surface < 2; surface++) {
        const base = surface * ringSize * (heightSegs + 1);

        for (let iy = 0; iy < heightSegs; iy++) {
            for (let ia = 0; ia < arcSegs; ia++) {
                const a = base + iy * ringSize + ia;
                const b = a + 1;
                const c = a + ringSize;
                const d = c + 1;

                if (surface === 0) {
                    /* Outer surface: CCW winding (normals point outward) */
                    indices.push(a, c, b);
                    indices.push(b, c, d);
                } else {
                    /* Inner surface: CW winding (normals point inward) */
                    indices.push(a, b, c);
                    indices.push(b, d, c);
                }
            }
        }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(spineNormals, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setIndex(indices);

    return geom;
}


/**
 * Command, specific.
 * Updates all book geometry for the given open angle.
 * Rebuilds spine, updates page vertex positions, rotates front cover,
 * shows/hides interior pages.
 *
 * Mutates: spine geometry, page vertex positions, pivot rotations, mesh visibility.
 *
 * @param {THREE.Group} bookGroup - Book group from buildBook()
 * @param {number} openAngle - 0 = closed, PI = fully open
 */
export function setBookOpenAngle(bookGroup, openAngle) {
    const ud = bookGroup.userData;

    /* Rotate front cover pivot */
    ud.frontCoverPivot.rotation.y = -openAngle;

    /* Rebuild spine geometry */
    const newSpineGeom = createSpineGeometry(
        ud.spineRadius, ud.bookHeight, BOOK_COVER_THICKNESS,
        openAngle, 12, 4,
    );
    ud.spine.geometry.dispose();
    ud.spine.geometry = newSpineGeom;

    /* Update deformable page halves */
    ud.rightPages.update(openAngle);
    ud.leftPages.update(openAngle);

    /* Interior pages */
    const showInterior = openAngle > 0.3;
    ud.interiorRight.visible = showInterior;
    ud.interiorLeft.visible = showInterior;

    if (showInterior) {
        /* Position interior left page to follow the front cover rotation */
        const cosA = Math.cos(-openAngle);
        const sinA = Math.sin(-openAngle);
        const pivotZ = ud.spineRadius;
        /* The interior page should be just inside the front cover */
        const localZ = -ud.spineRadius + 0.002;
        ud.interiorLeft.position.set(
            BOOK_PAGE_INSET + ud.interiorLeft.geometry.parameters.width / 2,
            0,
            pivotZ + localZ * cosA,
        );
        ud.interiorLeft.position.x = BOOK_PAGE_INSET + ud.interiorLeft.geometry.parameters.width / 2;
        ud.interiorLeft.rotation.y = -openAngle;
    }
}
