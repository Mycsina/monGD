import { categories, presets } from "./presets"
import { problemType, type EditHandle, type HandleEdit, type Point2, type ProblemSpec,
  type ProblemType, type SceneGeometry, type SolveError, type SolveRequest, type SolveResponse,
  type VisibilityMode } from "./types"
import type { ActiveStep } from "./timeline"

export type ViewMode = "2d" | "split" | "morph"
export const DEFAULT_PLANE_OPACITY = 35
export interface Exercise {
  preset: string
  problem: ProblemSpec
  visibilityMode: VisibilityMode
}
export interface ShareState extends Exercise {
  view: ViewMode
  grid: boolean
  projectors: boolean
  planeOpacity: number
  fold: number
  rabattement: number
  step: ActiveStep
}

function normalizePlaneOpacity(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(100, Math.round(value)))
    : DEFAULT_PLANE_OPACITY
}

export function serializeURL(state: ShareState): string {
  return "#exercise=" + encodeURIComponent(JSON.stringify(state))
}

export function isUnmodifiedPreset(state: ShareState): boolean {
  const preset = presets.find(candidate => candidate.id === state.preset)
  return preset !== undefined && JSON.stringify(state.problem) === JSON.stringify(preset.problem)
    && state.visibilityMode === "OpaquePlanes" && state.view === "morph" && state.grid && state.projectors
    && state.planeOpacity === DEFAULT_PLANE_OPACITY && state.fold === 0 && state.rabattement === 0 && state.step === "all"
}

export function deserializeURL(hash: string): ShareState | null {
  if (!hash.startsWith("#exercise=")) return null
  try {
    const value = JSON.parse(decodeURIComponent(hash.slice(10))) as ShareState
    const kind = problemType(value.problem)
    if (Object.keys(value.problem).length !== 1 || !Object.hasOwn(categories, kind)
      || !value.preset || !presets.some(preset => preset.id === value.preset && problemType(preset.problem) === kind)
      || !["2d", "split", "morph"].includes(value.view)
      || !["OpaquePlanes", "FirstQuadrantOnly", "AllSolid"].includes(value.visibilityMode)
      || typeof value.grid !== "boolean" || typeof value.projectors !== "boolean"
      || ![value.fold, value.rabattement].every(n => Number.isFinite(n) && n >= 0 && n <= 1)
      || !(value.step === "all" || Number.isSafeInteger(value.step) && value.step >= 0)) return null
    return { ...value, planeOpacity: normalizePlaneOpacity(value.planeOpacity) }
  } catch {
    return null
  }
}

type Solver = (req: SolveRequest) => SolveResponse
type Snapshot = { exercise: Exercise; scene: SceneGeometry | null }

export class StudioState {
  exercise: Exercise = { preset: presets[0].id, problem: structuredClone(presets[0].problem), visibilityMode: "OpaquePlanes" }
  scene: SceneGeometry | null = null
  error: SolveError | null = null
  view: ViewMode = "morph"
  grid = true
  projectors = true
  private opacity = DEFAULT_PLANE_OPACITY
  hovered: EditHandle | null = null
  selected: EditHandle | null = null
  ghost: Point2 | null = null
  private past: Snapshot[] = []
  private future: Snapshot[] = []
  private dragStart: Snapshot | null = null

  constructor(private readonly solve: Solver, private readonly onChange: () => void = () => {}) {}

  get kind(): ProblemType { return problemType(this.exercise.problem) }
  get planeOpacity() { return this.opacity }
  get canUndo() { return this.past.length > 0 && !this.dragStart }
  get canRedo() { return this.future.length > 0 && !this.dragStart }

  private snapshot(): Snapshot {
    return { exercise: this.exercise, scene: this.scene }
  }

  private restore(snapshot: Snapshot) {
    this.exercise = snapshot.exercise
    this.scene = snapshot.scene
    this.error = null
    this.selected = this.hovered = this.ghost = null
  }

  private remember(previous: Snapshot) {
    if (JSON.stringify(this.exercise) === JSON.stringify(previous.exercise)) return
    this.past.push(previous)
    if (this.past.length > 100) this.past.shift()
    this.future = []
  }

  private apply(exercise: Exercise, edit: HandleEdit | null = null): boolean {
    let response: SolveResponse
    try {
      response = this.solve({
        version: 1, problem: exercise.problem, edit, extent: 8, visibility_mode: exercise.visibilityMode,
      })
    } catch (error) {
      response = { Err: { error: { code: "EngineError", message: String(error), field: null } } }
    }
    if ("Err" in response) {
      this.error = response.Err.error
      this.ghost = edit && { x: edit.x, v: edit.v }
      return false
    }
    this.scene = response.Ok.scene
    this.exercise = { ...exercise, problem: this.scene.problem }
    this.error = null
    this.ghost = null
    return true
  }

  initialize(saved: ShareState | null, initialPreset?: string) {
    this.past = []
    this.future = []
    this.dragStart = null
    this.selected = this.hovered = this.ghost = null
    this.view = "morph"
    this.grid = this.projectors = true
    this.opacity = DEFAULT_PLANE_OPACITY
    if (saved && this.apply({ preset: saved.preset, problem: saved.problem, visibilityMode: saved.visibilityMode })) {
      this.view = saved.view
      this.grid = saved.grid
      this.projectors = saved.projectors
      this.opacity = normalizePlaneOpacity(saved.planeOpacity)
      return true
    }
    const error = saved ? this.error : null
    const preset = presets.find(candidate => candidate.id === initialPreset) ?? presets[0]
    this.apply({ preset: preset.id, problem: structuredClone(preset.problem), visibilityMode: "OpaquePlanes" })
    if (error && !this.error) this.error = error
    return false
  }

  change(exercise: Exercise): boolean {
    if (this.dragStart) this.endDrag(true)
    const previous = this.snapshot()
    const valid = this.apply(exercise)
    if (valid) {
      this.remember(previous)
      this.selected = this.hovered = null
    }
    this.onChange()
    return valid
  }

  loadPreset(id: string): boolean {
    const preset = presets.find(candidate => candidate.id === id)
    return preset ? this.change({ ...this.exercise, preset: id, problem: structuredClone(preset.problem) }) : false
  }

  setProblem(problem: ProblemSpec) {
    return this.change({ ...this.exercise, problem })
  }

  setPlaneOpacity(value: number) {
    const opacity = normalizePlaneOpacity(value)
    if (opacity === this.opacity) return
    this.opacity = opacity
    this.onChange()
  }

  beginDrag(handle: EditHandle | null) {
    this.dragStart = this.snapshot()
    this.selected = handle
  }

  edit(edit: HandleEdit) {
    const previous = this.dragStart ?? this.snapshot()
    // Evaluate every candidate from the transaction's original parameters.
    const valid = this.apply(previous.exercise, edit)
    if (valid && !this.dragStart) this.remember(previous)
    this.onChange()
    return valid
  }

  endDrag(cancel = false) {
    if (!this.dragStart) return
    if (cancel) this.restore(this.dragStart)
    else this.remember(this.dragStart)
    this.dragStart = null
    this.onChange()
  }

  undo() {
    if (!this.canUndo) return
    this.future.push(this.snapshot())
    this.restore(this.past.pop()!)
    this.onChange()
  }

  redo() {
    if (!this.canRedo) return
    this.past.push(this.snapshot())
    this.restore(this.future.pop()!)
    this.onChange()
  }

  share(fold: number, rabattement: number, step: ActiveStep): ShareState {
    return { ...this.exercise, view: this.view, grid: this.grid, projectors: this.projectors,
      planeOpacity: this.planeOpacity, fold, rabattement, step }
  }
}
