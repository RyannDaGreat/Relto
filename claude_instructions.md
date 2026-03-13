# Relto — Myst-Inspired 3D Linking Book Hub

## What Is This?

Relto is a personal web hub that presents Ryan Burgert's projects as leather-bound "linking books" on a hyper-realistic 3D wooden bookshelf, inspired by Myst Online: Uru Live. Each book links to a different project website. The interaction mimics Myst's linking books: hover a book to slide it out, click to pull it to center and open it, see D'ni-styled parchment pages with a project preview ("linking panel"), click the panel to navigate with a linking sound effect and visual transition.

The name "Relto" comes from the player's personal hub Age in Uru — a small floating island with a bookshelf that links to all other Ages.

## Glossary

- **Relto**: The project name. In Uru, it's the player's personal Age (world) that acts as a hub. Here, it's a web-based hub linking to all projects.
- **Linking book**: In Myst lore, a physical book containing a portal ("linking panel") to another world. Here, each 3D book links to a web project.
- **Linking panel**: The right page of an open linking book showing a preview of the destination. In-game it's an animated window; here it's a screenshot of the project website. Clicking it navigates there.
- **D'ni**: The fictional civilization from Myst. Their angular/curved writing system is used as decorative text on book pages.
- **Age**: In Myst terminology, a world/dimension accessible through a linking book. Each project is an "Age."
- **PBR**: Physically-Based Rendering — material system using albedo, normal, roughness, and AO maps for realistic surfaces.
- **Spine**: The bound left edge of a book visible when shelved. Must be slightly rounded (not flat) and show the book's title.
- **Page fan**: A single BufferGeometry containing N page strips that fan out from the spine when open. Each page attaches to the spine surface and follows a sqrt(t)·e^(-t) curve profile. Two fans per book (right and left).
- **Page block**: (LEGACY TERM) The old rigid box geometry for pages. Replaced by page fans.
- **Dump**: A self-contained, portable project directory in ~/CleanCode/Dumps/. This project IS a dump.
- **Sub-dump**: A git-tracked subdirectory that may later be extracted as its own dump (e.g., ultra-fast-image-gen).
- **Bulldog Critic mode**: Infinite refinement mode — keep iterating on visual quality, never settle, use VLM to critique and improve.

## Project Intent / Problem Statement

Ryan maintains ~16 web projects scattered across GitHub Pages and other hosts. His current 404 page lists them as plain links. Relto replaces this with an immersive, skeuomorphic 3D experience that makes discovering and navigating between projects feel like exploring a Myst bookshelf.

The bar is HIGH. This must look hyper-realistic — real leather textures with worn edges, real paper with fiber detail, real wood with grain and AO, proper lighting and shadows. Books are NOT cubes. They have beveled edges, rounded spines, visible page edges, covers that are larger than the page block, and spines that deform when opening.

## Technology Stack

| Concern | Technology | Source |
|---|---|---|
| 3D Engine | Three.js (latest) | CDN via importmap |
| Animation | GSAP 3 | CDN |
| Post-processing | Three.js EffectComposer + UnrealBloomPass + BokehPass (DoF) | Three.js addons |
| Audio | Web Audio API | Native |
| Module loading | ES Modules + `<script type="importmap">` | Native |
| Reference imagery | ultra-fast-image-gen (sub-dump) | Local |
| Screenshot capture | Puppeteer | npm (dev tool) |
| Visual QA | Puppeteer screenshots + VLM critique | Dev workflow |

No build step. No npm for production. No React. Vanilla JS + CDN libs. Static site deployable to GitHub Pages.

## Architecture / File Structure

```
Relto/
├── claude_instructions.md       # This manifest
├── concerns.md                  # Historical bug/progress log
├── .claude_todo.md              # TODO sync file
├── .gitignore
├── index.html                   # Entry point: importmap, CSS vars, canvas
├── books.json                   # Book definitions (title, URL, color, etc.)
├── js/
│   ├── main.js                  # Init scene, load data, start render loop
│   ├── constants.js             # ALL named constants (no magic numbers anywhere)
│   ├── scene.js                 # Three.js scene, camera, lights, renderer, post-processing
│   ├── bookshelf.js             # Wooden bookshelf geometry (shelves, sides, trim)
│   ├── books-manager.js         # Creates/manages all 16 books from books.json
│   ├── textures.js              # PBR texture loading + Canvas2D hue-shifting for leather variants
│   ├── interaction.js           # Raycaster + state machine (hover/click/extract/center/open/close/return)
│   ├── animation.js             # GSAP animation pipeline (all book transition stages)
│   ├── interior-pages.js        # Procedural Canvas2D interior page textures (parchment, D'ni, linking panel)
│   ├── geometry/
│   │   ├── book-geometry.js     # [ACTIVE] Book assembly + Hermite spine + setBookOpenAngle
│   │   ├── page-fan.js          # [ACTIVE] Spine-attached page fan (create + update per frame)
│   │   ├── cover-shell.js       # [UNUSED] Alternative cover shell with morph targets
│   │   ├── cover.js             # [UNUSED] Book cover geometry (beveled ExtrudeGeometry)
│   │   ├── page-block.js        # [UNUSED] Rigid page block geometry
│   │   ├── spine.js             # [UNUSED] Alternative spine with morph targets
│   │   └── book-assembly.js     # [UNUSED] Alternative assembly approach
│   ├── audio.js                 # [NOT YET CREATED] Web Audio API sound manager
│   └── effects.js               # [NOT YET CREATED] Linking transition: bloom, ripple, DoF, fade
├── assets/
│   ├── textures/
│   │   ├── leather/             # ambientCG Leather007 4K PBR (Color, NormalGL, Roughness)
│   │   ├── wood/                # ambientCG Wood049 4K PBR (Color, NormalGL, Roughness)
│   │   └── paper/               # ambientCG Paper006 1K PBR (Color, NormalGL, Roughness)
│   └── reference/               # Reference images (Relto bookshelf, linking books)
├── tools/
│   ├── multiview_test.js        # Puppeteer: multi-viewpoint screenshots at various open angles
│   ├── page_fan_test.js         # Puppeteer: page fan interaction test (programmatic open/close)
│   ├── close_up_test.js         # Puppeteer: close-up screenshots of open book
│   ├── interaction_test.js      # Puppeteer: automated interaction flow testing
│   └── visual_test.js           # Puppeteer: scene capture for visual QA
└── ultra-fast-image-gen/        # Sub-dump: AI image gen for reference imagery/textures
```

## Current Status

**Tasks completed**: #1 (scaffold), #2 (bookshelf geometry), #3 (book geometry), #4 (CC0 PBR textures downloaded), #5 (texture variant pipeline), #6 (books-manager), #7 (interaction system), #8 (GSAP animations), #9 (interior pages), #17 (interior textures), spine-attached page fan, spine tangent magnitude fix, multi-viewpoint testing.

**What is working now:**
- PBR textures: wood bookshelf with grain, leather books with hue-shifted per-book colors
- Full animation pipeline: hover slide → extract → center → open → close → return → insert
- Interaction state machine: hover detection, click-to-extract, escape/click-outside to close
- 16 books placed on shelf from books.json with unique hue-shifted leather materials
- **Spine**: Hermite cubic spline with `m = 4r·cos(α/2)` tangent scaling, rebuilt each frame
  - No zigzag at wide angles, smooth semicircle→straight line transition
- **Page fan geometry**: Spine-attached model with closed→open blend
  - Each page attaches to a specific point ON the spine Hermite curve
  - Pages exit perpendicular to spine tangent, follow sqrt(t)·e^(-t) curve profile
  - Smooth blend: flat stack (closed) → spine-attached with displacement (open)
  - 20 pages × 20 width segments per side, per-frame vertex update
  - Both fans are direct children of bookGroup (not in frontHalf)
- Interior page textures visible on innermost page when open (linking panel + D'ni text)
- Multi-viewpoint Puppeteer testing (front, side, top, 3/4, angle progression)

**Known Issues (active):**
- Wood texture tiles too many times across shelf width — need larger scale or 4K textures
- Book leather is too dark and monotonous — needs brightness adjustment, patterns, embossing
- Left interior page (D'ni text) hidden behind swung cover — only right page visible
- Page fan bottom edges show jagged silhouette when viewed edge-on from the side (cosmetic)

## Book Geometry Requirements (CRITICAL — NOT CUBES — DEFORMABLE MESH)

Books must have realistic geometry with deformable meshes. This is non-negotiable. A book is NOT a box. It has compound curvature, varying thickness, and deforms dynamically when opened.

### Why Deformable Mesh?

Static rectangles/boxes cannot represent a book because:
- The spine is a curved surface that changes curvature when the book opens
- Opening creates a V-shaped gap under the spine as the two halves separate
- Pages fan and curve, not hinge rigidly
- The spine leather/cloth stretches to accommodate the opening angle
- Without deformation, the book looks like a cardboard prop, not a real object

### Real Bookbinding Anatomy (Reference)

The leather/cloth covering is ONE continuous piece wrapping: back cover exterior → spine → front cover exterior. The key insight: there is no separate "spine piece" — the spine is just the covering material stretched over the rounded text block spine, with no rigid board underneath.

**Cross-section (top-down view, closed book, outside → inside):**
```
Back cover leather (~1mm) | Board (~2.5mm) | Endpaper | [pages] | Endpaper | Board (~2.5mm) | Front cover leather (~1mm)
                                                  ↑
                                            Spine area: leather wraps over rounded page block spine
                                            No board here — just leather over glued page edges
```

**French groove / joint**: A ~3mm wide groove between the cover board edge and the spine. This is the hinge — only flexible material here, no board. This is where the cover pivots when opening.

**Raised bands**: 4-5 horizontal ridges on the spine from sewing cords underneath (~1-2mm diameter). Decorative and structural.

**Headbands/tailbands**: Decorative cloth/thread at top and bottom of spine (~1-2mm wide).

**Key measurements for geometry:**
| Component | Size |
|---|---|
| Cover board thickness | 2.5mm |
| Cover material thickness | 0.5-1.0mm |
| Total cover assembly | ~4mm per side |
| French groove width | ~3mm |
| Raised band diameter | 1-2mm |
| Spine curve radius | bookDepth/2 (varies) |
| Cover overhang past pages | 3-5mm on three sides |

**Opening deformation:**
- Rounded spine flattens as covers open
- At ~180°, spine is flat; past 180° it can invert
- Gap opens between text block spine and case spine
- French groove compresses/bends as board rotates
- Covering material creases along groove line

### Geometry Approach: Separate Spine + Covers + Page Fans

**ACTUAL IMPLEMENTATION** (not the originally-planned unified shell — that was abandoned for simplicity):

The book is built from separate meshes in a parent-child hierarchy. The spine is the only deforming mesh — it's rebuilt each frame as a Hermite spline strip. Covers are rigid BoxGeometry boards, one fixed (back) and one rotating (front). Page fans are BufferGeometry with per-frame vertex updates.

**Why separate meshes instead of unified shell:**
- Simpler to implement and debug — each part can be inspected independently
- Spine deformation via geometry rebuild is more robust than morph targets for this use case
- Page fans need independent vertex control (spine-attached model)
- Draw call count is low enough (5 meshes per book, 2 material groups per fan)

**NOTE**: The "Unified Cover Shell" with morph targets described in earlier planning was never implemented.
The cover-shell.js, cover.js, spine.js, page-block.js, book-assembly.js files in js/geometry/ are UNUSED
legacy attempts from earlier iterations. The ACTIVE files are book-geometry.js and page-fan.js.

**Mesh components (5 meshes per book):**

```
bookGroup
  ├── spine (Mesh — Hermite spline strip, rebuilt each frame)
  ├── backHalf (Group — fixed, no rotation, identity transform)
  │   ├── backCover (Mesh — flat board BoxGeometry)
  │   └── rightFan (Mesh — spine-attached page fan, materials: [interiorRightMat, paperMat])
  ├── leftFan (Mesh — spine-attached page fan, materials: [interiorLeftMat, paperMat])
  └── frontHalf (Group — ROTATES around Y at spine edge)
      └── frontCover (Mesh — flat board BoxGeometry)
```

leftFan is a direct child of bookGroup (not frontHalf) because its vertex positions are
computed in bookGroup coords by updatePageFanPositions(). rightFan is in backHalf, which
has identity transform (backHalf coords = bookGroup coords) so this works the same way.
The frontHalf only rotates the front cover; page fan positions are driven by the spine.

1. **Spine** — Hermite cubic spline strip (the ONLY deforming mesh)
   - Rebuilt each frame with current openAngle
   - When closed: semicircle bulging toward -X. When open: flattens to straight line.
   - **Tangent magnitude**: m = 4 × spineRadius × cos(openAngle / 2)
     - At openAngle=0: m=4r (semicircle approximation). At openAngle=π: m=0 (straight line).
     - This eliminates the zigzag that occurred with constant m=4r at wide angles.
     - The cos(α/2) scaling smoothly interpolates between semicircle and straight line.
   - Material: PBR leather (shared with covers)

2. **Back Cover / Front Cover** — flat BoxGeometry boards
   - Back cover fixed in backHalf. Front cover in frontHalf (rotates with it).
   - Material: PBR leather

3. **Right Fan / Left Fan** — page fan BufferGeometry (spine-attached model)
   - Each fan: 20 page strips × 20 width segments × 2 faces × 2 height rows = 3360 vertices
   - Pages attach to specific points ON the spine Hermite curve
   - 2 material groups per fan:
     - Group 0: page 0 outward face (interior texture — linking panel or D'ni text)
     - Group 1: everything else (cream paper)
   - Vertex positions updated in-place each frame (no geometry recreation)
   - When closed: all pages flat and stacked (solid block). When open: wing-shaped fan.

### Page Fan Equations (CRITICAL — DO NOT LOSE)

The page displacement profile is `sqrt(t) · e^(-t)` (steep rise near spine, exponential
decay toward fore-edge). This profile determines how much each page curves away from
its exit line at each point along its width.

**Base curve profile:**
```
displacement(t) = A_i × sqrt(t) × e^(-t)
```
where `t ∈ [0, T_MAX]` is the parameter along the page width, and `A_i` is per-page amplitude.

**Derivative (for normal computation):**
```
d/dt[sqrt(t) × e^(-t)] = e^(-t) × (1 - 2t) / (2×sqrt(t))
```

**Key properties:**
- At t=0: displacement=0 (page starts on spine), derivative→∞ (perpendicular exit)
- Peak displacement at t=0.25 (quarter of the way along the page)
- Exponential decay ensures pages are flat at the fore-edge
- Per-page amplitude A_i = A_max × (1 - pageFrac) — inner pages curve most

**Historical note**: An earlier version used general offset curves (offsetting the base
curve by distance D for each page). That model was abandoned because it didn't attach
pages to the spine surface. The offset curve equations are preserved in concerns.md
for reference.

**Implementation status: Spine-attached model with closed→open blend (IMPLEMENTED)**

Pages attach directly to the spine Hermite curve. Each page starts at a specific
point ON the spine surface, exits perpendicular to the spine tangent, and follows
the sqrt(t)·e^(-t) curve profile.

**Architecture:**
- Both fans (rightFan, leftFan) are direct children of bookGroup (NOT in frontHalf)
- This allows computing all page positions in bookGroup coordinates from spine geometry
- The frontHalf only contains the front cover (which rotates); pages are computed from spine

**Spine attachment:**
- Right fan: spine parameter t from 0.5 (midpoint, innermost) to HINGE_MARGIN (near back hinge, outermost)
- Left fan: spine parameter t from 0.5 (midpoint, innermost) to 1-HINGE_MARGIN (near front hinge, outermost)
- At each t_i: attachment point = hermite(t_i), exit direction = CW perpendicular to tangent

**Per-page curve:**
1. Exit direction from spine: ex, ez = (tz, -tx) / |tangent| (CW perpendicular)
2. Displacement perpendicular to exit: right fan → CCW rotation (toward +Z), left fan → CW rotation (toward -Z)
3. Amplitude: A_i = A_max × (1 - pageFrac), where A_max = AMPLITUDE × blend
4. Position: (ax + xAlong × ex + zDisp × dispX, az + xAlong × ez + zDisp × dispZ)

**Closed→open blend:**
- blend = min(1, openAngle / PAGE_FAN_FULL_ANGLE)
- blend=0 (closed): pages at flat stacked positions (solid block appearance)
  - Right fan flat: x = ix×ds, z = -pageFrac × pageThicknessHalf
  - Left fan flat: frontHalf-local positions transformed by openAngle rotation
- blend=1 (open): pages at spine-attached positions with sqrt*exp displacement
- final = lerp(flat, open, blend)

4. **Wispy Loose Pages** (LATER — polish phase, lower priority)
   - A few individual thin page meshes that aren't flush with the page fan
   - Slightly offset/curled, giving the impression of a book with many loose pages
   - **This is a LATER task — after everything else works**

### Edge Detail (page lines on edges) — NOT YET IMPLEMENTED

Looking at a closed book from the right (fore-edge), you should see ~40-60 thin horizontal lines representing individual page sheets. Planned approach:
- A **normal map** on the page fan's fore-edge vertices: horizontal ridges with slight shadowing
- Generated procedurally in Canvas2D: alternating light/dark lines with slight random variation
- The lines must be PARALLEL to the covers (horizontal when the book stands upright)
- Currently the page fan shows individual page strips when closed, which provides some edge detail naturally

### Cover Bevel Detail

Real book covers have rounded edges from wear and from the binding process:
- **Bevel radius**: ~1mm
- **Bevel segments**: 3 (smooth enough without excessive geometry)
- Implemented via `ExtrudeGeometry` with bevel parameters, or by constructing BufferGeometry with chamfered edge vertices
- The bevel catches light differently than flat surfaces, giving the cover a realistic 3D presence
- Bevels are more pronounced on well-worn books (higher wear level → larger bevel radius)

### Opening Animation Deformation Sequence

The book opens via `setBookOpenAngle(bookGroup, openAngle)` which:
1. Rotates frontHalf (front cover only)
2. Rebuilds spine geometry (Hermite spline with current openAngle)
3. Updates both page fan vertex positions (spine-attached + blend)

**Stage 1: Pull from shelf** (0.0s - 0.3s)
- Entire book group translates forward (Z+)
- No deformation yet

**Stage 2: Move to center + rotate** (0.3s - 1.0s)
- Book group moves to camera center
- Rotates to face camera straight-on
- Still closed, no deformation

**Stage 3: Cover opens** (1.0s - 2.0s)
- `setBookOpenAngle()` called each frame via GSAP proxy tween
- Front cover rotates around spine hinge (frontHalf.rotation.y = -openAngle)
- Spine geometry rebuilt: Hermite spline flattens from semicircle to straight line
- Page fans transition from flat stack to spine-attached wing shape
- Interior pages (material group 0 on innermost page) become visible

**Stage 4: Pages settle** (2.0s - 2.2s)
- Subtle bounce/settle on the open pages
- Interior page content fully visible
- DoF blur activates on background

### Spine Geometry (Hermite Cubic Spline)

The spine is rebuilt each frame as a Hermite cubic spline strip (NOT morph targets).

**Hermite parameters:**
- Endpoints: (0, y, -spineRadius) to (0, y, +spineRadius) — always fixed
- Back hinge tangent: (-m, 0) — toward -X (spine bulge direction)
- Front hinge tangent: (cos(α)×m, sin(α)×m) — rotates with front cover
- Tangent magnitude: `m = 4 × spineRadius × cos(openAngle / 2)`

**Behavior:**
- At openAngle=0: m=4r → semicircle bulging toward -X (closed spine)
- At openAngle=π: m=0 → straight line from -r to +r (flat open)
- The cos(α/2) scaling eliminates the S-curve zigzag at wide angles
- Both inner and outer surfaces generated (leather thickness offset along normals)

### Spine Bands

Real hardcover books have 4-5 horizontal raised ridges on the spine called "spine bands" or "raised bands." These are remnants of the cords used in traditional bookbinding.

- Each band is a slight raised ridge (~1mm height, ~3mm width)
- Evenly spaced along the spine height
- Implemented as: geometry ridges in the spine BufferGeometry OR normal map bumps
- Spine bands catch light and shadow, adding significant realism
- They also serve as visual dividers for the spine text layout

## Book Texture Factory (Build-Time Pipeline)

The book texture pipeline is a **build-time tooling system** (not runtime). It's a factory that takes inputs and generates finalized book texture assets. During serving, we use pre-baked textures — the factory is for authoring/iterating.

### Factory Inputs (per book)

| Input | Type | Description |
|---|---|---|
| `icon` | SVG (from Iconify or custom) | The book's thematic emblem/glyph |
| `website_url` | URL | The project URL (for screenshot capture) |
| `leather_color` | HSL | Base color for the leather |
| `material_type` | enum | `smooth_leather`, `tooled_leather`, `distressed_leather`, `cloth`, `mixed` |
| `embossing_pattern` | enum/config | Geometric border type, corner ornament style |
| `spine_text` | string | Title text for the spine |
| `spine_font` | string | Font family for spine text |
| `metallic_color` | enum | `gold`, `silver`, `copper` for foil text |
| `wear_level` | float 0-1 | How aged/worn the book looks |
| `prompt` | string (optional) | For AI image gen (ultra-fast-image-gen) to create custom decorative elements |

### Factory Outputs (per book)

| Output | File | Description |
|---|---|---|
| Cover albedo | `assets/books/{id}/cover_albedo.jpg` | Full leather cover with embossing, icon, borders |
| Cover normal | `assets/books/{id}/cover_normal.jpg` | Normal map with leather grain + embossing depth |
| Cover roughness | `assets/books/{id}/cover_roughness.jpg` | Roughness variation (smooth on raised, rough in grain) |
| Spine albedo | `assets/books/{id}/spine_albedo.jpg` | Spine with text, bands, color |
| Spine normal | `assets/books/{id}/spine_normal.jpg` | Spine normal with bands and text depth |
| Page edge normal | `assets/books/{id}/page_edge_normal.jpg` | Horizontal page lines |
| Interior left | `assets/books/{id}/interior_left.jpg` | D'ni text page |
| Interior right | `assets/books/{id}/interior_right.jpg` | Linking panel with screenshot |
| Screenshot | `assets/books/{id}/screenshot.jpg` | Website screenshot for linking panel |

### Factory Pipeline Steps

1. **Base texture**: Load base leather/cloth PBR set from `assets/textures/base/`
2. **Hue shift**: Apply hue/saturation/lightness shift for the book's color via Canvas2D
3. **Icon processing**: Fetch SVG from Iconify API → rasterize → apply treatment:
   - **Leather imprint**: Emboss into the surface (add to normal map, darken/lighten albedo)
   - **Ink stamp**: Dark ink with slight bleed/aging around edges
   - **Scratched/etched**: Light scratches revealing lighter leather underneath
   - **Gold foil**: Metallic gold/silver/copper fill with highlight/shadow
   - Treatment selected per-book based on material type and artistic identity
4. **Embossing pattern**: Generate geometric borders, corner ornaments, central medallion via Canvas2D vector drawing → composite onto albedo + normal map
5. **Wear application**: Apply wear mask (procedural Perlin noise + edge-concentrated gradient):
   - Darken corners and spine top/bottom
   - Add scuff marks (random streaks)
   - Fade areas where hands grip
   - Intensity controlled by `wear_level`
6. **Spine rendering**: Separate canvas for spine face:
   - Base leather color
   - Spine bands (raised ridges) → normal map bumps
   - Title text with metallic foil effect
   - Decorative dividers above/below title
7. **Normal map generation**: For embossing/imprint effects:
   - Convert height map (emboss pattern grayscale) to normal map via Sobel filter
   - Blend with base leather normal map
8. **Screenshot capture**: Puppeteer visits URL → 800×600 screenshot → crop/resize to texture
9. **Interior pages**: Compose D'ni text page + linking panel page
10. **Output**: Save all textures to `assets/books/{id}/`

### Iconify Integration

- **Source**: Iconify API (`https://api.iconify.design/{prefix}/{name}.svg`)
- **Icon sets to explore**: Material Design Icons, Phosphor, Tabler, Lucide, Game Icons (game-icons.net has fantasy/RPG icons!)
- **Per-book icon selection**: Choose icons that represent the project's theme:
  - MotionV2V → motion/video icon
  - Camera Stars → star/camera icon
  - rp → code/terminal icon
  - etc.
- **Post-processing is MANDATORY**: Raw SVG icons slapped onto leather look terrible. They must be treated to look like they belong:
  - Leather imprint: subtract from normal map height, slight color change in albedo
  - Gold stamping: metallic gradient fill, shadow/highlight offset
  - Ink stamp: dark color with irregular edges (erosion/dilation), slight smudging
  - Aged etching: fine lines only, no fill, with leather showing through

### File Structure for Factory

```
tools/
├── book-factory/
│   ├── factory.js              # Main pipeline: takes config, outputs textures
│   ├── hue-shift.js            # Canvas2D hue/sat/light shifting
│   ├── icon-fetch.js           # Fetch SVG from Iconify, rasterize
│   ├── icon-treatment.js       # Apply emboss/stamp/etch/foil treatment to icon
│   ├── embossing-patterns.js   # Geometric border/corner/medallion generators
│   ├── wear-generator.js       # Procedural aging/wear effects
│   ├── spine-renderer.js       # Spine text + bands + decoration
│   ├── normal-map-gen.js       # Height map → normal map conversion (Sobel)
│   ├── interior-renderer.js    # D'ni page + linking panel composition
│   ├── screenshot.js           # Puppeteer website screenshot capture
│   └── book-configs.js         # Per-book configuration (icon, colors, etc.)
├── capture_screenshots.js      # Batch screenshot capture for all projects
├── download_textures.sh        # Download CC0 base textures
└── visual_qa.js                # Puppeteer scene capture for VLM review
```

### Current Texture Pipeline (Runtime)

The current implementation uses **runtime Canvas2D hue-shifting** (not pre-baked). This will eventually migrate to the build-time factory above, but for now:

1. **Base PBR textures loaded**: ambientCG CC0 textures from `assets/textures/` — Leather007 4K, Wood049 4K (Color, NormalGL, Roughness maps each), Paper006 1K
2. **Per-book leather variants**: `js/textures.js` loads the base leather Color map into a Canvas2D, applies HSL hue-shifting to produce a unique color per book, then creates a new `THREE.CanvasTexture` from the result
3. **Normal and roughness maps**: shared across all books (not hue-shifted — same leather grain for all)
4. **Wood textures**: applied to bookshelf geometry with repeat tiling
5. **Paper textures**: applied to page fan geometry (material group 1 = cream paper)

This approach is fast enough for 16 books but produces monotonous results — all books have the same leather pattern, just color-shifted. The build-time factory (above) will replace this with unique per-book cover designs, embossing, icons, and wear patterns.

Color distribution for 16 books:
- Deep crimson, burgundy, navy blue, forest green, burnt orange, dark teal, chocolate brown, midnight purple, rust red, slate gray, emerald, golden brown, charcoal, sapphire, olive, oxblood

## Per-Book Artistic Identity (CRITICAL — NOT JUST COLOR)

Each book represents a unique world/Age. Color alone is NOT sufficient. Every book must have its own visual theme reflecting its project's nature. This includes:

1. **Cover material variant**: Not all leather. Some could be:
   - Smooth polished leather (premium feel)
   - Rough/distressed leather (aged, adventurous)
   - Tooled leather (embossed patterns pressed into the surface)
   - Cloth-bound (linen or canvas texture)
   - Mixed media (leather spine + cloth boards)

2. **Decorative embossing/debossing**: Each cover gets unique patterns:
   - Geometric borders (lines, rectangles, nested frames)
   - Corner ornaments (floral, Celtic, D'ni-inspired)
   - Central medallion or crest
   - Spine bands (raised horizontal ridges on the spine — 4-5 per book)

3. **Spine design**: Each spine is its own miniature artwork:
   - Title in unique font/style (some serif, some sans, some ornate)
   - Gold, silver, or copper foil text (different metallic for each)
   - Decorative dividers above and below title
   - Some spines have small emblems or symbols
   - Spine bands at regular intervals (raised bumps, characteristic of old binding)

4. **Wear patterns**: Each book ages differently:
   - Some pristine (newer projects)
   - Some heavily worn (older projects like `rp`)
   - Wear concentrated on edges, corners, spine top/bottom
   - Faded areas where hands grip
   - Slight warping on well-used books

5. **Thematic identity per book** (each is a world):

| Book | Color | Material | Embossing Theme | Spine Style | Wear Level |
|---|---|---|---|---|---|
| MotionV2V | Deep crimson | Smooth leather | Flowing motion lines, wave patterns | Gold serif, "MotionV2V" | Light |
| Pixel Aligner | Burgundy | Tooled leather | Grid/pixel pattern border, alignment crosshairs | Silver sans-serif | Light |
| BatchPatch | Navy blue | Cloth-bound | Tessellating patch shapes, quilt-like pattern | Copper serif | Medium |
| MAGICK | Forest green | Distressed leather | Arcane circles, star symbols, mystical sigils | Gold ornate script | Heavy |
| Camera Stars | Burnt orange | Smooth leather | Star burst pattern, lens flare emboss | Gold serif | Light |
| Warped Noise | Dark teal | Mixed (leather spine + cloth) | Organic warped curves, noise-like swirls | Silver italic | Medium |
| BirdsEye | Chocolate brown | Tooled leather | Topographic contour lines, aerial view pattern | Copper bold | Heavy |
| VoiceThing | Midnight purple | Smooth leather | Sound wave forms, concentric circles | Silver thin serif | Light |
| CommonSource | Rust red | Distressed leather | Branching tree/graph pattern, nodes & edges | Gold monospace | Heavy |
| rp | Slate gray | Heavy distressed leather | Dense utility symbols, Swiss Army-style icons | Gold bold sans | Very heavy |
| Figures | Emerald | Smooth leather | Geometric figure outlines, mathematical curves | Gold serif | Light |
| Images | Golden brown | Tooled leather | Camera/frame border, picture-within-picture | Copper ornate | Medium |
| DiskVis | Charcoal | Cloth-bound | Concentric rings (disk), radial segments | Silver monospace | Medium |
| Lab in a Cube | Sapphire | Smooth leather | Wireframe cube, scientific notation symbols | Gold thin serif | Light |
| Warp Dither | Olive | Mixed (leather + cloth) | Dithering dot patterns, warped grid | Copper italic | Medium |
| IGST | Oxblood | Heavy tooled leather | Gaussian bell curves, tree branch structure | Gold serif | Medium |

6. **Cover texture pipeline** (per book):
   a. Start with base leather/cloth PBR texture
   b. Apply hue shift + saturation/lightness for the book's color
   c. Generate embossing pattern on a separate canvas (unique per book)
   d. Composite embossing onto the albedo (lighten/darken for raised/lowered areas)
   e. Generate matching normal map additions for embossing depth
   f. Apply wear mask (darkened edges, scuffs) with book-specific intensity
   g. Render spine text with appropriate metallic color + font
   h. Add spine bands as raised horizontal ridges (normal map + slight geometry)

7. **Inner page identity**: When opened, each book's D'ni page also reflects its theme:
   - Different D'ni glyph density (some sparse and elegant, some dense and technical)
   - Decorative border style matches the cover's embossing theme
   - Ink color varies (dark brown, black, dark blue, sepia)
   - Some pages have small illustrations or diagrams (hand-drawn style)

### Artistic Standards (NON-NEGOTIABLE)

- **No two books should be mistakable for each other** from any angle (spine, front, back)
- **The spine view is THE most important** since that's what users see first on the shelf
- **Every decorative element must be intentional** — no random noise masquerading as design
- **Metallic text must catch the light** differently from the leather surface (different roughness/metalness)
- **Wear must look natural** — concentrated at corners, spine top/bottom, and where hands grip
- **The overall shelf composition must be harmonious** — colors should be arranged for visual balance (not all warm colors together, not all dark together)
- **Reference Myst/Uru constantly** — these should feel like they belong on Relto's bookshelf

## Interaction Flow & Animation (DETAILED)

### State Machine
```
IDLE → (hover book) → HOVERING
HOVERING → (click book) → EXTRACTING
HOVERING → (unhover) → IDLE
EXTRACTING → (extraction done) → CENTERING
CENTERING → (centering done) → OPENING
OPENING → (open done) → OPEN
OPEN → (click linking panel) → LINKING
OPEN → (click outside / press Escape) → CLOSING
CLOSING → (close done) → RETURNING
RETURNING → (return done) → INSERTING
INSERTING → (insert done) → IDLE
LINKING → (effect done) → [navigate to URL]
```

### Animation Stages (Forward: Open)

**Stage 1: EXTRACTING — Pull perpendicular from shelf** (0.3s)
- Book translates PERPENDICULAR to the shelf face (straight Z+)
- CRITICAL: Must NOT intersect neighboring books during extraction
- Move far enough forward to clear adjacent books (~book depth + gap)
- No rotation, no deformation — pure translation
- Motion: ease-out (fast start, gentle stop)

**Stage 2: CENTERING — Move to camera-centered position** (0.6s)
- Book translates from extraction point to a display position near camera center
- Position: roughly centered in camera view but NOT smack against camera
  - Should be far enough to see 3D perspective of the book
  - Approximately 0.8m in front of camera, centered horizontally and vertically
- Book rotates to face camera (align front cover toward viewer)
- Motion: power3.inOut (smooth acceleration/deceleration)

**Stage 3: OPENING — Cover opens, spine deforms** (0.8s)
- `setBookOpenAngle()` called each frame via GSAP proxy tween
- Front cover rotates around spine hinge (frontHalf.rotation.y = -openAngle)
- Spine Hermite spline rebuilt: semicircle → flat as angle increases
- Page fans blend from flat stack to spine-attached curves
- Interior pages become visible as cover opens past ~30°
- DoF blur activates on background (BokehPass aperture opens)
- Motion: power2.out (gentle deceleration)

**Stage 4: SETTLE** (0.2s)
- Subtle bounce/overshoot on pages
- Interior content fully visible
- Any ambient particle effects respond

### Animation Stages (Reverse: Close)

The reverse animation plays back the stages in reverse order:
1. CLOSING: Cover closes, spine un-deforms (0.6s)
2. RETURNING: Book moves back toward shelf extraction point (0.5s)
3. INSERTING: Book slides back into its slot perpendicular to shelf (0.3s)

The reverse must be smooth and continuous — no snapping or teleporting.

### Implementation Status (Animation)

The full animation pipeline in `js/animation.js` is **implemented and functional** using GSAP 3. The stages implemented are:

**Forward (open):**
1. **Hover slide** — book slides slightly forward on hover (subtle, ~0.02m Z+)
2. **Extract perpendicular** — book pulls straight out from shelf (Z+, 0.3s, ease-out)
3. **Center** — book moves to camera-centered display position (currently z=0.8, 0.6s, power3.inOut) with rotation to face camera
4. **Open** — GSAP tweens a proxy `openAngle` from 0 to COVER_OPEN_ANGLE, calling `setBookOpenAngle()` each frame. This rebuilds spine, rotates cover, and updates page fan vertices. 0.8s

**Reverse (close):**
1. **Close** — `setBookOpenAngle()` tweened back to 0 (spine rebuilds, pages flatten)
2. **Return** — book moves back to extraction point
3. **Insert** — book slides back into shelf slot

The interaction state machine in `js/interaction.js` drives these transitions. States: IDLE, HOVERING, EXTRACTING, CENTERING, OPENING, OPEN, CLOSING, RETURNING, INSERTING.

### Collision Avoidance

During EXTRACTING, the book must clear its neighbors:
- Calculate the extraction distance needed to clear the tallest adjacent book
- Extraction Z = shelf front face + BOOK_DEPTH_MAX + small margin (~0.02m)
- During INSERTING (reverse), same path in reverse

### Parallax Mouse Effect (OPTIONAL MODULE: `js/parallax.js`)

When the book is in OPEN state, subtle mouse movement causes the camera or book
to shift slightly, giving a 3D depth feel. This is purely aesthetic.

- Track mouse position relative to screen center
- Apply small rotation offset to the book group (±3° max on each axis)
- Or alternatively: shift camera position slightly (parallax dolly)
- This MUST be a separate, optional module that can be enabled/disabled
- If disabled, the scene still works perfectly

### Module Architecture (CRITICAL — EVERYTHING MODULAR)

Each concern is its own ES module. No module should be required for another to function
at a basic level. Think of it as a Vulkan-style pipeline — each module is a pluggable stage.

```
js/
├── main.js                  # [ACTIVE] Orchestrator: wires modules together
├── constants.js             # [ACTIVE] Pure data, no deps — ALL named constants
├── scene.js                 # [ACTIVE] Three.js scene/camera/lights/renderer/post-processing
├── geometry/
│   ├── book-geometry.js     # [ACTIVE] Book assembly + Hermite spine + setBookOpenAngle
│   ├── page-fan.js          # [ACTIVE] Spine-attached page fan (create + per-frame update)
│   ├── cover-shell.js       # [UNUSED] Legacy: unified cover shell with morph targets
│   ├── cover.js             # [UNUSED] Legacy: beveled ExtrudeGeometry cover
│   ├── spine.js             # [UNUSED] Legacy: spine with morph targets
│   ├── page-block.js        # [UNUSED] Legacy: rigid page block
│   └── book-assembly.js     # [UNUSED] Legacy: alternative assembly approach
├── bookshelf.js             # [ACTIVE] Wooden bookshelf geometry
├── textures.js              # [ACTIVE] PBR texture loading + Canvas2D hue-shifting
├── books-manager.js         # [ACTIVE] Creates all books from config, places on shelf
├── interior-pages.js        # [ACTIVE] Procedural Canvas2D interior page textures
├── interaction.js           # [ACTIVE] Raycaster + state machine
├── animation.js             # [ACTIVE] GSAP animation pipeline (all stages)
├── parallax.js              # [NOT YET] Optional: mouse parallax effect
├── audio.js                 # [NOT YET] Sound effects
└── effects.js               # [NOT YET] Linking transition visual effects
```

Separation principle: `interaction.js` owns the STATE MACHINE only. It delegates
to `animation.js` for motion, `audio.js` for sound, `effects.js` for visuals.
Each module exposes a clean API and does not reach into other modules' internals.

### Puppeteer Testing at Each Stage

After each major implementation milestone, capture Puppeteer screenshots and
visually verify with VLM:
- After bookshelf: "Does this look like a realistic wooden bookshelf?"
- After books on shelf: "Do the books look like real leather-bound books with unique identities?"
- After hover: "Does the book extraction look natural?"
- After open: "Does the open book look realistic? Does the spine deform correctly?"
- After linking panel: "Does the interior look like aged parchment?"

## Projects (from 404 page)

| # | Title | URL |
|---|---|---|
| 1 | MotionV2V | https://ryanndagreat.github.io/MotionV2V/ |
| 2 | Pixel Aligner | https://ryanndagreat.github.io/Pixel-Aligner/ |
| 3 | BatchPatch | https://ryanndagreat.github.io/BatchPatch/patch_editor.html |
| 4 | MAGICK | https://ryanndagreat.github.io/MAGICK/ |
| 5 | Camera Stars | https://ryanndagreat.github.io/camera_stars/index.html |
| 6 | Mesh Warped Noise | https://ryanndagreat.github.io/webeval-reactor/src/webgl.html |
| 7 | BirdsEye | https://github.com/RyannDaGreat/BirdsEye |
| 8 | VoiceThing | https://github.com/RyannDaGreat/voicething |
| 9 | CommonSource | https://github.com/RyannDaGreat/CommonSource |
| 10 | rp | https://github.com/RyannDaGreat/rp |
| 11 | Figures | https://github.com/RyannDaGreat/Figures |
| 12 | Images | https://github.com/RyannDaGreat/Images |
| 13 | DiskVis | https://ryanndagreat.github.io/DiskVis |
| 14 | Lab in a Cube | https://oneoverzero.pythonanywhere.com |
| 15 | Warp Dither Game | https://ryanndagreat.github.io/infinite_resolution_integral_noise_warping_code/web_demo_v3/ |
| 16 | Infinite Gaussian Segment Tree | https://ryanndagreat.github.io/InfiniteGaussianSegmentTree/ |

## UV Mapping & Texture Direction Rules (CRITICAL FOR REALISM)

### Wood Grain Direction
Wood grain runs along the LONG axis of each board. Get this wrong and the shelf looks fake.

| Shelf Component | Grain Direction | UV U axis | UV V axis |
|---|---|---|---|
| Horizontal boards (shelves) | Horizontal (along width) | U = along width (X) | V = along depth (Z) |
| Side panels | Vertical (along height) | U = along depth (Z) | V = along height (Y) |
| Back panel | Horizontal (along width) | U = along width (X) | V = along height (Y) |
| Crown molding | Horizontal (along length) | U = along length | V = across profile |

### Leather UV Mapping
Leather textures are relatively isotropic (no strong grain direction) but must be:
- **Seamless across the spine curve** — the spine UV maps continuously from back cover edge to front cover edge
- **Front/back covers**: UV fills the face, orientation doesn't matter much for leather
- **Spine**: UV U wraps around the curve, UV V goes along height. The spine text is a separate decal/overlay.

### Page Fan UV Mapping
- Each page strip has UVs: U = [0,1] along width (spine→fore-edge), V = [0,1] along height
- Material group 0 (innermost page outward face) receives interior texture
- Material group 1 (everything else) receives cream paper material
- **NOTE**: Closed book fore-edge page lines are NOT yet implemented (the old page-block.js
  had a normal map for this). This is a future polish task.

### Book Cover UV Mapping
- **Exterior face**: Full cover texture (embossing, icon, borders). UV fills the face 1:1.
- **Interior face**: Plain leather or liner texture.
- **Edge faces (bevel)**: UV wraps continuously from exterior, through bevel, to interior.

### Bevel Everything (NON-NEGOTIABLE)

Bevels are one of the most important visual improvements in 3D. Even a tiny bevel on edges:
- Catches specular highlights along edges, making geometry look real
- Breaks up the hard silhouette that screams "CG"
- Creates subtle edge brightening that the eye expects from physical objects
- Applies to EVERYTHING: book covers, shelf boards, side panels, page blocks

Strategy: use a general-purpose bevel utility that can add chamfered edges to any mesh,
or ensure all geometry uses ExtrudeGeometry with bevel parameters enabled.
The shelf boards currently use plain BoxGeometry — these NEED bevels too.

### Ambient Occlusion
AO is critical for grounding objects in the scene:
- **Contact shadows**: Where books touch the shelf, where the shelf meets the wall, where book covers meet the spine
- **Self-occlusion**: Inside the spine curve, between tightly packed books, underneath shelves
- **Implementation**: Combination of:
  1. Baked AO in textures (for static surfaces like shelf)
  2. SSAO post-processing pass (screen-space AO for dynamic scenes)
  3. Shadow mapping (already configured — key light casts soft shadows)

### Texture Repeat & Scale
All textures must be scaled to physical dimensions:
- Wood: 1 texture repeat = ~30cm of real wood (adjust based on wood texture source)
- Leather: 1 texture repeat = ~15cm of real leather
- Paper: 1 texture repeat = ~20cm of real paper
- Use `texture.repeat.set(w/scale, h/scale)` where w/h are the geometry dimensions and scale is the real-world size of one texture tile

## Coding Conventions

- **CQS labels**: Every function docstring starts with "Pure function, general." / "Command, specific." / etc.
- **No magic numbers**: All values in `js/constants.js` or CSS `:root` vars.
- **CSS**: All sizing/spacing/color from `var(--...)` custom properties.
- **Error handling**: NO silent fallbacks. Errors propagate loudly. No try/catch to paper over ignorance.
- **Docstrings**: JSDoc with `@param`, `@returns`, `@example`. All pure functions have examples.
- **Function ordering**: General functions at top of file, specific at bottom.
- **Tensor/shape docs**: Any function transforming arrays/textures documents input/output shapes.
- **No build step**: Vanilla JS + CDN. ES Modules with importmap.

## Verification Strategy

1. **Puppeteer VLM checks**: After each major phase, capture screenshots and critique with VLM
2. **Visual targets**: Book leather should look worn and real, paper should have fiber texture, wood should have grain
3. **Animation smoothness**: 60fps target, no jank during book open/close
4. **Responsiveness**: Works on desktop browsers (mobile is stretch goal)
5. **Accessibility**: Keyboard navigation (tab through books, Enter to open) is a stretch goal

## Success Criteria

- [x] 16 books on a wooden bookshelf with PBR textures (hue-shifted leather, wood grain)
- [x] Books have realistic geometry (Hermite spine + separate covers + page fans)
- [x] Hover slides book out
- [x] Click opens book with multi-phase animation (extract, center, open)
- [x] Spine deforms correctly: semicircle (closed) → flat (open), no zigzag
- [x] Pages attach to spine surface with sqrt*exp curve, smooth closed→open blend
- [x] Interior page textures visible on innermost page when open (right side)
- [x] Multi-viewpoint testing passes (front, side, top, 3/4, angle progression)
- [ ] Books visually distinct beyond color (embossing, patterns, wear) — currently monotonous
- [ ] Left interior page (D'ni text) visible when open — currently hidden behind swung cover
- [ ] Clicking linking panel triggers sound + visual effect + navigation
- [ ] Lighting, shadows, and AO make the scene feel real
- [ ] DoF blur on background when book is open
- [ ] Passes VLM critique for visual quality
