export interface Point2 { x: number; v: number }
export interface Point3 { x: number; y: number; z: number }
export interface Vec3 { x: number; y: number; z: number }
export type Projection = "Plan" | "Elevation" | "Spatial"
export type VisibilityMode = "OpaquePlanes" | "FirstQuadrantOnly" | "AllSolid"
export type RabattementAxis = "HorizontalTrace" | "FrontalTrace"
export type RabattementSide = "Positive" | "Negative"

export type PlaneInput =
  | { Traces: { t: number; hx: number; hy: number; vx: number; vz: number } }
  | { Implicit: { a: number; b: number; c: number; d: number } }
  | { Through: { a: Point3; b: Point3; c: Point3 } }

export type ShadowSubject =
  | { Point: { p: Point3 } }
  | { Segment: { a: Point3; b: Point3 } }
  | { Polygon: { vertices: Point3[] } }
  | { Pyramid: { base_center: Point3; radius: number; sides: number; apex: Point3 } }

export type PierceSolid =
  | { Cone: { base_center: Point3; radius: number; apex: Point3 } }
  | { Cylinder: { base_center: Point3; radius: number; axis_top: Point3 } }
  | { Sphere: { center: Point3; radius: number } }

export type SectionSolid =
  | PierceSolid
  | { Pyramid: { base_center: Point3; radius: number; sides: number; apex: Point3 } }
  | { Prism: { base_center: Point3; radius: number; sides: number; axis_top: Point3 } }

export interface SandboxPoint { id: string; label: string; pos: Point3 }
export interface SandboxLine { id: string; label: string; a_id: string; b_id: string }
export interface SandboxPlane { id: string; label: string; input: PlaneInput }
export type SandboxOp =
  | { LineTraces: { line_id: string } }
  | { LinePlaneIntersect: { line_id: string; plane_id: string } }
  | { PlanePlaneIntersect: { alpha_id: string; beta_id: string } }
  | { PointPlaneDistance: { point_id: string; plane_id: string } }
  | { SegmentTrueLength: { a_id: string; b_id: string } }
export interface SandboxConstruction { id: string; label: string; op: SandboxOp }

export interface Problems {
  LineStudy: { a: Point3; b: Point3 }
  LinePlane: { a: Point3; b: Point3; plane: PlaneInput }
  PlanePlane: { alpha: PlaneInput; beta: PlaneInput }
  PointPlane: { p: Point3; plane: PlaneInput }
  TrueShape: { plane: PlaneInput; vertices: Point3[]; axis: RabattementAxis; side: RabattementSide }
  SkewDistance: { a: Point3; b: Point3; c: Point3; d: Point3 }
  CastShadow: { subject: ShadowSubject; light: Vec3 }
  SurfaceSection: { solid: SectionSolid; plane: PlaneInput; axis: RabattementAxis; side: RabattementSide }
  LineSolid: { a: Point3; b: Point3; solid: PierceSolid }
  Sandbox: { points: SandboxPoint[]; lines: SandboxLine[]; planes: SandboxPlane[]; constructions: SandboxConstruction[] }
}
export type ProblemType = keyof Problems
export type ProblemSpec = { [K in ProblemType]: { [P in K]: Problems[K] } }[ProblemType]

export type HandleConstraint =
  | "PlanPoint" | "ElevationPoint" | "RecallX" | "TraceHinge"
  | "TraceHorizontalSupport" | "TraceFrontalSupport" | "PlaneVertexPlan"
  | "PlaneVertexElevation" | "Locked"
export interface EditHandle extends Point2 {
  id: string
  label: string
  projection: Projection
  constraint: HandleConstraint
  param_path: string
  enabled: boolean
  reason: string | null
}
export interface HandleEdit extends Point2 { handle_id: string }
export type StepKind =
  | "Given" | "Project" | "Recall" | "Extend" | "FindTrace" | "AuxiliaryPlane"
  | "Intersect" | "Perpendicular" | "Measure" | "Rotate" | "ClassifyVisibility" | "Result"
export interface ConstructionStep {
  id: string
  index: number
  kind: StepKind
  title: string
  detail: string
  depends_on: string[]
  primitive_ids: string[]
}

const attachments = {
  FixedFrontal: 0, FoldingHorizontal: 1, EmergingSpatial: 2, RabattementSpatial: 3,
  ProjectorFromPlan: 4, ProjectorFromElevation: 5, Fixed3D: 6,
} as const
export type VertexAttachment = keyof typeof attachments
export function attachmentCode(a: VertexAttachment): number { return attachments[a] }

export interface SceneVertex extends Point3 {
  attachment: VertexAttachment
  fade_flags: number
  hx: number
  hy: number
  hz: number
  dx: number
  dy: number
  dz: number
}
export type PrimRole =
  | "GroundLine" | "RefPlane" | "Given" | "PlanProj" | "ElevProj" | "Spatial"
  | "Trace" | "Projector" | "Recall" | "Auxiliary" | "Result" | "TrueLength"
  | "Rabattement" | "Arc" | "RightAngle"
  | "Shadow" | "LightRay" | "SolidWire" | "SectionCurve"
export type StrokeStyle = "Solid" | "Dashed" | "Dotted"
interface Primitive { id: string; step_id: string; role: PrimRole }
export type RenderPrimitive =
  | { Point: Primitive & { vertex: number; label: string; radius: number } }
  | { Segment: Primitive & { a: number; b: number; style: StrokeStyle; width: number; label: string } }
  | { Polyline: Primitive & { vertices: number[]; closed: boolean; style: StrokeStyle; width: number } }
  | { Polygon: Primitive & { vertices: number[]; fill_alpha: number; stroke_style: StrokeStyle; label: string } }
  | { Label: Primitive & { vertex: number; text: string; dx: number; dy: number } }

export interface Measurement {
  id: string; label: string; value: number; unit: string; formatted: string; step_id: string
}
export interface RabattementInfo {
  available: boolean; target_angle: number; hinge_origin: Point3; hinge_dir: Point3; axis_label: string
}
export interface SceneGeometry {
  version: number
  problem: ProblemSpec
  extent: number
  visibility_mode: VisibilityMode
  vertices: SceneVertex[]
  primitives: RenderPrimitive[]
  handles: EditHandle[]
  steps: ConstructionStep[]
  measurements: Measurement[]
  warnings: string[]
  status_summary: string
  rabattement: RabattementInfo | null
}

export interface SolveRequest {
  version: number
  problem: ProblemSpec
  edit: HandleEdit | null
  extent: number
  visibility_mode: VisibilityMode
}
export interface SolveError { code: string; message: string; field: string | null }
export type SolveResponse = { Ok: { scene: SceneGeometry } } | { Err: { error: SolveError } }

export function problemType(problem: ProblemSpec): ProblemType {
  return Object.keys(problem)[0] as ProblemType
}
