/**
 * Command, specific.
 * Entry point for Relto. Initializes the 3D scene, loads book data,
 * creates the bookshelf and books, sets up interaction, starts render loop.
 *
 * Mutates: DOM (loading overlay), Three.js scene graph, animation frame loop.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createScene } from './scene.js';
import { createBookshelf } from './bookshelf.js';
import { createAllBooks } from './books-manager.js';
import { loadBaseTextures, createWoodMaterial } from './textures.js';
import { InteractionManager } from './interaction.js';
import {
    animateHoverIn, animateHoverOut, animateSelect, animateDeselect,
    setMaxOpenAngle, getMaxOpenAngle,
} from './animation.js';
import { setBookOpenAngle } from './geometry/book-geometry.js';

/**
 * Command, specific.
 * Main initialization — loads data, builds scene, starts render loop.
 * Errors propagate to console (no silent fallbacks).
 */
async function init() {
    const canvas = document.getElementById('canvas');
    const loading = document.getElementById('loading');

    /* Scene setup */
    const {
        renderer, scene, camera, composer, bloomPass, bokehPass, keyLight,
    } = createScene(canvas);

    /* Load PBR textures and book data in parallel */
    const [baseTextures, booksResponse] = await Promise.all([
        loadBaseTextures(),
        fetch('books.json'),
    ]);
    const booksData = await booksResponse.json();
    console.log(`Loaded ${booksData.length} books, textures ready`);

    /* Build bookshelf with wood PBR material */
    const woodMaterial = createWoodMaterial(baseTextures.wood);
    const shelfGroup = createBookshelf(scene, woodMaterial);

    /* Create books with leather PBR materials */
    const booksMap = createAllBooks(scene, booksData, baseTextures.leather);
    console.log(`Created ${booksMap.size} book meshes`);

    /* Set up interaction with GSAP animations */
    const interaction = new InteractionManager(camera, canvas, booksMap, {
        onHover(bookId) {
            const { group } = booksMap.get(bookId);
            animateHoverIn(group);
        },
        onUnhover(bookId) {
            const { group } = booksMap.get(bookId);
            animateHoverOut(group);
        },
        onSelect(bookId, onOpenComplete) {
            const { group } = booksMap.get(bookId);
            animateSelect(group, onOpenComplete);
        },
        onDeselect(bookId, onCloseComplete) {
            const { group } = booksMap.get(bookId);
            animateDeselect(group, onCloseComplete);
        },
        onLink(bookId, url) {
            console.log(`Link: ${bookId} → ${url}`);
            /* TODO: trigger linking effect then navigate */
        },
    });

    /* TODO: Set up audio (Phase 5) */

    /* --- OrbitControls (right-click-drag only) --- */
    const controls = new OrbitControls(camera, canvas);
    controls.mouseButtons = {
        LEFT: null,                            /* left click reserved for book interaction */
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
    };
    controls.target.set(0, 0.75, 0);          /* look at shelf center */
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.update();

    /* --- Debug toolbar: open angle slider --- */
    const angleSlider = document.getElementById('angle-slider');
    const angleValue = document.getElementById('angle-value');

    angleSlider.addEventListener('input', () => {
        const angle = parseFloat(angleSlider.value);
        const degrees = Math.round(angle * 180 / Math.PI);
        angleValue.textContent = `${degrees}°`;

        /* Find currently open book and update it reactively */
        const openBookId = interaction.selectedBookId;
        if (openBookId) {
            const { group } = booksMap.get(openBookId);
            setMaxOpenAngle(angle, group);
        } else {
            setMaxOpenAngle(angle);
        }
    });

    /* Hide loading overlay */
    loading.classList.add('hidden');
    setTimeout(() => loading.remove(), 800);

    /* Render loop */
    function animate() {
        requestAnimationFrame(animate);
        controls.update();
        composer.render();
    }
    animate();

    /* Expose for debugging */
    window.__relto = {
        scene, camera, renderer, composer, bloomPass, bokehPass,
        interaction, controls, setMaxOpenAngle,
    };
}

init();
