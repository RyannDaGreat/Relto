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

### Attempt 4: Offset Curve Model (Current, Working)
- Innermost page (page 0) defines a base curve with maximum curvature
- Each subsequent page is an offset curve at increasing distance D_i
- Offset curves NATURALLY produce less curvature for outer pages
- Pages start at x=0 (spine hinge line) — no gap, direct spine attachment
- curveSign parameter: +1 for right fan (toward +Z), -1 for left fan (toward -Z local)
- Closed state: all pages flat and stacked (rectangular block). Open: wing-shaped fan.
- Separation between pages is UNIFORM (guaranteed by offset curve math, no intersection)
- Prototyped in matplotlib (scratchpad.py) before JS implementation
- Verified with Puppeteer: pages render, interior textures visible, no JS errors

### Key Lessons
- Spine normals DON'T determine page exit angles — they describe the spine surface
- Pages are glued to the spine at x=0 (no BOOK_PAGE_INSET gap at spine edge)
- Cover overhang (BOOK_COVER_OVERHANG) only applies to fore-edge, head, tail
- Offset curves are the correct model for page stacking — they guarantee non-intersection and naturally decrease curvature for outer pages
- Always prototype cross-sectional geometry in matplotlib before 3D implementation
