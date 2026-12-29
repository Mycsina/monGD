import type { PlaneInput, Point3, ProblemSpec, ProblemType } from "./types"

export const point = (x: number, y: number, z: number): Point3 => ({ x, y, z })
export const implicit = (a: number, b: number, c: number, rhs: number): PlaneInput =>
  ({ Implicit: { a, b, c, d: -rhs } })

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
]

export const categories: Record<ProblemType, { name: string; description: string; defaultPreset: string }> = {
  LineStudy: { name: "Line Study", description: "Follow a line through the reference planes and read its traces, visibility, and true length.", defaultPreset: "four-quadrant" },
  LinePlane: { name: "Line–Plane Intersection", description: "Locate the point where a line pierces a plane.", defaultPreset: "piercing" },
  PlanePlane: { name: "Plane–Plane Intersection", description: "Find the common line of two planes and measure their dihedral angle.", defaultPreset: "two-oblique" },
  PointPlane: { name: "Point–Plane Distance", description: "Drop a perpendicular from a point onto a plane to measure the shortest distance.", defaultPreset: "foot" },
  TrueShape: { name: "True Shape", description: "Rotate an inclined polygon about a trace to see its true shape.", defaultPreset: "triangle" },
  SkewDistance: { name: "Skew Lines Distance", description: "Construct the common perpendicular of two skew lines.", defaultPreset: "orthogonal" },
  Sandbox: { name: "Free Sandbox", description: "Build an exercise with your own points, lines, planes, and constructions.", defaultPreset: "studio" },
}
