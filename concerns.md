# Relto — Concerns & Historical Record

## 2026-03-10: Project Creation

- Project initialized. Manifest created with full spec from user conversation.
- Key risk: Book geometry is the hardest part — realistic spines that deform, beveled edges, page-edge detail. This is NOT a trivial BoxGeometry task. May need ExtrudeGeometry with custom shapes, or even a mini modeling approach using BufferGeometry.
- Key risk: Texture pipeline — downloading CC0 textures and generating 16 variants must look good, not just "different colors of the same flat texture."
- Key risk: Context window — this is a large project. Must keep manifest and TODO updated so compact doesn't lose progress.
- Decision: Using Three.js + GSAP via CDN importmap (no build step) per user preference.
- Decision: Bulldog Critic mode — infinite refinement with VLM feedback loops.
