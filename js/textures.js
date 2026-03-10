/**
 * Texture loading and per-book color variant generation.
 *
 * Loads base PBR texture sets (leather, wood, paper) from assets/textures/.
 * For each book, creates a unique leather color variant via Canvas2D hue-shifting.
 *
 * Mutates: DOM (creates canvas elements), Three.js texture state.
 */

import * as THREE from 'three';
import {
    LEATHER_ROUGHNESS, LEATHER_METALNESS,
    WOOD_ROUGHNESS, WOOD_METALNESS,
    PAPER_ROUGHNESS, PAPER_METALNESS,
    PAPER_COLOR,
} from './constants.js';


const TEXTURE_BASE = 'assets/textures';
const loader = new THREE.TextureLoader();


/**
 * Near-pure function, general. (Network I/O)
 * Loads a texture from a URL and returns a promise.
 *
 * @param {string} url - Texture file URL
 * @returns {Promise<THREE.Texture>}
 *
 * @example
 * // await loadTexture('assets/textures/leather/Leather007_1K-JPG_Color.jpg')
 */
function loadTexture(url) {
    return new Promise((resolve, reject) => {
        loader.load(url, resolve, undefined, reject);
    });
}


/**
 * Pure function, general.
 * Converts RGB (0-255) to HSL. Returns [h (0-360), s (0-1), l (0-1)].
 *
 * @param {number} r - Red 0-255
 * @param {number} g - Green 0-255
 * @param {number} b - Blue 0-255
 * @returns {[number, number, number]} [h, s, l]
 *
 * @example
 * // rgbToHsl(128, 0, 0) → [0, 1.0, 0.251]
 */
function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
    return [h * 360, s, l];
}


/**
 * Pure function, general.
 * Converts HSL to RGB. Returns [r, g, b] each 0-255.
 *
 * @param {number} h - Hue 0-360
 * @param {number} s - Saturation 0-1
 * @param {number} l - Lightness 0-1
 * @returns {[number, number, number]} [r, g, b]
 *
 * @example
 * // hslToRgb(0, 1, 0.5) → [255, 0, 0]
 */
function hslToRgb(h, s, l) {
    h /= 360;
    if (s === 0) {
        const v = Math.round(l * 255);
        return [v, v, v];
    }
    const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [
        Math.round(hue2rgb(p, q, h + 1/3) * 255),
        Math.round(hue2rgb(p, q, h) * 255),
        Math.round(hue2rgb(p, q, h - 1/3) * 255),
    ];
}


/**
 * Near-pure function, general. (Creates canvas — minor DOM side effect)
 * Creates a hue-shifted variant of a texture image.
 * Shifts the hue of every pixel by the specified amount and adjusts
 * saturation and lightness.
 *
 * @param {THREE.Texture} baseTexture - Source texture (must have .image loaded)
 * @param {number} hueShift - Hue rotation in degrees
 * @param {number} satMult - Saturation multiplier (1.0 = no change)
 * @param {number} lightAdd - Lightness addition (-0.5 to 0.5)
 * @returns {THREE.CanvasTexture} New texture with shifted colors
 *
 * @example
 * // createHueShiftedTexture(leatherColor, 120, 1.0, -0.05)
 * // → texture shifted 120° hue, slightly darker
 */
export function createHueShiftedTexture(baseTexture, hueShift, satMult = 1.0, lightAdd = 0.0) {
    const img = baseTexture.image;
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    for (let i = 0; i < data.length; i += 4) {
        const [h, s, l] = rgbToHsl(data[i], data[i+1], data[i+2]);
        const newH = (h + hueShift) % 360;
        const newS = Math.max(0, Math.min(1, s * satMult));
        const newL = Math.max(0, Math.min(1, l + lightAdd));
        const [r, g, b] = hslToRgb(newH < 0 ? newH + 360 : newH, newS, newL);
        data[i] = r;
        data[i+1] = g;
        data[i+2] = b;
    }

    ctx.putImageData(imageData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}


/**
 * Command, specific.
 * Loads all base PBR texture sets (leather, wood, paper).
 *
 * @returns {Promise<{
 *   leather: { color: THREE.Texture, normal: THREE.Texture, roughness: THREE.Texture },
 *   wood: { color: THREE.Texture, normal: THREE.Texture, roughness: THREE.Texture },
 *   paper: { color: THREE.Texture, normal: THREE.Texture, roughness: THREE.Texture },
 * }>}
 */
export async function loadBaseTextures() {
    const [
        leatherColor, leatherNormal, leatherRoughness,
        woodColor, woodNormal, woodRoughness,
        paperColor, paperNormal, paperRoughness,
    ] = await Promise.all([
        loadTexture(`${TEXTURE_BASE}/leather/Leather007_1K-JPG_Color.jpg`),
        loadTexture(`${TEXTURE_BASE}/leather/Leather007_1K-JPG_NormalGL.jpg`),
        loadTexture(`${TEXTURE_BASE}/leather/Leather007_1K-JPG_Roughness.jpg`),
        loadTexture(`${TEXTURE_BASE}/wood/Wood049_1K-JPG_Color.jpg`),
        loadTexture(`${TEXTURE_BASE}/wood/Wood049_1K-JPG_NormalGL.jpg`),
        loadTexture(`${TEXTURE_BASE}/wood/Wood049_1K-JPG_Roughness.jpg`),
        loadTexture(`${TEXTURE_BASE}/paper/Paper006_1K-JPG_Color.jpg`),
        loadTexture(`${TEXTURE_BASE}/paper/Paper006_1K-JPG_NormalGL.jpg`),
        loadTexture(`${TEXTURE_BASE}/paper/Paper006_1K-JPG_Roughness.jpg`),
    ]);

    /* Configure texture properties */
    for (const t of [leatherColor, woodColor, paperColor]) {
        t.colorSpace = THREE.SRGBColorSpace;
    }
    for (const t of [leatherColor, leatherNormal, leatherRoughness,
                      woodColor, woodNormal, woodRoughness,
                      paperColor, paperNormal, paperRoughness]) {
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
    }

    return {
        leather: { color: leatherColor, normal: leatherNormal, roughness: leatherRoughness },
        wood: { color: woodColor, normal: woodNormal, roughness: woodRoughness },
        paper: { color: paperColor, normal: paperNormal, roughness: paperRoughness },
    };
}


/**
 * Command, specific.
 * Creates a PBR wood material from the loaded wood textures.
 *
 * Mutates: creates THREE.MeshStandardMaterial.
 *
 * @param {{ color: THREE.Texture, normal: THREE.Texture, roughness: THREE.Texture }} woodTextures
 * @returns {THREE.MeshStandardMaterial}
 */
export function createWoodMaterial(woodTextures) {
    return new THREE.MeshStandardMaterial({
        map: woodTextures.color,
        normalMap: woodTextures.normal,
        roughnessMap: woodTextures.roughness,
        roughness: WOOD_ROUGHNESS,
        metalness: WOOD_METALNESS,
    });
}


/**
 * Command, specific.
 * Creates a unique PBR leather material for a specific book by hue-shifting
 * the base leather texture to the book's color.
 *
 * @param {{ color: THREE.Texture, normal: THREE.Texture, roughness: THREE.Texture }} leatherTextures
 * @param {{ hue: number, saturation: number, lightness: number }} bookColor - Target HSL
 * @returns {THREE.MeshStandardMaterial}
 */
export function createBookLeatherMaterial(leatherTextures, bookColor) {
    /* The base leather is brown (~30° hue). Shift to target hue. */
    const BASE_LEATHER_HUE = 30;
    const hueShift = bookColor.hue - BASE_LEATHER_HUE;
    const satMult = bookColor.saturation / 0.4;
    const lightAdd = bookColor.lightness - 0.25;

    const colorMap = createHueShiftedTexture(
        leatherTextures.color, hueShift, satMult, lightAdd,
    );

    return new THREE.MeshStandardMaterial({
        map: colorMap,
        normalMap: leatherTextures.normal,
        roughnessMap: leatherTextures.roughness,
        roughness: LEATHER_ROUGHNESS,
        metalness: LEATHER_METALNESS,
        side: THREE.DoubleSide,
    });
}
