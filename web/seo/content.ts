import type { ProblemType } from "../src/types"

export const lastmod = "2026-12-30"
export const site = "https://mongd.mycsina.xyz"
export const homeTitle = "monGD — Interactive Monge Projection Studio"
export const homeDescription = "Learn descriptive geometry in monGD, a free interactive Monge projection studio. Draw in plan and elevation, then unfold the sheet to see the construction in space."

export const exercisePath = (id: string) => `/exercises/${id}/`
export const topicPath = (slug: string) => `/topics/${slug}/`

function exercise(title: string, description: string, explanation: string, related: string[]) {
  return { title, description, explanation, related, lastmod }
}

export const content: Record<string, ReturnType<typeof exercise>> = {
  "four-quadrant": exercise(
    "Line Traces Across the Four Quadrants | monGD",
    "Follow an oblique line across Monge’s quadrants, find its horizontal and frontal traces, and unfold the paired views to check the true length.",
    "The coordinates of A and B determine one spatial line and its plan and elevation. Intersect the elevation with the ground line to locate the horizontal trace and transfer it to plan, then reverse the procedure for the frontal trace. Drag an endpoint and unfold the sheet to see how the signs of depth and height determine the quadrants.",
    ["first-quadrant", "frontal-line", "piercing"],
  ),
  "first-quadrant": exercise(
    "True Length of a First-Quadrant Oblique Line | monGD",
    "Recover the true length of an oblique first-quadrant segment from its plan and height difference, then inspect the extended line’s traces in space.",
    "Both given endpoints lie above the horizontal plane and in front of the frontal plane. Use the plan length and the difference in endpoint heights as the perpendicular legs of a right triangle to recover the true length. Drag B in elevation and unfold to compare the segment with the traces of its extension.",
    ["four-quadrant", "frontal-line"],
  ),
  "frontal-line": exercise(
    "Frontal Line and True Length in Elevation | monGD",
    "Investigate a line parallel to the frontal plane, read its true length directly in elevation, and compare the plan and elevation as you move an endpoint.",
    "The two endpoints start at equal depths, so the plan is parallel to the ground line and the elevation shows the true length. The extended line meets the horizontal plane but has no finite frontal trace while it remains parallel to Π₂. Drag an endpoint in plan to break that parallelism and watch the frontal trace return.",
    ["first-quadrant", "four-quadrant", "parallel"],
  ),
  piercing: exercise(
    "Piercing an Oblique Plane in Monge Projection | monGD",
    "Find where a given line pierces an oblique plane by drawing a projecting auxiliary plane and transferring the intersection between plan and elevation.",
    "The line AB and the oblique plane α determine a single piercing point in this configuration. Pass a projecting plane through AB and intersect it with α, then intersect that common line with AB and transfer the point between views. Move an endpoint and unfold to check that the result lies on both the line and α.",
    ["parallel", "two-oblique", "pierce-cone"],
  ),
  parallel: exercise(
    "A Line Parallel to a Plane | monGD",
    "See why a line parallel to an oblique plane has no finite piercing point, then change an endpoint to recover the intersection in the two Monge views.",
    "The given line’s direction is perpendicular to the normal of α, and its endpoints lie off α. A projecting plane through the line cuts α in a parallel line, so the two lines cannot meet at a finite point. Drag an endpoint out of that parallel configuration and follow the new intersection in plan and elevation.",
    ["piercing", "roof", "frontal-line"],
  ),
  "two-oblique": exercise(
    "Intersection of Two Oblique Planes | monGD",
    "Construct the common line of two oblique planes from matching trace intersections, then unfold the views to inspect their dihedral angle in space.",
    "Two oblique planes are given by their equations and displayed through their traces. Intersect the two horizontal traces to obtain one point on the common line and the two frontal traces to obtain a second, then project both into each view. Unfold the drawing to compare the dihedral angle with the angle suggested by the flat traces.",
    ["roof", "piercing", "foot"],
  ),
  roof: exercise(
    "Ridge Line of Symmetric Roof Planes | monGD",
    "Locate the ridge of two symmetric roof planes whose traces give no pair of finite intersection points, using a transverse section in Monge projection.",
    "The planes tilt equally in opposite depth directions, leaving their ridge parallel to the ground line. A transverse section fixes the ridge’s depth and height, which are constant along the common line. Unfold the drawing to see the roof symmetry and compare the plan and elevation of the ridge.",
    ["two-oblique", "frontal-line"],
  ),
  foot: exercise(
    "Perpendicular Foot and Point-to-Plane Distance | monGD",
    "Drop a normal from a given point to an oblique plane, locate the perpendicular foot in both views, and read the true shortest distance in the studio.",
    "Given P and an oblique plane α, construct the line through P in the direction of the plane normal. Where it pierces α is the perpendicular foot, and the true length of that segment gives the shortest distance. Drag P and unfold to check where the foot falls on the plane.",
    ["negative", "piercing", "orthogonal"],
  ),
  negative: exercise(
    "Point-to-Plane Distance Outside the First Quadrant | monGD",
    "Construct a perpendicular from a point below and behind the reference planes, then use its true length to measure the shortest distance to an oblique plane.",
    "P starts with negative depth and height, placing its unfolded plan and elevation on opposite sides of the ground line from the usual first-quadrant arrangement. Project the normal line through P and locate its foot on α, then measure the true length of the resulting segment. Drag P through a reference plane and watch the projection change sides.",
    ["foot", "four-quadrant"],
  ),
  triangle: exercise(
    "True Shape of an Inclined Triangle by Rabattement | monGD",
    "Rotate an inclined triangle about its plane’s horizontal trace to reveal its true shape, and drag a vertex to compare projected and actual lengths.",
    "Three vertices lie in an inclined plane α. Rotate the plane about its horizontal trace, keeping each vertex at the same perpendicular distance from the hinge, until the triangle lies in Π₁ at true size. Drag a vertex on α, then compare the flattened shape with both orthographic views.",
    ["frontal-quad", "cone-ellipse", "pyramid-section"],
  ),
  "frontal-quad": exercise(
    "Frontal Rabattement of an Inclined Quadrilateral | monGD",
    "Fold an inclined quadrilateral around the frontal trace to recover its true shape, and compare its angles and side lengths with the foreshortened views.",
    "The quadrilateral lies in α and is folded about the frontal trace into Π₂. The rotation keeps distances to the hinge and preserves the sides and angles of the quadrilateral. Slide the rabattement control, or drag a vertex in the épure before folding, to see what the rotation preserves.",
    ["triangle", "prism-section"],
  ),
  orthogonal: exercise(
    "Common Perpendicular of Orthogonal Skew Lines | monGD",
    "Connect two orthogonal skew lines with their common perpendicular and inspect why this vertical connector gives the shortest distance between the lines.",
    "The two given lines have perpendicular horizontal directions at different heights. Their plans cross, so the vertical projector through that crossing identifies both endpoints of the common perpendicular. Unfold to see the gap or drag a line endpoint to compare with the oblique case.",
    ["skew", "foot"],
  ),
  skew: exercise(
    "Shortest Distance Between Oblique Skew Lines | monGD",
    "Find the endpoints of the common perpendicular between two oblique skew lines, and use its true length to measure their separation in Monge projection.",
    "Two nonparallel lines given by endpoint pairs have no common point in space. The shortest connector has direction perpendicular to both line directions, which fixes one foot on each line. Follow both feet between plan and elevation, then unfold or drag an endpoint to see how the separation changes.",
    ["orthogonal", "foot", "two-oblique"],
  ),
  studio: exercise(
    "Monge Projection Sandbox for Free Constructions | monGD",
    "Build original descriptive geometry exercises with editable points, lines and planes, and inspect derived traces, piercing points and distances in Monge views.",
    "The starting workspace has three points, a line and an oblique plane, with several constructions that reference them. In plan and elevation, paired projections of each point share a projector, and derived traces, intersections and distances update from those same coordinates. Drag a point or add one using its two projections, then unfold to inspect the result.",
    ["four-quadrant", "piercing", "foot"],
  ),
  "cone-ellipse": exercise(
    "Elliptic Section of a Cone by an Inclined Plane | monGD",
    "Cut a cone with an inclined plane to make an ellipse, transfer its section points between the Monge views, and fold the cutting plane to see the true curve.",
    "A right circular cone is cut by a plane whose inclination produces a closed elliptical section. Points of the curve lie on both the cone and the cutting plane, and their projections share the same projectors. Fold the cutting plane about its trace to compare the true ellipse with its foreshortened projections.",
    ["cone-parabola", "cone-hyperbola", "cylinder-ellipse"],
  ),
  "cone-parabola": exercise(
    "Parabolic Cone Section Parallel to a Generator | monGD",
    "Explore the parabolic cut formed by a plane parallel to a cone generator, and fold the section to see the shape of the curve between the cone’s bounds.",
    "The cutting plane is parallel to a generator of the right circular cone, giving a parabola on the ideal surface. The finite cone clips the curve, so only the portion inside its bounds appears. Unfold the cone and use rabattement to inspect the visible arc in the cutting plane.",
    ["cone-ellipse", "cone-hyperbola", "cone-vertex"],
  ),
  "cone-hyperbola": exercise(
    "Hyperbolic Section of a Cone | monGD",
    "See how a steep plane cuts a cone in a hyperbolic branch, trace the visible portion in plan and elevation, and fold the plane for the true shape.",
    "The cutting plane is steeper than a cone generator, so the ideal double cone would yield two hyperbola branches. The finite single cone displays only the portion of a branch on its bounded surface. Unfold the drawing and rotate the section into the reference plane with the rabattement control.",
    ["cone-parabola", "cone-ellipse", "cone-vertex"],
  ),
  "cone-vertex": exercise(
    "Degenerate Cone Section Through the Vertex | monGD",
    "Pass a plane through a cone’s apex to obtain two straight generators, then compare their projected directions with the true angle in the cutting plane.",
    "The selected plane contains the cone axis, so it cuts the circular base along a diameter. Joining the two diameter endpoints to the apex gives the two generators of this degenerate conic. Unfold and use rabattement to inspect the true angle between the generators.",
    ["cone-hyperbola", "cone-parabola", "pyramid-section"],
  ),
  "cylinder-ellipse": exercise(
    "Elliptic Section of a Cylinder by an Oblique Plane | monGD",
    "Construct the ellipse made by cutting a circular cylinder obliquely, and compare the circular plan projection with the true shape after rabattement.",
    "An oblique plane intersects the lateral generators of a vertical circular cylinder between its bases. In plan those generators project to points on the base circle, while elevation records the varying height of the cut. Unfold the section and rotate it about its trace to see the true ellipse.",
    ["cone-ellipse", "prism-section", "sphere-circle"],
  ),
  "sphere-circle": exercise(
    "Great Circle Section of a Sphere | monGD",
    "Slice a sphere through its center to obtain a great circle, then use rabattement to recover the true radius from the foreshortened orthographic views.",
    "The inclined cutting plane passes through the center of the given sphere. The section is a circle with the sphere’s radius even when its plan and elevation are foreshortened. Rotate the plane about its trace and compare the true circle with the two projections.",
    ["cylinder-ellipse", "pierce-sphere", "triangle"],
  ),
  "pyramid-section": exercise(
    "Plane Section of a Pentagonal Pyramid | monGD",
    "Find the polygon formed by an inclined cut through a pentagonal pyramid by intersecting its edges and folding the cutting plane to reveal the true shape.",
    "The plane cuts a pyramid with a pentagonal base. Find the crossing on each edge that meets the plane, then join successive crossings on shared faces to trace the section boundary. Use rabattement to compare the true polygon with the projected section.",
    ["prism-section", "cone-vertex", "triangle"],
  ),
  "prism-section": exercise(
    "Oblique Section of a Hexagonal Prism | monGD",
    "Track a cutting plane across the parallel edges of a hexagonal prism, connect the intersections in face order, and unfold the section to its true shape.",
    "A hexagonal prism has six parallel lateral edges that meet the inclined plane at different heights. Locate each crossing in the two views and connect the crossings along their shared faces. Fold the cutting plane about its horizontal trace to inspect the true lengths of the section sides.",
    ["pyramid-section", "cylinder-ellipse", "frontal-quad"],
  ),
  "shadow-segment": exercise(
    "Segment Shadow Across Two Projection Planes | monGD",
    "Trace parallel light rays from a segment onto the two reference planes and find where its cast shadow crosses the ground line between the receivers.",
    "The endpoint positions and a parallel light direction determine the rays of a segment shadow. Where the receiving plane changes, the two shadow branches meet on the ground line. Drag an endpoint and unfold the planes to see how that break point moves.",
    ["shadow-triangle", "shadow-pyramid", "four-quadrant"],
  ),
  "shadow-triangle": exercise(
    "Cast Shadow of a Floating Triangle | monGD",
    "Project a floating triangle along parallel light rays, connect the shadow of each edge, and see how the outline is divided by the two receiving planes.",
    "Three vertices and a common light direction determine the cast shadow of the triangle. Project each edge along the rays, switching receivers at the ground line where the shadow crosses it. Drag a vertex and unfold to follow rays from the triangle to both reference planes.",
    ["shadow-segment", "shadow-pyramid", "triangle"],
  ),
  "shadow-pyramid": exercise(
    "Cast Shadow of a Pyramid in Parallel Light | monGD",
    "Construct a pyramid’s cast shadow by tracing its apex and base vertices along parallel light rays, then inspect the shadow outline on both reference planes.",
    "The pyramid has a base on Π₁ and a raised apex, all illuminated by one parallel light direction. Tracing the vertices to the receivers and following the projected edges identifies the boundary of the cast shadow. Unfold the scene or adjust the light vector to compare the silhouettes on the two planes.",
    ["shadow-triangle", "shadow-segment", "pyramid-section"],
  ),
  "pierce-cone": exercise(
    "Where a Line Enters and Leaves a Cone | monGD",
    "Locate where a line enters and leaves a finite cone by making an auxiliary plane through the line and using the resulting cone generators in both views.",
    "The secant and the apex define an auxiliary plane that cuts the cone along generators. Intersect those generators with the line and check the hits against the cone’s finite height and base. Drag a line endpoint or unfold to verify which part of the line lies inside the solid.",
    ["pierce-cylinder", "pierce-sphere", "cone-vertex"],
  ),
  "pierce-cylinder": exercise(
    "Line Piercing a Finite Cylinder | monGD",
    "Find entry and exit points on a finite cylinder using an auxiliary plane parallel to its axis, and check the resulting hits against the cylinder’s end caps.",
    "An auxiliary plane through the line and parallel to the cylinder axis cuts the lateral surface in generators. Their intersections with the secant give side hits, while the end caps bound the finite solid and can also contain hits. Drag a line endpoint and unfold to inspect those cases in space.",
    ["pierce-cone", "pierce-sphere", "cylinder-ellipse"],
  ),
  "pierce-sphere": exercise(
    "Line Piercing a Sphere in Monge Projection | monGD",
    "Find the entry and exit of a line through a sphere by using the great circle through the line and center, then inspect the chord in plan and elevation.",
    "A plane through the secant and the sphere center exposes a great circle containing both piercing points. The perpendicular from the center to the line bisects their chord, and a tangent occurs when that perpendicular reaches one radius. Drag a line endpoint and unfold to follow the transition between two hits and none.",
    ["pierce-cone", "pierce-cylinder", "sphere-circle"],
  ),
}

function topic(slug: string, title: string, description: string, overview: string) {
  return { slug, title, description, overview, lastmod }
}

export const topics = {
  LineStudy: topic("line-traces-true-length", "Line Traces and True Length in Monge Projection | monGD",
    "Learn how to locate the traces of a line, identify its quadrants and recover true length from orthographic projections.",
    "A point’s plan and elevation have the same coordinate along the ground line. Where either view of a line meets that line, transfer across the projector to find the corresponding trace in the other view. The true length is the hypotenuse of a right triangle built from one projected length and the coordinate difference missing from that view."),
  LinePlane: topic("line-plane-intersection", "Line–Plane Intersection Constructions | monGD",
    "Use a projecting auxiliary plane to locate the piercing point of a line, and recognize the special case of parallelism.",
    "Pass an auxiliary plane through the given line and find its common line with the target plane. A piercing point belongs to both lines and must occupy the same projector in both views. If the lines are parallel, the original line either lies in the target plane or has no finite piercing point."),
  PlanePlane: topic("plane-plane-intersection", "Intersecting Planes and Dihedral Angles | monGD",
    "Find the common line of two planes from their traces or transverse sections and inspect their dihedral angle in space.",
    "Intersect matching traces to get two points on the line shared by both planes. If matching traces do not supply two finite distinct points, use transverse sections to find points common to both planes. The dihedral angle is measured in a section perpendicular to the common line."),
  PointPlane: topic("point-plane-distance", "Point-to-Plane Distance and Perpendicular Foot | monGD",
    "Construct the normal through a point, locate its foot on an oblique plane, and recover the true shortest distance in two views.",
    "The normal through a point pierces the plane at its orthogonal foot. This connector is perpendicular to every direction in the plane, and its true length is the shortest distance. Changes of quadrant affect the positions of projections relative to the ground line while preserving perpendicularity in space."),
  TrueShape: topic("rabattement-true-shape", "Rabattement and True Shape by Rotation | monGD",
    "Rotate an inclined plane around a trace to draw a polygon in true shape and recover its actual angles and side lengths.",
    "Choose a horizontal or frontal trace as the hinge and rotate the entire inclined plane into its corresponding projection plane. Points on the trace stay fixed. All true distances and angles within the rotated plane are preserved, so the rotated figure can be measured directly."),
  SkewDistance: topic("skew-lines-distance", "Shortest Distance Between Skew Lines | monGD",
    "Find the common perpendicular of two skew lines and use its true length to measure their separation in descriptive geometry.",
    "Two skew lines have no common point and are not parallel. Their shortest connector is perpendicular to both directions, and its endpoints project onto the corresponding lines in both views. A crossing in one projection only does not establish a spatial intersection."),
  SurfaceSection: topic("conic-surface-sections", "Conic Sections and Plane Cuts Through Solids | monGD",
    "Explore cone, cylinder, sphere, prism and pyramid sections, and use rabattement to reveal each planar section in true shape.",
    "A section point belongs to both the cutting plane and the surface. The plane’s relation to the cone generators determines the conic type, while finite solid boundaries can clip the result. For a polyhedron, join edge crossings on shared faces, then fold the cutting plane about a trace to recover the true section."),
  CastShadow: topic("cast-shadows", "Cast Shadows on the Two Monge Planes | monGD",
    "Construct shadows from parallel light on the horizontal and frontal reference planes, including outlines that cross the ground line.",
    "Cast a ray in the given light direction through each point and identify the first receiving reference plane in its forward path. Projected rays share a direction within each view, and shadow branches on different receivers meet on the ground line when the receiver changes."),
  LineSolid: topic("line-solid-piercing", "Lines Piercing Cones, Cylinders and Spheres | monGD",
    "Construct the entry and exit of a line through a cone, cylinder or sphere by choosing an auxiliary plane with a simple section.",
    "Cut the solid with an auxiliary plane through the line. A plane through a cone apex, parallel to a cylinder axis, or through a sphere center gives a section whose boundary is easy to intersect. Hits must satisfy both the line and the solid boundary, including the limits and caps of finite solids."),
  Sandbox: topic("monge-sandbox", "Monge Sandbox for Free Geometry Constructions | monGD",
    "Build and revise your own Monge projection drawings with connected points, lines, planes, and derived construction steps.",
    "Enter points by pairing plan and elevation on the same projector. Lines refer to endpoints, and dependent constructions refer to those lines and planes, so moving a point updates the associated results. Unfold the épure to check spatial incidence, traces, and distances."),
} satisfies Record<ProblemType, ReturnType<typeof topic>>
