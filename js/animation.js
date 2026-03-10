/**
 * Command, specific.
 * GSAP-based book animations for hover, select (extract → center → open),
 * and deselect (close → return → insert).
 *
 * Uses GSAP (loaded as global via CDN) for smooth easing.
 * Uses morph targets on the cover shell for open/close deformation.
 *
 * Mutates: Three.js object transforms, morph target influences, mesh visibility.
 */

import * as THREE from 'three';
import {
    HOVER_SLIDE_DURATION, HOVER_SLIDE_DISTANCE,
    BOOK_PULL_DURATION, BOOK_OPEN_DURATION, BOOK_CLOSE_DURATION,
    COVER_OPEN_ANGLE, SHELF_DEPTH, BOOK_WIDTH,
} from './constants.js';

/* global gsap */


/** Distance to pull book out of shelf before centering (meters) */
const EXTRACT_DISTANCE = 0.35;

/** Position where the open book is displayed (world coordinates) */
const CENTER_POSITION = new THREE.Vector3(0, 0.75, 0.8);

/** Rotation for the open book facing camera (spine up, pages facing viewer) */
const CENTER_ROTATION = new THREE.Euler(0, 0, 0);

/** Duration for the centering move (seconds) */
const CENTER_DURATION = 0.6;


/**
 * Command, specific.
 * Animates a book sliding slightly toward the camera on hover.
 *
 * Mutates: book group position.z.
 *
 * @param {THREE.Group} group - Book group
 * @returns {gsap.core.Tween} The tween (for killing if needed)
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
 * Mutates: book group position.z.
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
 * Stage 1 (Extract): Pull book straight out (along +Z in world) to clear neighbors.
 * Stage 2 (Center): Move to center position, rotate to face camera.
 * Stage 3 (Open): Morph target 0→1, separate page blocks, show interior pages.
 *
 * Mutates: group position/rotation, morph targets, mesh visibility.
 *
 * @param {THREE.Group} group - Book group
 * @param {function} onComplete - Called when fully open
 * @returns {gsap.core.Timeline}
 */
export function animateSelect(group, onComplete) {
    const ud = group.userData;
    const tl = gsap.timeline({ onComplete });

    /* Stage 1: Extract — pull perpendicular out of shelf */
    tl.to(group.position, {
        z: ud.restPosition.z + EXTRACT_DISTANCE,
        duration: BOOK_PULL_DURATION * 0.6,
        ease: 'power2.inOut',
    });

    /* Also straighten any tilt */
    tl.to(group.rotation, {
        y: Math.PI / 2,
        duration: BOOK_PULL_DURATION * 0.4,
        ease: 'power2.out',
    }, '<');

    /* Stage 2: Center — move to display position, rotate to face camera */
    tl.to(group.position, {
        x: CENTER_POSITION.x,
        y: CENTER_POSITION.y,
        z: CENTER_POSITION.z,
        duration: CENTER_DURATION,
        ease: 'power3.inOut',
    });

    /* Rotate to face camera (spine vertical, cover facing viewer) */
    tl.to(group.rotation, {
        x: 0,
        y: Math.PI,
        z: 0,
        duration: CENTER_DURATION,
        ease: 'power3.inOut',
    }, '<');

    /* Stage 3: Open — morph target + page separation */
    tl.to(ud.coverShell.morphTargetInfluences, {
        0: 1.0,
        duration: BOOK_OPEN_DURATION,
        ease: 'power2.out',
        onStart() {
            /* Show interior pages when opening begins */
            ud.interiorLeft.visible = true;
            ud.interiorRight.visible = true;
        },
    });

    /* Separate left page block to follow front cover opening */
    tl.to(ud.leftPageBlock.position, {
        z: -0.02,
        x: 0.05,
        duration: BOOK_OPEN_DURATION,
        ease: 'power2.out',
    }, `<`);

    tl.to(ud.leftPageBlock.rotation, {
        y: COVER_OPEN_ANGLE * 0.3,
        duration: BOOK_OPEN_DURATION,
        ease: 'power2.out',
    }, `<`);

    return tl;
}


/**
 * Command, specific.
 * Full deselect animation: close → return → insert.
 *
 * Reverse of select: morph target 1→0, hide interiors, return to rest.
 *
 * Mutates: group position/rotation, morph targets, mesh visibility.
 *
 * @param {THREE.Group} group - Book group
 * @param {function} onComplete - Called when fully closed and returned
 * @returns {gsap.core.Timeline}
 */
export function animateDeselect(group, onComplete) {
    const ud = group.userData;
    const tl = gsap.timeline({ onComplete });

    /* Stage 1: Close — morph target back to 0 */
    tl.to(ud.coverShell.morphTargetInfluences, {
        0: 0,
        duration: BOOK_CLOSE_DURATION,
        ease: 'power2.inOut',
        onComplete() {
            ud.interiorLeft.visible = false;
            ud.interiorRight.visible = false;
        },
    });

    /* Return left page block */
    tl.to(ud.leftPageBlock.position, {
        z: ud.leftPageBlock.userData?.restZ ?? ud.leftPageBlock.position.z,
        x: 0,
        duration: BOOK_CLOSE_DURATION,
        ease: 'power2.inOut',
    }, '<');

    tl.to(ud.leftPageBlock.rotation, {
        y: 0,
        duration: BOOK_CLOSE_DURATION,
        ease: 'power2.inOut',
    }, '<');

    /* Stage 2: Return — move to extracted position first (reverse centering) */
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

    /* Stage 3: Insert — slide back into shelf */
    tl.to(group.position, {
        z: ud.restPosition.z,
        duration: BOOK_PULL_DURATION * 0.6,
        ease: 'power2.inOut',
    });

    return tl;
}
