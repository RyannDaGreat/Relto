/**
 * Command, specific.
 * Three.js scene setup: renderer, camera, lighting, post-processing.
 * Mutates: DOM (appends nothing — uses existing canvas), window resize listener.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import {
    CAMERA_FOV, CAMERA_NEAR, CAMERA_FAR, CAMERA_POSITION, CAMERA_LOOK_AT,
    AMBIENT_LIGHT_COLOR, AMBIENT_INTENSITY,
    KEY_LIGHT_COLOR, KEY_LIGHT_INTENSITY, KEY_LIGHT_POSITION,
    FILL_LIGHT_COLOR, FILL_LIGHT_INTENSITY, FILL_LIGHT_POSITION,
    RIM_LIGHT_COLOR, RIM_LIGHT_INTENSITY, RIM_LIGHT_POSITION,
    SHADOW_MAP_SIZE, SHADOW_BIAS, SHADOW_NORMAL_BIAS,
    TONE_MAPPING_EXPOSURE, BACKGROUND_COLOR, MAX_PIXEL_RATIO,
    BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD,
    DOF_FOCUS, DOF_APERTURE, DOF_MAX_BLUR,
} from './constants.js';


/**
 * Command, specific.
 * Creates and configures the complete Three.js scene with renderer, camera,
 * lights (3-point + ambient), shadow mapping, and post-processing chain
 * (bloom + depth-of-field + output).
 *
 * Mutates: attaches resize listener to window; configures canvas element.
 *
 * @param {HTMLCanvasElement} canvas - The canvas element to render into
 * @returns {{
 *   renderer: THREE.WebGLRenderer,
 *   scene: THREE.Scene,
 *   camera: THREE.PerspectiveCamera,
 *   composer: EffectComposer,
 *   bloomPass: UnrealBloomPass,
 *   bokehPass: BokehPass,
 *   keyLight: THREE.DirectionalLight
 * }}
 */
export function createScene(canvas) {
    // --- Renderer ---
    const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = TONE_MAPPING_EXPOSURE;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // --- Scene ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BACKGROUND_COLOR);

    // --- Camera ---
    const camera = new THREE.PerspectiveCamera(
        CAMERA_FOV,
        window.innerWidth / window.innerHeight,
        CAMERA_NEAR,
        CAMERA_FAR,
    );
    camera.position.set(...CAMERA_POSITION);
    camera.lookAt(new THREE.Vector3(...CAMERA_LOOK_AT));

    // --- Lighting (3-point + ambient) ---
    const ambientLight = new THREE.AmbientLight(AMBIENT_LIGHT_COLOR, AMBIENT_INTENSITY);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(KEY_LIGHT_COLOR, KEY_LIGHT_INTENSITY);
    keyLight.position.set(...KEY_LIGHT_POSITION);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    keyLight.shadow.bias = SHADOW_BIAS;
    keyLight.shadow.normalBias = SHADOW_NORMAL_BIAS;
    keyLight.shadow.camera.left = -2;
    keyLight.shadow.camera.right = 2;
    keyLight.shadow.camera.top = 2;
    keyLight.shadow.camera.bottom = -1;
    keyLight.shadow.camera.near = 0.1;
    keyLight.shadow.camera.far = 10;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(FILL_LIGHT_COLOR, FILL_LIGHT_INTENSITY);
    fillLight.position.set(...FILL_LIGHT_POSITION);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(RIM_LIGHT_COLOR, RIM_LIGHT_INTENSITY);
    rimLight.position.set(...RIM_LIGHT_POSITION);
    scene.add(rimLight);

    // --- Post-processing ---
    const composer = new EffectComposer(renderer);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        BLOOM_STRENGTH,
        BLOOM_RADIUS,
        BLOOM_THRESHOLD,
    );
    composer.addPass(bloomPass);

    const bokehPass = new BokehPass(scene, camera, {
        focus: DOF_FOCUS,
        aperture: DOF_APERTURE,
        maxblur: DOF_MAX_BLUR,
    });
    composer.addPass(bokehPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    // --- Resize handler ---
    window.addEventListener('resize', () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        composer.setSize(w, h);
        bloomPass.resolution.set(w, h);
    });

    return { renderer, scene, camera, composer, bloomPass, bokehPass, keyLight };
}
