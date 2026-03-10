/**
 * Command, specific.
 * Entry point for Relto. Initializes the 3D scene, loads book data,
 * creates the bookshelf and books, sets up interaction, starts render loop.
 *
 * Mutates: DOM (loading overlay), Three.js scene graph, animation frame loop.
 */

import { createScene } from './scene.js';
import { createBookshelf } from './bookshelf.js';
import { createAllBooks } from './books-manager.js';
import { loadBaseTextures, createWoodMaterial } from './textures.js';
import { InteractionManager } from './interaction.js';
import { animateHoverIn, animateHoverOut, animateSelect, animateDeselect } from './animation.js';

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

    /* Hide loading overlay */
    loading.classList.add('hidden');
    setTimeout(() => loading.remove(), 800);

    /* Render loop */
    function animate() {
        requestAnimationFrame(animate);
        composer.render();
    }
    animate();

    /* Expose for debugging */
    window.__relto = { scene, camera, renderer, composer, bloomPass, bokehPass, interaction };
}

init();
