/**
 * Pure data module, general.
 * All named constants for the Relto scene. No magic numbers anywhere else.
 */

// --- Bookshelf Dimensions (meters) ---
export const SHELF_WIDTH = 1.6;
export const SHELF_HEIGHT = 1.4;
export const SHELF_DEPTH = 0.30;
export const SHELF_BOARD_THICKNESS = 0.022;
export const SHELF_SIDE_THICKNESS = 0.035;
export const SHELF_BACK_THICKNESS = 0.012;
export const SHELF_ROWS = 2;
export const SHELF_VERTICAL_CENTER = 0.75;

// --- Book Dimensions (meters) ---
export const BOOK_HEIGHT = 0.28;
export const BOOK_WIDTH = 0.19;
export const BOOK_DEPTH_MIN = 0.040;
export const BOOK_DEPTH_MAX = 0.080;
export const BOOK_COVER_THICKNESS = 0.003;
export const BOOK_COVER_OVERHANG = 0.004;
export const BOOK_SPINE_RADIUS_FACTOR = 0.6;
export const BOOK_PAGE_INSET = 0.006;
export const BOOK_BEVEL_RADIUS = 0.001;
export const BOOK_BEVEL_SEGMENTS = 3;
export const BOOKS_PER_ROW = 8;
export const BOOK_SPACING = 0.005;
export const BOOK_HEIGHT_VARIATION = 0.03;
export const BOOK_DEPTH_VARIATION = 0.020;
export const BOOK_TILT_MAX_DEG = 3;

// --- Page Edge Detail ---
export const PAGE_LINE_COUNT = 40;
export const PAGE_LINE_COLOR = '#f5f0e0';
export const PAGE_LINE_SHADOW_COLOR = '#d4cbb8';

// --- Page Fan (spine-attached, sqrt(t)·e^(-t) profile) ---
export const PAGE_FAN_COUNT = 20;               // pages per side
export const PAGE_FAN_WIDTH_SEGS = 20;           // width subdivisions per page (more = smoother curves)
export const PAGE_FAN_T_MAX = 3.0;               // parameter range for sqrt*exp curve (controls shape)
export const PAGE_FAN_FULL_ANGLE = Math.PI / 3;  // openAngle at which fan fully deploys (60°)
export const PAGE_FAN_AMPLITUDE = 0.04;          // max z-displacement of innermost page at full open (meters)
export const PAGE_FAN_HINGE_MARGIN = 0.05;       // don't attach pages exactly at the hinge (0=back, 1=front)

// --- Camera ---
export const CAMERA_FOV = 45;
export const CAMERA_NEAR = 0.01;
export const CAMERA_FAR = 50;
export const CAMERA_POSITION = [0, 0.75, 2.0];
export const CAMERA_LOOK_AT = [0, 0.75, 0];

// --- Lighting ---
export const AMBIENT_LIGHT_COLOR = 0xfff5e6;
export const AMBIENT_INTENSITY = 0.3;
export const KEY_LIGHT_COLOR = 0xffe4c4;
export const KEY_LIGHT_INTENSITY = 2.0;
export const KEY_LIGHT_POSITION = [2.0, 2.5, 3.0];
export const FILL_LIGHT_COLOR = 0xc4d4ff;
export const FILL_LIGHT_INTENSITY = 0.6;
export const FILL_LIGHT_POSITION = [-2.0, 2.0, 2.0];
export const RIM_LIGHT_COLOR = 0xffd090;
export const RIM_LIGHT_INTENSITY = 0.8;
export const RIM_LIGHT_POSITION = [0, 2.5, -1.0];

// --- Shadows ---
export const SHADOW_MAP_SIZE = 2048;
export const SHADOW_BIAS = -0.0001;
export const SHADOW_NORMAL_BIAS = 0.02;

// --- Renderer ---
export const TONE_MAPPING_EXPOSURE = 1.4;
export const BACKGROUND_COLOR = 0x0a0a0f;
export const MAX_PIXEL_RATIO = 2;

// --- Post-processing ---
export const BLOOM_STRENGTH = 0.0;
export const BLOOM_RADIUS = 0.4;
export const BLOOM_THRESHOLD = 0.85;
export const BLOOM_STRENGTH_LINKING = 2.5;
export const DOF_FOCUS = 2.2;
export const DOF_APERTURE = 0.0;
export const DOF_MAX_BLUR = 0.01;
export const DOF_APERTURE_OPEN = 0.025;

// --- Animation Timing (seconds) ---
export const HOVER_SLIDE_DURATION = 0.3;
export const HOVER_SLIDE_DISTANCE = 0.03;
export const HOVER_GLOW_INTENSITY = 0.15;
export const BOOK_PULL_DURATION = 0.8;
export const BOOK_OPEN_DURATION = 1.0;
export const BOOK_CLOSE_DURATION = 0.6;
export const LINK_EFFECT_DURATION = 1.5;
export const COVER_OPEN_ANGLE = -Math.PI * 0.85;

// --- Materials ---
export const LEATHER_ROUGHNESS = 0.75;
export const LEATHER_METALNESS = 0.0;
export const PAPER_ROUGHNESS = 0.9;
export const PAPER_METALNESS = 0.0;
export const WOOD_ROUGHNESS = 0.7;
export const WOOD_METALNESS = 0.0;
export const PAPER_COLOR = 0xf5efe0;

// --- Book Colors (HSL: hue 0-360, saturation 0-1, lightness 0-1) ---
// Lightness 0.30-0.45 produces visible leather colors under PBR lighting.
// Below 0.25 everything looks black; above 0.50 looks washed out.
export const BOOK_COLORS = [
    { hue: 0,   saturation: 0.65, lightness: 0.35 },  // deep crimson
    { hue: 345, saturation: 0.55, lightness: 0.30 },  // burgundy
    { hue: 220, saturation: 0.55, lightness: 0.32 },  // navy blue
    { hue: 145, saturation: 0.50, lightness: 0.30 },  // forest green
    { hue: 25,  saturation: 0.65, lightness: 0.38 },  // burnt orange
    { hue: 185, saturation: 0.45, lightness: 0.32 },  // dark teal
    { hue: 30,  saturation: 0.50, lightness: 0.30 },  // chocolate brown
    { hue: 270, saturation: 0.45, lightness: 0.32 },  // midnight purple
    { hue: 10,  saturation: 0.55, lightness: 0.40 },  // rust red
    { hue: 210, saturation: 0.15, lightness: 0.42 },  // slate gray
    { hue: 155, saturation: 0.50, lightness: 0.35 },  // emerald
    { hue: 40,  saturation: 0.55, lightness: 0.35 },  // golden brown
    { hue: 0,   saturation: 0.05, lightness: 0.28 },  // charcoal
    { hue: 230, saturation: 0.50, lightness: 0.35 },  // sapphire
    { hue: 80,  saturation: 0.35, lightness: 0.34 },  // olive
    { hue: 355, saturation: 0.50, lightness: 0.28 },  // oxblood
];
