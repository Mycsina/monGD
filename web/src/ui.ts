import { categories, implicit, mongeLight, piercingSolids, point, presets, sectionSolids, shadowSubjects } from "./presets"
import { content, exercisePath, homeDescription, homeTitle, site, topicPath, topics } from "../seo/content"
import type { StudioState } from "./state"
import { problemType, type Measurement, type PlaneInput, type Point3, type ProblemSpec, type Problems,
  type SandboxOp, type SectionSolid, type ShadowSubject } from "./types"
import { choreography, type Timeline } from "./timeline"

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = "") {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}

function link(text: string, href: string) {
  const anchor = element("a", text)
  anchor.href = href
  return anchor
}

export function updateExerciseGuide(id: string, isHome: boolean) {
  const exercise = content[id]
  const preset = presets.find(candidate => candidate.id === id)!
  const kind = problemType(preset.problem)
  const title = isHome ? homeTitle : exercise.title
  const description = isHome ? homeDescription : exercise.description
  const canonical = site + (isHome ? "/" : exercisePath(id))
  document.title = title
  document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.setAttribute("href", canonical)
  for (const [selector, value] of [
    ['name="description"', description], ['property="og:description"', description],
    ['name="twitter:description"', description], ['property="og:url"', canonical],
    ['property="og:title"', title], ['name="twitter:title"', title],
  ]) document.querySelector(`meta[${selector}]`)?.setAttribute("content", value)

  const guide = document.getElementById("exercise-guide-content")
  if (!guide || guide.dataset.preset === id) return
  guide.dataset.preset = id
  const related = element("ul")
  for (const relatedId of exercise.related) {
    const item = element("li")
    item.append(link(presets.find(candidate => candidate.id === relatedId)!.name, exercisePath(relatedId)))
    related.append(item)
  }
  const topic = element("p")
  topic.append(link(categories[kind].name, topicPath(topics[kind].slug)))
  const browse = element("p")
  browse.append(link(`Browse all ${presets.length} exercises`, "/exercises/"))
  const languages = element("nav")
  languages.setAttribute("aria-label", "Language guides")
  for (const lang of ["es", "pt", "fr", "de"]) {
    if (languages.childNodes.length) languages.append(" · ")
    const anchor = link(lang.toUpperCase(), `/${lang}/`)
    anchor.hreflang = lang
    languages.append(anchor)
  }
  guide.replaceChildren(element("p", exercise.explanation), element("h3", "Related exercises"), related, topic, browse, languages)
}

function button(label: string, click: () => void) {
  const node = element("button", label)
  node.type = "button"
  node.addEventListener("click", click)
  return node
}

type Choice = [value: string, label: string]
function options(select: HTMLSelectElement, values: readonly Choice[]) {
  select.replaceChildren(...values.map(([value, name]) => new Option(name, value)))
}

function box(title: string, ...children: Node[]) {
  const fieldset = element("fieldset")
  fieldset.append(element("legend", title), ...children)
  return fieldset
}

type Path = (string | number)[]
type PlaneKind = "Implicit" | "Traces" | "Through"
type Sandbox = Problems["Sandbox"]
type OpKind = "LineTraces" | "LinePlaneIntersect" | "PlanePlaneIntersect" | "PointPlaneDistance" | "SegmentTrueLength"

const coordinates = ["x", "y", "z"] as const
const planeKinds: Choice[] = [["Traces", "Traces"], ["Implicit", "Implicit"], ["Through", "Through three points"]]
const rabattementAxes: Choice[] = [["HorizontalTrace", "Horizontal trace"], ["FrontalTrace", "Frontal trace"]]
const rabattementSides: Choice[] = [["Positive", "Positive"], ["Negative", "Negative"]]
const opKinds: Choice[] = [
  ["LineTraces", "Line traces"], ["LinePlaneIntersect", "Line–plane intersection"],
  ["PlanePlaneIntersect", "Plane–plane intersection"], ["PointPlaneDistance", "Point–plane distance"],
  ["SegmentTrueLength", "Segment true length"],
]

function at(root: unknown, path: Path): unknown {
  let value = root
  for (const key of path) value = (value as Record<string | number, unknown>)[key]
  return value
}

function write(root: unknown, path: Path, value: unknown) {
  const parent = at(root, path.slice(0, -1)) as Record<string | number, unknown>
  parent[path[path.length - 1]] = value
}

function measurementValue(measurement: Measurement): string {
  return measurement.formatted || `${measurement.value} ${measurement.unit}`.trim()
}

function coefficients(plane: PlaneInput) {
  if ("Implicit" in plane) return plane.Implicit
  const { a, b, c } = "Through" in plane ? plane.Through : {
    a: point(plane.Traces.t, 0, 0),
    b: point(plane.Traces.hx, plane.Traces.hy, 0),
    c: point(plane.Traces.vx, 0, plane.Traces.vz),
  }
  const u = point(b.x - a.x, b.y - a.y, b.z - a.z)
  const v = point(c.x - a.x, c.y - a.y, c.z - a.z)
  const n = point(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x)
  const length = Math.hypot(n.x, n.y, n.z)
  return { a: n.x / length, b: n.y / length, c: n.z / length, d: -(n.x * a.x + n.y * a.y + n.z * a.z) / length }
}

function onPlane(p: Point3, plane: PlaneInput, keep?: keyof Point3) {
  const { a, b, c, d } = coefficients(plane)
  const normal = { x: a, y: b, z: c }
  const available = coordinates.filter(axis => axis !== keep)
  const axis = available.reduce((best, axis) => Math.abs(normal[axis]) > Math.abs(normal[best]) ? axis : best)
  if (normal[axis] !== 0) p[axis] -= (a * p.x + b * p.y + c * p.z + d) / normal[axis]
  return p
}

function convertPlane(plane: PlaneInput, kind: PlaneKind): PlaneInput | null {
  const { a, b, c, d } = coefficients(plane)
  if (kind === "Implicit") return { Implicit: { a, b, c, d } }
  if (kind === "Traces") {
    if (Math.abs(a) <= 1e-10 * Math.hypot(a, b, c)) return null
    const t = -d / a
    return { Traces: { t, hx: t - 3 * b / a, hy: 3, vx: t - 3 * c / a, vz: 3 } }
  }
  const normal = { x: a, y: b, z: c }
  const axis = coordinates.reduce((best, axis) => Math.abs(normal[axis]) > Math.abs(normal[best]) ? axis : best)
  const [u, v] = coordinates.filter(key => key !== axis)
  const first = point(0, 0, 0)
  const second = point(0, 0, 0)
  const third = point(0, 0, 0)
  second[u] = 3
  third[v] = 3
  return { Through: { a: onPlane(first, plane, u), b: onPlane(second, plane, u), c: onPlane(third, plane, v) } }
}

function nextId(prefix: string, items: { id: string }[]) {
  let number = 1
  while (items.some(item => item.id === prefix + number)) number++
  return prefix + number
}

function initialOp(kind: OpKind, { points, lines, planes }: Sandbox): SandboxOp | null {
  const [p, q] = points
  const [l] = lines
  const [a, b] = planes
  switch (kind) {
    case "LineTraces": return l ? { LineTraces: { line_id: l.id } } : null
    case "LinePlaneIntersect": return l && a ? { LinePlaneIntersect: { line_id: l.id, plane_id: a.id } } : null
    case "PlanePlaneIntersect": return a && b ? { PlanePlaneIntersect: { alpha_id: a.id, beta_id: b.id } } : null
    case "PointPlaneDistance": return p && a ? { PointPlaneDistance: { point_id: p.id, plane_id: a.id } } : null
    case "SegmentTrueLength": return p && q ? { SegmentTrueLength: { a_id: p.id, b_id: q.id } } : null
  }
}

export class StudioUI {
  private structure = ""
  private bindings: { path: Path; input: HTMLInputElement | HTMLSelectElement }[] = []
  private lastScene: StudioState["scene"] = null
  private lastStep: Timeline["activeStepIndex"] | null = null
  private lastError: StudioState["error"] = null
  private toastTimer = 0

  constructor(
    private readonly state: StudioState,
    private readonly timeline: Timeline,
    private readonly toggleAdd: () => void,
    private readonly isAdding: () => boolean,
  ) {
    const selector = byId<HTMLSelectElement>("problem")
    options(selector, Object.entries(categories).map(([id, category]) => [id, category.name]))
    if (matchMedia("(max-width: 820px)").matches) byId<HTMLDetailsElement>("inspector").open = false
  }

  notify(text: string, persistent = false) {
    const toast = byId("toast")
    window.clearTimeout(this.toastTimer)
    toast.textContent = text
    toast.hidden = !text
    if (text && !persistent) this.toastTimer = window.setTimeout(() => { toast.hidden = true }, 3400)
  }

  refresh() {
    const { state, timeline } = this
    const scene = state.scene
    const kind = state.kind
    const category = categories[kind]
    byId<HTMLSelectElement>("problem").value = kind
    const preset = byId<HTMLSelectElement>("preset")
    if (preset.dataset.category !== kind) {
      options(preset, presets.filter(item => problemType(item.problem) === kind).map(p => [p.id, p.name]))
      preset.dataset.category = kind
    }
    preset.value = state.exercise.preset
    byId("exercise-name").textContent = preset.selectedOptions[0]?.text ?? category.name
    byId("category").textContent = category.name
    byId("description").textContent = category.description
    byId<HTMLSelectElement>("visibility").value = state.exercise.visibilityMode
    byId<HTMLButtonElement>("undo").disabled = !state.canUndo
    byId<HTMLButtonElement>("redo").disabled = !state.canRedo
    for (const item of document.querySelectorAll<HTMLButtonElement>("[data-view]")) {
      item.setAttribute("aria-pressed", String(item.dataset.view === state.view))
    }
    byId("grid").setAttribute("aria-pressed", String(state.grid))
    byId("projectors").setAttribute("aria-pressed", String(state.projectors))
    const opacity = byId<HTMLInputElement>("plane-opacity")
    const percent = `${state.planeOpacity}%`
    opacity.value = String(state.planeOpacity)
    opacity.setAttribute("aria-valuetext", percent)
    byId("plane-opacity-value").textContent = percent
    byId("space-pane").hidden = state.view !== "split"
    byId("stage").dataset.view = state.view

    if (state.error !== this.lastError) {
      const wasError = Boolean(this.lastError)
      this.lastError = state.error
      if (state.error) this.notify(state.error.message, !state.ghost)
      else if (wasError) this.notify("")
    }
    this.refreshParameters()
    if (scene !== this.lastScene) this.refreshResult()
    if (scene !== this.lastScene || timeline.activeStepIndex !== this.lastStep) this.refreshSteps()
    this.lastScene = scene
    this.lastStep = timeline.activeStepIndex
    this.refreshTimeline()
  }

  refreshTimeline() {
    const { state, timeline } = this
    const { activeStepIndex, stepCount, foldProgress, rabattementProgress, playing } = timeline
    const angle = Math.round(choreography(foldProgress).foldAngle * 180 / Math.PI)
    const sheetAngle = state.view === "morph" ? angle : 0
    byId("sheet-badge").textContent = `${sheetAngle}° ${sheetAngle === 0 ? "Épure" : sheetAngle === 90 ? "Dihedral" : "Fold"}`
    byId("angle").textContent = `${angle}°`
    const fold = byId<HTMLInputElement>("fold")
    fold.value = String(foldProgress)
    fold.setAttribute("aria-valuetext", `${angle} degrees`)
    const play = byId("play")
    play.textContent = playing ? "Ⅱ" : "▶"
    play.setAttribute("aria-label", playing ? "Pause fold" : "Play fold")
    byId("cameras").hidden = state.view !== "split" && !(state.view === "morph" && foldProgress > .08)
    byId("rabattement-row").hidden = !state.scene?.rabattement?.available
    byId<HTMLInputElement>("rabattement").value = String(rabattementProgress)
    byId("rabattement-value").textContent = Math.round(rabattementProgress * 100) + "%"
    byId("rabattement-row").title = state.scene?.rabattement?.axis_label ?? ""
    byId("step-status").textContent = activeStepIndex === "all" ? "All steps" : `Step ${activeStepIndex} of ${stepCount}`
    byId("step-play").textContent = timeline.stepsPlaying ? "Ⅱ" : "▶"
    byId("step-play").setAttribute("aria-label", timeline.stepsPlaying ? "Pause construction steps" : "Play construction steps")
    byId("step-all").setAttribute("aria-pressed", String(activeStepIndex === "all"))
    byId<HTMLButtonElement>("step-back").disabled = !stepCount || activeStepIndex === 0
    byId<HTMLButtonElement>("step-forward").disabled = !stepCount || activeStepIndex === stepCount
    byId<HTMLButtonElement>("step-play").disabled = !stepCount
    const add = document.getElementById("add-point-canvas")
    add?.setAttribute("aria-pressed", String(this.isAdding()))
  }

  private refreshResult() {
    const target = byId("measurements")
    const scene = this.state.scene
    target.replaceChildren()
    if (!scene) return
    const summary = element("p", scene.status_summary)
    summary.className = "result-summary"
    target.append(summary)
    for (const measurement of scene.measurements) {
      const card = element("div")
      card.className = "metric"
      card.append(element("span", measurement.label), element("strong", measurementValue(measurement)))
      target.append(card)
    }
    for (const warning of scene.warnings) {
      const item = element("p", warning)
      item.className = "warning"
      target.append(item)
    }
  }

  private refreshSteps() {
    const target = byId("steps")
    const active = this.timeline.activeStepIndex
    const scene = this.state.scene
    const steps = scene?.steps ?? []
    if (target.children.length !== steps.length || scene !== this.lastScene) {
      target.replaceChildren(...steps.map((step, index) => {
        const row = element("li")
        const select = button("", () => this.timeline.setStep(index + 1))
        select.append(element("span", String(index + 1).padStart(2, "0")), element("span", step.title))
        const detail = element("div")
        detail.className = "step-detail"
        detail.id = `step-detail-${index + 1}`
        select.setAttribute("aria-controls", detail.id)
        if (step.detail) detail.append(element("p", step.detail))
        const measurements = scene?.measurements.filter(item => item.step_id === step.id) ?? []
        const count = step.primitive_ids.length
        const computed = element("p", measurements.length
          ? measurements.slice(0, 3).map(item => `${item.label} ${measurementValue(item)}`).join(" · ")
          : step.kind === "Result" && scene?.status_summary
            ? scene.status_summary
            : `${count} drawing element${count === 1 ? "" : "s"}`)
        computed.className = "step-computed"
        detail.append(computed)
        row.append(select, detail)
        return row
      }))
    }
    Array.from(target.children).forEach((row, index) => {
      const current = active === index + 1
      const select = row.firstElementChild!
      select.setAttribute("aria-current", current ? "step" : "false")
      select.setAttribute("aria-expanded", String(current))
      select.classList.toggle("future", active !== "all" && index >= active)
      const detail = row.lastElementChild as HTMLElement
      detail.hidden = !current
    })
  }

  private update(path: Path, value: unknown) {
    const problem = structuredClone(this.state.exercise.problem)
    write(problem, path, value)
    if ("TrueShape" in problem) {
      if (path[1] === "plane") {
        for (const vertex of problem.TrueShape.vertices) onPlane(vertex, problem.TrueShape.plane)
      } else if (path[1] === "vertices" && path.length === 4) {
        onPlane(problem.TrueShape.vertices[Number(path[2])], problem.TrueShape.plane, path[3] as keyof Point3)
      }
    }
    return this.state.setProblem(problem)
  }

  private number(label: string, path: Path, accessible: string, integer = false) {
    const input = element("input")
    input.type = "number"
    input.step = integer ? "1" : "any"
    input.inputMode = integer ? "numeric" : "decimal"
    if (integer) input.min = "3"
    input.setAttribute("aria-label", accessible)
    input.addEventListener("input", () => {
      const value = input.valueAsNumber
      if (Number.isFinite(value) && (!integer || Number.isSafeInteger(value) && value >= 3)) this.update(path, value)
    })
    input.addEventListener("blur", () => { input.value = String(at(this.state.exercise.problem, path)) })
    this.bindings.push({ input, path })
    const wrapper = element("label", label)
    wrapper.className = "parameter"
    wrapper.append(input)
    return wrapper
  }

  private choice(label: string, values: Choice[], value: string, change: (value: string) => void, path?: Path) {
    const select = element("select")
    options(select, values)
    select.value = value
    select.addEventListener("change", () => change(select.value))
    if (path) this.bindings.push({ input: select, path })
    const wrapper = element("label", label)
    wrapper.className = "parameter"
    wrapper.append(select)
    return wrapper
  }

  private boundChoice(label: string, values: Choice[], path: Path) {
    return this.choice(label, values, String(at(this.state.exercise.problem, path)), value => {
      this.update(path, value)
      this.refreshBindings()
    }, path)
  }

  private point(title: string, path: Path, labels: readonly string[] = coordinates) {
    const row = element("div")
    row.className = "fields"
    row.append(...coordinates.map((axis, index) => this.number(labels[index], [...path, axis], `${title} ${axis}`)))
    return box(title, row)
  }

  private plane(title: string, path: Path) {
    const plane = at(this.state.exercise.problem, path) as PlaneInput
    const kind = Object.keys(plane)[0] as PlaneKind
    const select = this.choice("Representation", planeKinds, kind, value => {
      const current = at(this.state.exercise.problem, path) as PlaneInput
      const converted = convertPlane(current, value as PlaneKind)
      if (!converted || !this.update(path, converted)) {
        select.querySelector("select")!.value = kind
        if (!converted) this.notify("These traces have no unique common point on LT.")
      }
    })
    const fields = element("div")
    fields.className = "plane-value"
    if (kind === "Through") {
      fields.append(...["a", "b", "c"].map(key => this.point(`${title} · ${key.toUpperCase()}`, [...path, kind, key])))
    } else {
      const keys = kind === "Traces" ? ["t", "hx", "hy", "vx", "vz"] : ["a", "b", "c", "d"]
      if (kind === "Implicit") fields.append(element("small", "ax + by + cz + d = 0"))
      const row = element("div")
      row.className = "fields"
      row.append(...keys.map(key => this.number(key, [...path, kind, key], `${title} ${key}`)))
      fields.append(row)
    }
    return box(title, select, fields)
  }

  private structureKey(problem: ProblemSpec): string {
    if ("Sandbox" in problem) {
      const { points, lines, planes, constructions } = problem.Sandbox
      return JSON.stringify([points.map(p => p.id), lines.map(l => l.id), planes.map(p => [p.id, Object.keys(p.input)[0]]),
        constructions.map(c => [c.id, Object.keys(c.op)[0]])])
    }
    if ("LinePlane" in problem) return "LinePlane" + Object.keys(problem.LinePlane.plane)[0]
    if ("PlanePlane" in problem) return "PlanePlane" + Object.keys(problem.PlanePlane.alpha)[0] + Object.keys(problem.PlanePlane.beta)[0]
    if ("PointPlane" in problem) return "PointPlane" + Object.keys(problem.PointPlane.plane)[0]
    if ("TrueShape" in problem) return "TrueShape" + Object.keys(problem.TrueShape.plane)[0] + problem.TrueShape.vertices.length
    if ("CastShadow" in problem) {
      const { subject } = problem.CastShadow
      return "CastShadow" + Object.keys(subject)[0] + ("Polygon" in subject ? subject.Polygon.vertices.length : "")
    }
    if ("SurfaceSection" in problem) return "SurfaceSection" + Object.keys(problem.SurfaceSection.solid)[0] + Object.keys(problem.SurfaceSection.plane)[0]
    if ("LineSolid" in problem) return "LineSolid" + Object.keys(problem.LineSolid.solid)[0]
    return problemType(problem)
  }

  private refreshBindings() {
    for (const { input, path } of this.bindings) {
      if (document.activeElement !== input || input instanceof HTMLSelectElement) {
        input.value = String(at(this.state.exercise.problem, path))
      }
    }
  }

  private refreshParameters() {
    const problem = this.state.exercise.problem
    const structure = this.structureKey(problem)
    if (this.structure !== structure) {
      this.structure = structure
      this.bindings = []
      const target = byId("parameters")
      const kind = this.state.kind
      const points = (keys: string[]) => keys.map(key => this.point(key.toUpperCase(), [kind, key]))
      if ("Sandbox" in problem) target.replaceChildren(...this.sandbox(problem.Sandbox))
      else if ("LineStudy" in problem) target.replaceChildren(...points(["a", "b"]))
      else if ("LinePlane" in problem) target.replaceChildren(...points(["a", "b"]), this.plane("Plane α", [kind, "plane"]))
      else if ("PlanePlane" in problem) target.replaceChildren(this.plane("Plane α", [kind, "alpha"]), this.plane("Plane β", [kind, "beta"]))
      else if ("PointPlane" in problem) target.replaceChildren(...points(["p"]), this.plane("Plane α", [kind, "plane"]))
      else if ("SkewDistance" in problem) target.replaceChildren(...points(["a", "b", "c", "d"]))
      else if ("CastShadow" in problem) {
        target.replaceChildren(
          this.point("Light direction", [kind, "light"], ["Lx", "Ly", "Lz"]),
          button("45° Monge Light", () => {
            this.update([kind, "light"], structuredClone(mongeLight))
            this.refreshBindings()
          }),
          ...this.shadowSubject(problem.CastShadow.subject),
        )
      } else if ("SurfaceSection" in problem) {
        target.replaceChildren(
          ...this.solid(problem.SurfaceSection.solid, sectionSolids, [kind, "solid"]),
          this.plane("Cutting Plane", [kind, "plane"]),
          this.rabattement("SurfaceSection"),
        )
      } else if ("LineSolid" in problem) {
        target.replaceChildren(...points(["a", "b"]), ...this.solid(problem.LineSolid.solid, piercingSolids, [kind, "solid"]))
      } else {
        const { TrueShape } = problem
        const vertices = TrueShape.vertices.map((_, i) => {
          const field = this.point(`Vertex ${i + 1}`, [kind, "vertices", i])
          field.append(this.remove(`vertex ${i + 1}`, () => {
            const problem = structuredClone(this.state.exercise.problem)
            if ("TrueShape" in problem && problem.TrueShape.vertices.length > 3) {
              problem.TrueShape.vertices.splice(i, 1)
              this.state.setProblem(problem)
            }
          }, TrueShape.vertices.length < 4))
          return field
        })
        const add = button("Add vertex", () => {
          const current = structuredClone(this.state.exercise.problem)
          if (!("TrueShape" in current)) return
          const { vertices, plane } = current.TrueShape
          const last = vertices.at(-1)!
          const first = vertices[0]
          const middle = point((first.x + last.x) / 2, (first.y + last.y) / 2, (first.z + last.z) / 2)
          const normal = coefficients(plane)
          middle.x += (last.y - first.y) * normal.c - (last.z - first.z) * normal.b
          middle.y += (last.z - first.z) * normal.a - (last.x - first.x) * normal.c
          middle.z += (last.x - first.x) * normal.b - (last.y - first.y) * normal.a
          const distance = Math.hypot(middle.x - first.x, middle.y - first.y, middle.z - first.z)
          const ratio = Math.min(1, 2 / Math.max(distance, .01))
          vertices.push(onPlane(point(first.x + (middle.x - first.x) * ratio, first.y + (middle.y - first.y) * ratio, first.z + (middle.z - first.z) * ratio), plane))
          this.state.setProblem(current)
        })
        target.replaceChildren(this.plane("Plane α", [kind, "plane"]), this.rabattement("TrueShape"), ...vertices, add)
      }
    }
    this.refreshBindings()
  }

  private rabattement(kind: "TrueShape" | "SurfaceSection") {
    return box("Rabattement",
      this.boundChoice("Axis", rabattementAxes, [kind, "axis"]),
      this.boundChoice("Side", rabattementSides, [kind, "side"]),
    )
  }

  private variant(label: string, current: string, defaults: Record<string, ShadowSubject | SectionSolid>, path: Path) {
    const values: Choice[] = Object.keys(defaults).map(kind => [kind, kind])
    const field = this.choice(label, values, current, kind => {
      if (!this.update(path, structuredClone(defaults[kind]))) field.querySelector("select")!.value = current
    })
    return field
  }

  private solid(solid: SectionSolid, defaults: Record<string, SectionSolid>, path: Path) {
    const kind = Object.keys(solid)[0]
    const value = [...path, kind]
    const radius = this.number("Radius", [...value, "radius"], `${kind} radius`)
    const fields = [this.variant("Solid type", kind, defaults, path)]
    if ("Sphere" in solid) return [...fields, this.point("Center", [...value, "center"]), radius]
    const top = "Cone" in solid || "Pyramid" in solid ? "apex" : "axis_top"
    const sides = "Pyramid" in solid || "Prism" in solid
      ? [this.number("Sides", [...value, "sides"], `${kind} sides`, true)] : []
    return [...fields,
      this.point("Base center", [...value, "base_center"]),
      this.point(top === "apex" ? "Apex" : "Axis top", [...value, top]),
      box("Base dimensions", radius, ...sides),
    ]
  }

  private shadowSubject(subject: ShadowSubject) {
    const kind = Object.keys(subject)[0]
    const path = ["CastShadow", "subject"]
    const value = [...path, kind]
    const select = this.variant("Subject type", kind, shadowSubjects, path)
    if ("Point" in subject) return [select, this.point("P", [...value, "p"])]
    if ("Segment" in subject) return [select, this.point("A", [...value, "a"]), this.point("B", [...value, "b"])]
    if ("Pyramid" in subject) return [
      select, this.point("Base center", [...value, "base_center"]), this.point("Apex", [...value, "apex"]),
      box("Base dimensions", this.number("Radius", [...value, "radius"], "Pyramid radius"),
        this.number("Sides", [...value, "sides"], "Pyramid sides", true)),
    ]
    const vertexPath = [...value, "vertices"]
    const vertices = subject.Polygon.vertices.map((_, index) => {
      const title = `Vertex ${index + 1}`
      const field = this.point(title, [...vertexPath, index])
      field.append(this.remove(title, () => {
        const vertices = (at(this.state.exercise.problem, vertexPath) as Point3[]).filter((_, i) => i !== index)
        this.update(vertexPath, vertices)
      }, subject.Polygon.vertices.length <= 3))
      return field
    })
    const add = button("Add vertex", () => {
      const vertices = at(this.state.exercise.problem, vertexPath) as Point3[]
      const first = vertices[0]
      const last = vertices.at(-1)!
      const midpoint = point((first.x + last.x) / 2, (first.y + last.y) / 2, (first.z + last.z) / 2)
      this.update(vertexPath, [...vertices, midpoint])
    })
    return [select, ...vertices, add]
  }

  private sandboxChange(change: (sandbox: Sandbox) => void) {
    const problem = structuredClone(this.state.exercise.problem)
    if (!("Sandbox" in problem)) return false
    change(problem.Sandbox)
    return this.state.setProblem(problem)
  }

  addPoint(x: number, y: number, z: number) {
    return this.sandboxChange(sandbox => {
      const id = nextId("P", sandbox.points)
      sandbox.points.push({ id, label: id, pos: point(x, y, z) })
    })
  }

  private remove(label: string, action: () => void, disabled = false) {
    const control = button("Remove", action)
    control.disabled = disabled
    control.className = "remove"
    control.setAttribute("aria-label", "Remove " + label)
    return control
  }

  private sandbox(sandbox: Sandbox) {
    const actions = element("div")
    actions.className = "sandbox-actions"
    const canvas = button("Plot point", this.toggleAdd)
    canvas.id = "add-point-canvas"
    const numeric = button("Add point", () => this.addPoint(0, 2, 2))
    const addLine = button("Add line", () => this.sandboxChange(s => {
      const id = nextId("L", s.lines)
      s.lines.push({ id, label: id, a_id: s.points[0].id, b_id: s.points[1].id })
    }))
    addLine.disabled = sandbox.points.length < 2
    const addPlane = button("Add plane", () => this.sandboxChange(s => {
      const id = nextId("plane", s.planes)
      s.planes.push({ id, label: "α" + id.slice(5), input: implicit(1, 1, 1, 2 + s.planes.length) })
    }))
    actions.append(canvas, numeric, addLine, addPlane)

    const allowed = opKinds.filter(([kind]) => initialOp(kind as OpKind, sandbox))
    const selectOp = element("select")
    selectOp.setAttribute("aria-label", "Construction type")
    options(selectOp, allowed)
    selectOp.disabled = !allowed.length
    const addConstruction = button("Add construction", () => this.sandboxChange(s => {
      const op = initialOp(selectOp.value as OpKind, s)
      if (!op) return
      const id = nextId("construction", s.constructions)
      s.constructions.push({ id, label: selectOp.selectedOptions[0].text, op })
    }))
    addConstruction.disabled = !allowed.length
    const constructionTools = element("div")
    constructionTools.className = "sandbox-actions"
    constructionTools.append(selectOp, addConstruction)
    const drop = (group: keyof Sandbox, id: string) => {
      this.sandboxChange(s => {
        const removed = new Set([id])
        if (group === "points") {
          s.points = s.points.filter(p => p.id !== id)
          for (const line of s.lines) {
            if (line.a_id === id || line.b_id === id) removed.add(line.id)
          }
          s.lines = s.lines.filter(l => !removed.has(l.id))
        } else if (group === "lines") s.lines = s.lines.filter(l => l.id !== id)
        else if (group === "planes") s.planes = s.planes.filter(p => p.id !== id)
        s.constructions = s.constructions.filter(c => !removed.has(c.id)
          && !Object.values(Object.values(c.op)[0]).some(ref => removed.has(String(ref))))
      })
    }

    const choices = (group: "points" | "planes" | "lines"): Choice[] => sandbox[group].map(item => [item.id, item.label])
    const points = sandbox.points.map((p, index) => {
      const fields = this.point(p.label, ["Sandbox", "points", index, "pos"])
      fields.append(this.remove(p.label, () => drop("points", p.id)))
      return fields
    })
    const lines = sandbox.lines.map((l, index) => box(l.label,
      this.boundChoice("First point", choices("points").filter(([id]) => id !== l.b_id), ["Sandbox", "lines", index, "a_id"]),
      this.boundChoice("Second point", choices("points").filter(([id]) => id !== l.a_id), ["Sandbox", "lines", index, "b_id"]),
      this.remove(l.label, () => drop("lines", l.id)),
    ))
    const planes = sandbox.planes.map((p, index) => {
      const fields = this.plane(p.label, ["Sandbox", "planes", index, "input"])
      fields.append(this.remove(p.label, () => drop("planes", p.id)))
      return fields
    })
    const constructions = sandbox.constructions.map((c, index) => {
      const [tag, refs] = Object.entries(c.op)[0]
      const controls = Object.entries(refs).map(([key]) => {
        const group = key === "line_id" ? "lines" : ["plane_id", "alpha_id", "beta_id"].includes(key) ? "planes" : "points"
        const label = { line_id: "Line", plane_id: "Plane", alpha_id: "First plane", beta_id: "Second plane",
          a_id: "First point", b_id: "Second point", point_id: "Point" }[key] ?? key
        return this.boundChoice(label, choices(group), ["Sandbox", "constructions", index, "op", tag, key])
      })
      return box(c.label, ...controls, this.remove(c.label, () => drop("constructions", c.id)))
    })
    return [actions, ...points, ...lines, ...planes, constructionTools, ...constructions]
  }
}
