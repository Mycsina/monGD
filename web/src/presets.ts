import type { PierceSolid, PlaneInput, Point3, ProblemSpec, ProblemType, SectionSolid, ShadowSubject, Vec3 } from "./types"

export const point = (x: number, y: number, z: number): Point3 => ({ x, y, z })
export const implicit = (a: number, b: number, c: number, rhs: number): PlaneInput =>
  ({ Implicit: { a, b, c, d: rhs === 0 ? 0 : -rhs } })

export const mongeLight: Vec3 = { x: 1, y: -1, z: -1 }
export const piercingSolids = {
  Cone: { Cone: { base_center: point(0, 3, 0), radius: 2.5, apex: point(0, 3, 5) } },
  Cylinder: { Cylinder: { base_center: point(0, 3, 0), radius: 2.0, axis_top: point(0, 3, 5) } },
  Sphere: { Sphere: { center: point(0, 3, 3), radius: 2.0 } },
} satisfies Record<string, PierceSolid>
export const sectionSolids = {
  ...piercingSolids,
  Pyramid: { Pyramid: { base_center: point(0, 3, 0), radius: 2.5, sides: 5, apex: point(0, 3, 5) } },
  Prism: { Prism: { base_center: point(0, 3, 0), radius: 2.0, sides: 6, axis_top: point(0, 3, 5) } },
} satisfies Record<string, SectionSolid>
export const shadowSubjects = {
  Point: { Point: { p: point(-2, 3, 2) } },
  Segment: { Segment: { a: point(-4, 5, 1), b: point(2, 1, 5) } },
  Polygon: { Polygon: { vertices: [point(-4, 5, 1), point(1, 4, 2), point(-2, 1, 5)] } },
  Pyramid: { Pyramid: { base_center: point(-2, 3, 0), radius: 1.8, sides: 4, apex: point(-2, 3, 5) } },
} satisfies Record<string, ShadowSubject>

const section = (solid: SectionSolid, plane: PlaneInput): ProblemSpec =>
  ({ SurfaceSection: { solid, plane, axis: "HorizontalTrace", side: "Positive" } })
const shadow = (subject: ShadowSubject): ProblemSpec =>
  ({ CastShadow: { subject, light: mongeLight } })
const pierce = (solid: PierceSolid): ProblemSpec =>
  ({ LineSolid: { a: point(-4, 2, 1), b: point(4, 4, 4), solid } })

interface Preset { id: string; name: string; problem: ProblemSpec }
export const presets: readonly Preset[] = [
  { id: "four-quadrant", name: "Four-Quadrant Line", problem: { LineStudy: { a: point(-4, 4, 3), b: point(5, -2, -4) } } },
  { id: "first-quadrant", name: "First-Quadrant Oblique", problem: { LineStudy: { a: point(-3, 2, 1.5), b: point(4, 5, 5.5) } } },
  { id: "frontal-line", name: "Frontal Line (Parallel to Π₂)", problem: { LineStudy: { a: point(-3, 3, 1), b: point(4, 3, 5) } } },
  { id: "piercing", name: "Piercing an Oblique Plane", problem: { LinePlane: { a: point(-3, 1, 6), b: point(4, 4, -2), plane: implicit(1, 1, 1, 5) } } },
  { id: "parallel", name: "Line Parallel to Plane", problem: { LinePlane: { a: point(-3, 1, 5), b: point(3, 0, 0), plane: implicit(1, 1, 1, 4) } } },
  { id: "two-oblique", name: "Two Oblique Planes", problem: { PlanePlane: { alpha: implicit(1, 1, 1, 4), beta: implicit(1, -2, 2, 1) } } },
  { id: "roof", name: "Symmetric Roof Planes", problem: { PlanePlane: { alpha: implicit(0, 1, 1, 4), beta: implicit(0, -1, 1, 4) } } },
  { id: "foot", name: "Perpendicular Foot", problem: { PointPlane: { p: point(3, 4, 5), plane: implicit(1, 1, 1, 3) } } },
  { id: "negative", name: "Negative Quadrant Point", problem: { PointPlane: { p: point(-3, -4, -5), plane: implicit(1, -1, 2, 3) } } },
  { id: "triangle", name: "Inclined Triangle on α", problem: { TrueShape: { plane: implicit(1, 1, 1, 6), vertices: [point(1, 2, 3), point(4, 1, 1), point(2, 4, 0)], axis: "HorizontalTrace", side: "Positive" } } },
  { id: "frontal-quad", name: "Frontal Rabattement Quad", problem: { TrueShape: { plane: implicit(1, 1, 1, 5), vertices: [point(0, 1, 4), point(3, 1, 1), point(3, 3, -1), point(0, 3, 2)], axis: "FrontalTrace", side: "Negative" } } },
  { id: "orthogonal", name: "Orthogonal Skew Pair", problem: { SkewDistance: { a: point(-3, 1, 1), b: point(3, 1, 1), c: point(0, -2, 4), d: point(0, 4, 4) } } },
  { id: "skew", name: "Oblique Skew Lines", problem: { SkewDistance: { a: point(-4, 1, 1), b: point(3, 4, 2), c: point(-2, -1, 5), d: point(3, 2, 6) } } },
  {
    id: "studio", name: "Interactive Monge Studio", problem: { Sandbox: {
      points: [
        { id: "A", label: "A", pos: point(-3, 1, 6) },
        { id: "B", label: "B", pos: point(4, 4, -2) },
        { id: "C", label: "C", pos: point(2, 3, 4) },
      ],
      lines: [{ id: "AB", label: "AB", a_id: "A", b_id: "B" }],
      planes: [{ id: "alpha", label: "α", input: implicit(1, 1, 1, 5) }],
      constructions: [
        { id: "traces", label: "Traces of AB", op: { LineTraces: { line_id: "AB" } } },
        { id: "pierce", label: "Piercing point I", op: { LinePlaneIntersect: { line_id: "AB", plane_id: "alpha" } } },
        { id: "distance", label: "Distance from C to α", op: { PointPlaneDistance: { point_id: "C", plane_id: "alpha" } } },
      ],
    } },
  },
  { id: "cone-ellipse", name: "The Inclined Ellipse", problem: section(sectionSolids.Cone, implicit(-0.8, 0, 1, 2.4)) },
  { id: "cone-parabola", name: "Parallel to a Generator (Parabola)", problem: section(sectionSolids.Cone, implicit(-2, 0, 1, 2)) },
  { id: "cone-hyperbola", name: "The Hyperbolic Cut", problem: section(sectionSolids.Cone, implicit(-3, 0, 1, 1.5)) },
  { id: "cone-vertex", name: "Through the Vertex (Generators)", problem: section(sectionSolids.Cone, implicit(1, 0, 0, 0)) },
  { id: "cylinder-ellipse", name: "Oblique Cylinder Section", problem: section(sectionSolids.Cylinder, implicit(-0.85, 0, 1, 2.5)) },
  { id: "sphere-circle", name: "Great Circle of a Sphere", problem: section(sectionSolids.Sphere, implicit(-1, 0, 1, 3)) },
  { id: "pyramid-section", name: "Pentagonal Pyramid Cut", problem: section(sectionSolids.Pyramid, implicit(-1, 0, 1, 1.4)) },
  { id: "prism-section", name: "Hexagonal Prism Cut", problem: section(sectionSolids.Prism, implicit(-0.85, 0, 1, 2.5)) },
  { id: "shadow-segment", name: "A Shadow Changes Plane", problem: shadow(shadowSubjects.Segment) },
  { id: "shadow-triangle", name: "The Floating Triangle", problem: shadow(shadowSubjects.Polygon) },
  { id: "shadow-pyramid", name: "Pyramid in Sunlight", problem: shadow(shadowSubjects.Pyramid) },
  { id: "pierce-cone", name: "Piercing a Cone", problem: pierce(piercingSolids.Cone) },
  { id: "pierce-cylinder", name: "Piercing a Cylinder", problem: pierce(piercingSolids.Cylinder) },
  { id: "pierce-sphere", name: "Piercing a Sphere", problem: pierce(piercingSolids.Sphere) },
]

export const categories: Record<ProblemType, { name: string; description: string; defaultPreset: string }> = {
  LineStudy: { name: "Line Study", description: "Follow a line through the reference planes and read its traces, visibility, and true length.", defaultPreset: "four-quadrant" },
  LinePlane: { name: "Line–Plane Intersection", description: "Locate the point where a line pierces a plane.", defaultPreset: "piercing" },
  PlanePlane: { name: "Plane–Plane Intersection", description: "Find the common line of two planes and measure their dihedral angle.", defaultPreset: "two-oblique" },
  PointPlane: { name: "Point–Plane Distance", description: "Drop a perpendicular from a point onto a plane to measure the shortest distance.", defaultPreset: "foot" },
  TrueShape: { name: "True Shape", description: "Rotate an inclined polygon about a trace to see its true shape.", defaultPreset: "triangle" },
  SkewDistance: { name: "Skew Lines Distance", description: "Construct the common perpendicular of two skew lines.", defaultPreset: "orthogonal" },
  SurfaceSection: { name: "Surface & Conic Sections", description: "Cut a solid with a plane and fold the section to see its true shape.", defaultPreset: "cone-ellipse" },
  CastShadow: { name: "Cast Shadows", description: "Trace light rays to locate shadows on the two reference planes.", defaultPreset: "shadow-triangle" },
  LineSolid: { name: "Line–Solid Piercing", description: "Locate where a line enters and leaves a solid.", defaultPreset: "pierce-cone" },
  Sandbox: { name: "Free Sandbox", description: "Build an exercise with your own points, lines, planes, and constructions.", defaultPreset: "studio" },
}
