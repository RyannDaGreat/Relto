# Relto — Concerns & Historical Record

## 2026-03-10: Project Creation

- Project initialized. Manifest created with full spec from user conversation.
- Key risk: Book geometry is the hardest part — realistic spines that deform, beveled edges, page-edge detail. This is NOT a trivial BoxGeometry task. May need ExtrudeGeometry with custom shapes, or even a mini modeling approach using BufferGeometry.
- Key risk: Texture pipeline — downloading CC0 textures and generating 16 variants must look good, not just "different colors of the same flat texture."
- Key risk: Context window — this is a large project. Must keep manifest and TODO updated so compact doesn't lose progress.
- Decision: Using Three.js + GSAP via CDN importmap (no build step) per user preference.
- Decision: Bulldog Critic mode — infinite refinement with VLM feedback loops.

## 2026-03-10: Page Fan Implementation

### Attempt 1: Independent Exit Angles (Abandoned)
- First implementation used per-page exit angles: `exitAngle_i = MAX * (1 - i/(N-1)) * openBlend`
- Pages started at x=BOOK_PAGE_INSET (creating a gap between spine and pages)
- Each page traced independently — no relationship to spine geometry
- User feedback: "the book still needs to be totally redone in terms of page management they DON'T attach to the spine right"
- User provided offset curve equations for the correct model

### Attempt 2: Spine-Perpendicular Exit Angles (Wrong Results)
- Original plan called for computing exit angles from spine Hermite perpendiculars
- Analysis showed this produces WRONG distribution: spine midpoint (inner page attachment) has flat normal, back hinge (outer page attachment) has steep normal
- This means OUTER pages would curve more than inner — opposite of real physics
- Root cause: spine normals describe the spine surface direction, not the page fan direction
- The plan's spine-perpendicular model was fundamentally flawed

### Attempt 3: Spine-Attached Position Model (Partially Wrong)
- Pages start at spine curve surface (negative X for the midpoint) and extend outward
- Problem: pages started INSIDE the spine mesh (at the curved surface position)
- The spine bulges toward -X, so page attachment points were at negative X values
- Pages should start at x=0 (the spine hinge line), not at the curved surface

### Attempt 4: Offset Curve Model (Superseded by Attempt 6)
- Innermost page (page 0) defines a base curve with maximum curvature
- Each subsequent page is an offset curve at increasing distance D_i
- Offset curves NATURALLY produce less curvature for outer pages
- Pages start at x=0 (spine hinge line) — no gap, direct spine attachment
- curveSign parameter: +1 for right fan (toward +Z), -1 for left fan (toward -Z local)
- Closed state: all pages flat and stacked (rectangular block). Open: wing-shaped fan.
- Separation between pages is UNIFORM (guaranteed by offset curve math, no intersection)
- Prototyped in matplotlib (scratchpad.py) before JS implementation
- Verified with Puppeteer: pages render, interior textures visible, no JS errors

### Offset Curve Equations (Historical Reference — NOT USED IN CURRENT CODE)

These equations were used in Attempt 4 (offset curve model), now superseded by the
spine-attached model. Preserved here for reference.

```
Base curve: y(t) = sqrt(t) × e^(-t)
Derivative: y'(t) = e^(-t) × (1 - 2t) / (2×sqrt(t))

General offset curve at distance D:
  Let g(t) = y'(t)
  Let norm(t) = sqrt(1 + g(t)²)
  X(t) = t              ∓ D × g(t) / norm(t)
  Y(t) = sqrt(t)×e^(-t) ± D × 1    / norm(t)
```

### Key Lessons (from offset curve phase)
- Spine normals DON'T determine page exit angles — they describe the spine surface
- Pages are glued to the spine at x=0 (no BOOK_PAGE_INSET gap at spine edge)
- Cover overhang (BOOK_COVER_OVERHANG) only applies to fore-edge, head, tail
- Offset curves guarantee non-intersection and uniform separation, but don't attach to spine
- Always prototype cross-sectional geometry in matplotlib before 3D implementation

## 2026-03-10: Spine-Attached Page Fan (Replacing Offset Curves)

### Problem: Pages Not Connected to Spine
- User feedback: "The pages still don't touch the spine. The pages should all start on the spine. It's like a hard constraint."
- Offset curve model started pages at x=0 (hinge line), but did NOT attach them to spine surface
- When book opened, pages appeared to float in space — "all the pages would fall out"
- User wanted pages to start at specific points ON the spine curve, not at x=0

### Attempt 5: Spine-Attached + Per-Page Amplitude (No Blend)
- Each page attaches to hermite(t_i) on spine curve
- Exits perpendicular to spine tangent at attachment point
- Follows sqrt(t)·e^(-t) curve with per-page amplitude (inner pages curve more)
- Problem: when closed (openAngle=0), pages radiated from semicircle ("porcupine" effect)
- Missing: closed→open blend for smooth transition

### Attempt 6: Spine-Attached with Closed→Open Blend (CURRENT, WORKING)
- Added blend factor: blend = min(1, openAngle / FULL_ANGLE)
- Two states: flat stacked (blend=0) and spine-attached (blend=1)
- Linear interpolation between flat and open positions
- Left fan flat positions: frontHalf-local coords rotated by openAngle into bookGroup coords
- Both fans moved to be direct children of bookGroup (not frontHalf)
- Prototyped in matplotlib: verified pages start on spine, no intersection, smooth transition
- Implemented in JS, verified with Puppeteer multiview test

### Spine Tangent Magnitude Fix
- At wide angles, spine exhibited zigzag/S-curve artifacts
- Root cause: constant tangent magnitude m=4r produced overshoot at wide angles
- Fix: m = 4r × cos(openAngle/2)
  - At 0°: m=4r (semicircle). At 180°: m=0 (straight line)
- Verified in matplotlib comparison plot before applying to JS

### Mesh Hierarchy Change
- Both rightFan and leftFan moved from backHalf/frontHalf to bookGroup
- Reason: page positions computed from spine geometry in bookGroup coords
- frontHalf now only contains frontCover (which rotates with the cover)
- leftFan positions track front cover rotation via the openAngle rotation transform in updatePageFanPositions

### Test Fix: multiview_test.js
- Test failed to get book position because selectedBookId was not set
- The test called onSelect directly but didn't set selectedBookId first
- Fix: set `interaction.selectedBookId = firstBookId` before calling onSelect

### Key Lessons
- Pages MUST attach to the spine surface — this is the user's "hard constraint"
- Closed→open blend is essential — can't just use spine positions at all angles
- Left fan positions need openAngle rotation transform (frontHalf-local → bookGroup coords)
- Width segments increased 10→20 for smoother curves (user feedback: "pretty polygonal")
- Always test from multiple viewpoints (side view reveals spine attachment issues)
