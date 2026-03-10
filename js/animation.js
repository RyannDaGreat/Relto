/**
 * Command, specific.
 * GSAP-based book animations for hover, select (extract → center → open),
 * and deselect (close → return → insert).
 *
 * Uses GSAP (loaded as global via CDN) for smooth easing.
 * Uses setBookOpenAngle() for spine/cover/page deformation.
 *
 * Mutates: Three.js object transforms, book geometry state, mesh visibility.
 */

import * as THREE from 'three';
import { setBookOpenAngle } from './geometry/book-geometry.js';
import {
    HOVER_SLIDE_DURATION, HOVER_SLIDE_DISTANCE,
    BOOK_PULL_DURATION, BOOK_OPEN_DURATION, BOOK_CLOSE_DURATION,
    SHELF_DEPTH, BOOK_WIDTH,
} from './constants.js';

/* global gsap */


/** Distance to pull book out of shelf before centering (meters) */
const EXTRACT_DISTANCE = 0.35;

/** Position where the open book is displayed (world coordinates).
 * Camera is at z=2.0, so z=1.4 puts book 0.6m from camera — fills ~65% of frame height. */
const CENTER_POSITION = new THREE.Vector3(0, 0.75, 1.4);

/** Duration for the centering move (seconds) */
const CENTER_DURATION = 0.6;

/** Maximum open angle (radians). π = 180° = fully flat open.
 * Can be overridden at runtime via window.__relto.setMaxOpenAngle(). */
let MAX_OPEN_ANGLE = Math.PI;


/**
 * Command, specific.
 * Animates a book sliding slightly toward the camera on hover.
 *
 * @param {THREE.Group} group - Book group
 * @returns {gsap.core.Tween}
 */
export function animateHoverIn(group) {
    const restZ = group.userData.restPosition.z;
    return gsap.to(group.position, {
        z: restZ + HOVER_SLIDE_DISTANCE,
        duration: HOVER_SLIDE_DURATION,
        ease: 'power2.out',
    });
}


/**
 * Command, specific.
 * Animates a book sliding back to its rest position on unhover.
 *
 * @param {THREE.Group} group - Book group
 * @returns {gsap.core.Tween}
 */
export function animateHoverOut(group) {
    const restZ = group.userData.restPosition.z;
    return gsap.to(group.position, {
        z: restZ,
        duration: HOVER_SLIDE_DURATION,
        ease: 'power2.out',
    });
}


/**
 * Command, specific.
 * Full select animation: extract → center → open.
 *
 * Stage 1: Pull book straight out (+Z) to clear neighbors.
 * Stage 2: Move to center position, rotate so pages face camera.
 * Stage 3: Animate openAngle from 0 → MAX_OPEN_ANGLE using setBookOpenAngle().
 *
 * @param {THREE.Group} group - Book group
 * @param {function} onComplete - Called when fully open
 * @returns {gsap.core.Timeline}
 */
export function animateSelect(group, onComplete) {
    const ud = group.userData;
    const tl = gsap.timeline({ onComplete });

    /* Proxy object for animating the open angle */
    const proxy = { openAngle: 0 };
    group.userData._openProxy = proxy;

    /* Stage 1: Extract — pull perpendicular out of shelf */
    tl.to(group.position, {
        z: ud.restPosition.z + EXTRACT_DISTANCE,
        duration: BOOK_PULL_DURATION * 0.6,
        ease: 'power2.inOut',
    });

    /* Straighten tilt */
    tl.to(group.rotation, {
        y: Math.PI / 2,
        duration: BOOK_PULL_DURATION * 0.4,
        ease: 'power2.out',
    }, '<');

    /* Stage 2: Center — move to display position.
     * Slight negative Y rotation (-PI/14 ≈ -13°) angles the spine toward the
     * viewer's left, revealing the LEFT interior page (D'ni text) that would
     * otherwise be hidden behind the swung-open cover.
     * X tilt: slight downward (-11°) to show the top edge naturally. */
    const CENTER_Y_ROT = -Math.PI / 14;
    const CENTER_X_ROT = -Math.PI / 16;
    tl.to(group.position, {
        x: CENTER_POSITION.x,
        y: CENTER_POSITION.y,
        z: CENTER_POSITION.z,
        duration: CENTER_DURATION,
        ease: 'power3.inOut',
    });

    tl.to(group.rotation, {
        x: CENTER_X_ROT,
        y: CENTER_Y_ROT,
        z: 0,
        duration: CENTER_DURATION,
        ease: 'power3.inOut',
    }, '<');

    /* Stage 3: Open — animate the open angle, updating geometry each frame */
    tl.to(proxy, {
        openAngle: MAX_OPEN_ANGLE,
        duration: BOOK_OPEN_DURATION,
        ease: 'power2.out',
        onUpdate() {
            setBookOpenAngle(group, proxy.openAngle);
        },
    });

    return tl;
}


/**
 * Command, specific.
 * Full deselect animation: close → return → insert.
 *
 * @param {THREE.Group} group - Book group
 * @param {function} onComplete - Called when fully closed and returned
 * @returns {gsap.core.Timeline}
 */
export function animateDeselect(group, onComplete) {
    const ud = group.userData;
    const proxy = group.userData._openProxy || { openAngle: MAX_OPEN_ANGLE };
    const tl = gsap.timeline({ onComplete });

    /* Stage 1: Close — animate open angle back to 0 */
    tl.to(proxy, {
        openAngle: 0,
        duration: BOOK_CLOSE_DURATION,
        ease: 'power2.inOut',
        onUpdate() {
            setBookOpenAngle(group, proxy.openAngle);
        },
    });

    /* Stage 2: Return to extracted position */
    tl.to(group.position, {
        x: ud.restPosition.x,
        y: ud.restPosition.y,
        z: ud.restPosition.z + EXTRACT_DISTANCE,
        duration: CENTER_DURATION,
        ease: 'power3.inOut',
    });

    tl.to(group.rotation, {
        x: ud.restRotation.x,
        y: ud.restRotation.y,
        z: ud.restRotation.z,
        duration: CENTER_DURATION,
        ease: 'power3.inOut',
    }, '<');

    /* Stage 3: Insert back into shelf */
    tl.to(group.position, {
        z: ud.restPosition.z,
        duration: BOOK_PULL_DURATION * 0.6,
        ease: 'power2.inOut',
    });

    return tl;
}


/**
 * Command, specific.
 * Sets the max open angle. If a book is currently open, updates it immediately.
 *
 * Mutates: MAX_OPEN_ANGLE module variable, optionally the open book's geometry.
 *
 * @param {number} angle - New max open angle in radians (0 to PI)
 * @param {THREE.Group|null} [openBookGroup=null] - Currently open book group
 */
export function setMaxOpenAngle(angle, openBookGroup = null) {
    MAX_OPEN_ANGLE = angle;
    if (openBookGroup && openBookGroup.userData._openProxy) {
        openBookGroup.userData._openProxy.openAngle = angle;
        setBookOpenAngle(openBookGroup, angle);
    }
}


/**
 * Query, specific.
 * Returns the current max open angle.
 *
 * @returns {number}
 */
export function getMaxOpenAngle() {
    return MAX_OPEN_ANGLE;
}
