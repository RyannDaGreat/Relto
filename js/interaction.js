/**
 * Command, specific.
 * Raycaster-based interaction state machine for book selection.
 *
 * Owns only the STATE — delegates to animation.js for motion,
 * audio.js for sound, effects.js for visuals.
 *
 * State machine:
 *   IDLE → HOVERING → EXTRACTING → CENTERING → OPENING → OPEN
 *   OPEN → LINKING (navigate) or CLOSING → RETURNING → INSERTING → IDLE
 *
 * Mutates: event listeners on canvas, cursor CSS, interaction state.
 */

import * as THREE from 'three';

/** @enum {string} */
export const State = Object.freeze({
    IDLE: 'IDLE',
    HOVERING: 'HOVERING',
    EXTRACTING: 'EXTRACTING',
    CENTERING: 'CENTERING',
    OPENING: 'OPENING',
    OPEN: 'OPEN',
    LINKING: 'LINKING',
    CLOSING: 'CLOSING',
    RETURNING: 'RETURNING',
    INSERTING: 'INSERTING',
});


/**
 * Command, specific.
 * Manages all mouse/touch interaction with the bookshelf.
 * Uses raycasting to detect which book the cursor is over/clicking.
 *
 * Mutates: DOM event listeners, cursor style, internal state.
 */
export class InteractionManager {
    /**
     * @param {THREE.PerspectiveCamera} camera
     * @param {HTMLCanvasElement} canvas
     * @param {Map<string, object>} booksMap - Map from book ID to { group, ... }
     * @param {object} callbacks - { onHover, onUnhover, onSelect, onDeselect, onLink }
     */
    constructor(camera, canvas, booksMap, callbacks = {}) {
        this.camera = camera;
        this.canvas = canvas;
        this.booksMap = booksMap;
        this.callbacks = callbacks;

        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        this.state = State.IDLE;
        this.hoveredBookId = null;
        this.selectedBookId = null;

        /* Collect all book meshes for raycasting */
        this.bookMeshes = [];
        this.meshToBookId = new Map();

        for (const [id, bookResult] of booksMap) {
            const meshes = [];
            bookResult.group.traverse((child) => {
                if (child.isMesh) {
                    meshes.push(child);
                    this.meshToBookId.set(child, id);
                }
            });
            this.bookMeshes.push(...meshes);
        }

        /* Bind events */
        this._onMouseMove = this._onMouseMove.bind(this);
        this._onClick = this._onClick.bind(this);
        this._onKeyDown = this._onKeyDown.bind(this);

        canvas.addEventListener('mousemove', this._onMouseMove);
        canvas.addEventListener('click', this._onClick);
        document.addEventListener('keydown', this._onKeyDown);
    }

    /**
     * Query, specific.
     * Returns the book ID under the cursor, or null.
     *
     * @param {MouseEvent} event
     * @returns {string|null}
     */
    _getBookUnderCursor(event) {
        const rect = this.canvas.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.mouse, this.camera);
        const hits = this.raycaster.intersectObjects(this.bookMeshes);

        if (hits.length > 0) {
            return this.meshToBookId.get(hits[0].object) ?? null;
        }
        return null;
    }

    /**
     * Command, specific.
     * Handles mousemove: hover detection in IDLE/HOVERING states.
     * Mutates: cursor style, hoveredBookId, calls hover callbacks.
     */
    _onMouseMove(event) {
        if (this.state !== State.IDLE && this.state !== State.HOVERING) {
            return;
        }

        const bookId = this._getBookUnderCursor(event);

        if (bookId && bookId !== this.hoveredBookId) {
            /* Unhover previous */
            if (this.hoveredBookId) {
                this.callbacks.onUnhover?.(this.hoveredBookId);
            }
            /* Hover new */
            this.hoveredBookId = bookId;
            this.state = State.HOVERING;
            this.canvas.style.cursor = 'pointer';
            this.callbacks.onHover?.(bookId);

        } else if (!bookId && this.hoveredBookId) {
            /* Unhover */
            this.callbacks.onUnhover?.(this.hoveredBookId);
            this.hoveredBookId = null;
            this.state = State.IDLE;
            this.canvas.style.cursor = 'default';
        }
    }

    /**
     * Command, specific.
     * Handles click: state transitions.
     * Mutates: state, selectedBookId, calls select/deselect/link callbacks.
     */
    _onClick(event) {
        if (this.state === State.HOVERING && this.hoveredBookId) {
            /* Select the hovered book */
            this.selectedBookId = this.hoveredBookId;
            this.state = State.EXTRACTING;
            this.canvas.style.cursor = 'default';
            this.callbacks.onSelect?.(this.selectedBookId, () => {
                /* Called when open animation completes */
                this.state = State.OPEN;
            });

        } else if (this.state === State.OPEN) {
            /* Check if clicking on linking panel or outside */
            const bookId = this._getBookUnderCursor(event);

            if (bookId === this.selectedBookId) {
                /* Clicked on the open book — trigger linking */
                this.state = State.LINKING;
                const bookData = this.booksMap.get(this.selectedBookId);
                this.callbacks.onLink?.(this.selectedBookId, bookData.group.userData.config.url);
            } else {
                /* Clicked outside — close the book */
                this.state = State.CLOSING;
                this.callbacks.onDeselect?.(this.selectedBookId, () => {
                    /* Called when close animation completes */
                    this.state = State.IDLE;
                    this.selectedBookId = null;
                    this.hoveredBookId = null;
                });
            }
        }
    }

    /**
     * Command, specific.
     * Handles Escape key to close an open book.
     */
    _onKeyDown(event) {
        if (event.key === 'Escape' && this.state === State.OPEN) {
            this.state = State.CLOSING;
            this.callbacks.onDeselect?.(this.selectedBookId, () => {
                this.state = State.IDLE;
                this.selectedBookId = null;
                this.hoveredBookId = null;
            });
        }
    }

    /**
     * Command, specific.
     * Removes all event listeners. Call when cleaning up.
     */
    destroy() {
        this.canvas.removeEventListener('mousemove', this._onMouseMove);
        this.canvas.removeEventListener('click', this._onClick);
        document.removeEventListener('keydown', this._onKeyDown);
    }
}
