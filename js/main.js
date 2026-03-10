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

    /* Load book data */
    const response = await fetch('books.json');
    const booksData = await response.json();
    console.log(`Loaded ${booksData.length} books`);

    /* Build bookshelf */
    const shelfGroup = createBookshelf(scene);

    /* Create books and place on shelf */
    const booksMap = createAllBooks(scene, booksData);
    console.log(`Created ${booksMap.size} book meshes`);

    /* TODO: Set up interaction (Phase 3) */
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
    window.__relto = { scene, camera, renderer, composer, bloomPass, bokehPass };
}

init();
