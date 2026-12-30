# monGD Expansion Contract (Shadows, Surface Sections, Line-Solid Piercing, Plane Opacity)

This document defines the exact shared contract between the Blood solver (`src/`) and TypeScript studio (`web/src/`).

## 1. Exact Blood Domain & JSON Schema (`src/domain.blood` <-> `web/src/types.ts`)

All new enums use `@derive(Eq, Show, std.Json)` with **named struct variants** (unit variants serialize as JSON strings; struct variants serialize as `{"VariantName": { ...fields }}`).

```blood
@derive(Eq, Show, std.Json)
pub enum ShadowSubject {
    Point { p: Point3 },
    Segment { a: Point3, b: Point3 },
    Polygon { vertices: Vec<Point3> },
    Pyramid { base_center: Point3, radius: f64, sides: u64, apex: Point3 }
}

@derive(Eq, Show, std.Json)
pub enum SectionSolid {
    Cone { base_center: Point3, radius: f64, apex: Point3 },
    Cylinder { base_center: Point3, radius: f64, axis_top: Point3 },
    Sphere { center: Point3, radius: f64 },
    Pyramid { base_center: Point3, radius: f64, sides: u64, apex: Point3 },
    Prism { base_center: Point3, radius: f64, sides: u64, axis_top: Point3 }
}

@derive(Eq, Show, std.Json)
pub enum PierceSolid {
    Cone { base_center: Point3, radius: f64, apex: Point3 },
    Cylinder { base_center: Point3, radius: f64, axis_top: Point3 },
    Sphere { center: Point3, radius: f64 }
}
```

Add three variants to `ProblemSpec`:
- `CastShadow { subject: ShadowSubject, light: Vec3 }`
- `SurfaceSection { solid: SectionSolid, plane: PlaneInput, axis: RabattementAxis, side: RabattementSide }`
- `LineSolid { a: Point3, b: Point3, solid: PierceSolid }`

Add four unit variants to `PrimRole`:
- `Shadow`
- `LightRay`
- `SolidWire`
- `SectionCurve`

Preserve `VertexAttachment` declaration order (`0..6`) and `MONGD_VERSION = 1`.

## 2. Handle IDs for Direct 2D Dragging (`src/constraints.blood`)
- `CastShadow`:
  - `Point`: `p.plan`, `p.elevation`, `p.recall`
  - `Segment`: `a.plan|elevation|recall`, `b.plan|elevation|recall`
  - `Polygon`: `v0.plan|elevation|recall`, `v1.*`, ...
  - `Pyramid`: `base.plan` (moves `base_center.x, base_center.y` keeping `z = 0`), `apex.plan|elevation|recall`
- `SurfaceSection`:
  - Cutting plane traces: `plane.hinge`, `plane.h`, `plane.v` (and `plane.a/b/c` if `Through`)
  - Solid handles:
    - `Cone` / `Pyramid`: `base.plan` (moves `base_center` on Π₁), `apex.plan|elevation|recall`
    - `Cylinder` / `Prism`: `base.plan`, `top.plan|elevation|recall` (`axis_top`)
    - `Sphere`: `center.plan|elevation|recall`
- `LineSolid`:
  - Line endpoints: `a.plan|elevation|recall`, `b.plan|elevation|recall`
  - Solid handles: same as `SurfaceSection` (`base.plan`, `apex.*` / `top.*` / `center.*`).

## 3. Plane Sheet vs Solid/Shadow Fill Semantics (`web/src/renderer.ts`)
- Actual infinite-plane glass sheets are identified by `role === "RefPlane"` OR (`kind === "fill"` and (`id.endsWith(".spatial")` or `id.endsWith(".auxiliary")`) and `role` is `"Given"` or `"Auxiliary"`).
- Default base fill alphas (at default `planeOpacity = 35` out of `0..100`):
  - `Π₁` (`#DCEBE5`) and `Π₂` (`#DEE5F3`): fill `0.105`, border alpha `0.30`, width `0.65px`
  - Given construction plane sheet (`#7692AA`): fill `0.045`, border alpha `0.24`, width `0.80px`
  - Auxiliary plane sheet (`#8793A3`): fill `0.025`, border alpha `0.18`, width `0.70px`
  - Scaling: multiply the three plane-sheet fill alphas by `planeOpacity / 35` (clamped cleanly so `0` = crisp wireframe border only, `100` = `~2.85x` base alpha). Keep grid, traces, shadows, solid wireframes, section curves, and labels independent of `planeOpacity`!
- New `PrimRole` visual styles:
  - `Shadow`: fill `#35465D` at `0.22` alpha, stroke `#35465D` at `0.78` alpha, `1.35px`
  - `LightRay`: `#B8862C` warm amber (`0.68` alpha solid, `0.38` alpha dashed for virtual extensions, `1.0px`)
  - `SolidWire`: `#344354` crisp drafting graphite (`0.92` alpha, `1.5px`)
  - `SectionCurve`: `#C45316` vermilion (`2.6px` stroke, `0.075` fill alpha when closed polygon)
  - `Rabattement`: `#7C3AED` violet (`2.1px` stroke, `0.065` fill alpha when closed polygon)

## 4. Curated New Presets (`web/src/presets.ts`)
Shared textbook solids (all fit comfortably in Quadrant I / extent 8):
- Cone C: `base_center=(0,3,0), radius=2.5, apex=(0,3,5)`
- Cylinder Y: `base_center=(0,3,0), radius=2.0, axis_top=(0,3,5)`
- Sphere S: `center=(0,3,3), radius=2.0`
- Pentagonal Pyramid P: `base_center=(0,3,0), radius=2.5, sides=5, apex=(0,3,5)`
- Hexagonal Prism H: `base_center=(0,3,0), radius=2.0, sides=6, axis_top=(0,3,5)`
- Conventional 45° Light L: `{ x: 1, y: -1, z: -1 }`
- Piercing Line AB: `a=(-4,2,1), b=(4,4,4)`

All `SurfaceSection` presets use `axis: "HorizontalTrace", side: "Positive"`. Remember `implicit(a, b, c, rhs)` sets `d = -rhs` so `z = m*x + k` is `-m*x + 0*y + 1*z - k = 0` -> `implicit(-m, 0, 1, k)`!
1. `cone-ellipse`: "The Inclined Ellipse" — Cone C, plane `z = 0.8x + 2.4` (`implicit(-0.8, 0, 1, 2.4)`)
2. `cone-parabola`: "Parallel to a Generator (Parabola)" — Cone C, plane `z = 2x + 2` (`implicit(-2, 0, 1, 2)`)
3. `cone-hyperbola`: "The Hyperbolic Cut" — Cone C, plane `z = 3x + 1.5` (`implicit(-3, 0, 1, 1.5)`)
4. `cone-vertex`: "Through the Vertex (Generators)" — Cone C, plane `x = 0` (`implicit(1, 0, 0, 0)`)
5. `cylinder-ellipse`: "Oblique Cylinder Section" — Cylinder Y, plane `z = 0.85x + 2.5` (`implicit(-0.85, 0, 1, 2.5)`)
6. `sphere-circle`: "Great Circle of a Sphere" — Sphere S, plane `z = x + 3` (`implicit(-1, 0, 1, 3)`)
7. `pyramid-section`: "Pentagonal Pyramid Cut" — Pyramid P, plane `z = x + 1.4` (`implicit(-1, 0, 1, 1.4)`)
8. `prism-section`: "Hexagonal Prism Cut" — Prism H, plane `z = 0.85x + 2.5` (`implicit(-0.85, 0, 1, 2.5)`)
9. `shadow-segment`: "A Shadow Changes Plane" — Segment `(-4,5,1)` to `(2,1,5)`, Light L (exact LT break at `(2,0,0)`)
10. `shadow-triangle`: "The Floating Triangle" — Polygon `[(-4,5,1), (1,4,2), (-2,1,5)]`, Light L (shadow folds across LT `[0,3]`, areas `12` on Π₁ and `6` on Π₂!)
11. `shadow-pyramid`: "Pyramid in Sunlight" — Square Pyramid `base_center=(-2,3,0), radius=1.8, sides=4, apex=(-2,3,5)`, Light L (ground footprint + frontal apex shadow `(1,0,2)`)
12. `pierce-cone`: "Piercing a Cone" — AB, Cone C (`t ≈ 0.3147, 0.6283`)
13. `pierce-cylinder`: "Piercing a Cylinder" — AB, Cylinder Y (`t ≈ 0.2575, 0.7425`)
14. `pierce-sphere`: "Piercing a Sphere" — AB, Sphere S (`t ≈ 0.2979, 0.7410`)
