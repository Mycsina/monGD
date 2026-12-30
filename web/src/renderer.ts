import { choreography, smoothstep, type ActiveStep } from "./timeline"
import { DEFAULT_PLANE_OPACITY } from "./state"
import type { EditHandle, Point2, PrimRole, RenderPrimitive, SceneGeometry, SceneVertex, StrokeStyle } from "./types"
import { MAX_FRAME_VERTICES, type FrameHeader, type MonGDWasm } from "./wasm"

const paper = "#FAF9F5"
const ink = "#202733"
const colors: Record<PrimRole, string> = {
  GroundLine: ink, RefPlane: "#8793A3", Given: "#28313F", PlanProj: "#087F8C",
  ElevProj: "#3455B8", Spatial: "#28313F", Trace: "#465B6D", Projector: "#8793A3",
  Recall: "#8793A3", Auxiliary: "#8793A3", Result: "#C45316", TrueLength: "#0F766E",
  Rabattement: "#7C3AED", Arc: "#7C3AED", RightAngle: "#596777",
  Shadow: "#35465D", LightRay: "#B8862C", SolidWire: "#344354", SectionCurve: "#C45316",
}
const widths: Partial<Record<PrimRole, number>> = {
  GroundLine: 1.8, Spatial: 2.3, Auxiliary: 0.9, Result: 2.6, TrueLength: 2,
  Shadow: 1.35, LightRay: 1.0, SolidWire: 1.5, SectionCurve: 2.6, Rabattement: 2.1,
}
const dash: Record<StrokeStyle, number[]> = { Solid: [], Dashed: [5, 4], Dotted: [2, 3] }

export interface Camera { yaw: number; pitch: number; zoom: number }
export const defaultCamera = (): Camera => ({ yaw: 0, pitch: 0, zoom: 1 })

interface Graphic {
  id: string
  role: PrimRole
  step: number
  indices: number[]
  kind: "point" | "stroke" | "fill" | "label"
  color?: string
  fill?: string
  alpha?: number
  width?: number
  style?: StrokeStyle
  label?: string
  offset?: [number, number]
  closed?: boolean
  grid?: boolean
}

function planeSheet(item: Graphic) {
  if (item.kind !== "fill") return null
  if (item.role === "RefPlane") return { color: item.fill!, fill: 0.105, cap: 0.35, border: 0.30, width: 0.65 }
  // The True Shape solver also uses the spatial suffix for the finite source polygon.
  if (item.id === "shape.spatial" || !(item.id.endsWith(".spatial") || item.id.endsWith(".auxiliary"))) return null
  if (item.role === "Given") return { color: "#7692AA", fill: 0.045, cap: 0.22, border: 0.24, width: 0.80 }
  if (item.role === "Auxiliary") return { color: "#8793A3", fill: 0.025, cap: 0.16, border: 0.18, width: 0.70 }
  return null
}

interface Drawing {
  vertices: readonly SceneVertex[]
  drafting: SceneVertex[] | null
  graphics: Graphic[]
  extent: number
}
const drawings = new WeakMap<SceneGeometry, Drawing>()

function graphic(primitive: RenderPrimitive, steps: Map<string, number>): Graphic | null {
  if ("Point" in primitive) {
    const p = primitive.Point
    return { id: p.id, role: p.role, step: steps.get(p.step_id) ?? 0, indices: [p.vertex], kind: "point", width: p.radius, label: p.label }
  }
  if ("Segment" in primitive) {
    const p = primitive.Segment
    if (p.role === "GroundLine") return null
    return { id: p.id, role: p.role, step: steps.get(p.step_id) ?? 0, indices: [p.a, p.b], kind: "stroke", width: p.width, style: p.style, label: p.label }
  }
  if ("Polyline" in primitive) {
    const p = primitive.Polyline
    return { id: p.id, role: p.role, step: steps.get(p.step_id) ?? 0, indices: p.vertices, kind: "stroke", width: p.width, style: p.style, closed: p.closed }
  }
  if ("Polygon" in primitive) {
    const p = primitive.Polygon
    if (p.role === "RefPlane") return null
    return { id: p.id, role: p.role, step: steps.get(p.step_id) ?? 0, indices: p.vertices, kind: "fill", alpha: p.fill_alpha, style: p.stroke_style, label: p.label, closed: true }
  }
  const p = primitive.Label
  if (p.role === "RefPlane" || p.role === "GroundLine") return null
  return { id: p.id, role: p.role, step: steps.get(p.step_id) ?? 0, indices: [p.vertex], kind: "label", label: p.text, offset: [p.dx, p.dy] }
}

function buildDrawing(scene: SceneGeometry | null): Drawing {
  const handles = scene?.handles ?? []
  const extent = Math.max(8, scene?.extent ?? 8, ...handles.map(h => Math.max(Math.abs(h.x), Math.abs(h.v)) + 0.6))
  const steps = new Map(scene?.steps.map((step, index) => [step.id, index + 1]))
  const graphics = (scene?.primitives ?? []).map(primitive => graphic(primitive, steps)).filter(g => g !== null)
  const vertices = [...(scene?.vertices ?? [])]
  const drafting: SceneVertex[] = []
  const x = extent
  const v = extent * 0.76
  function add(points: [number, number][], projection: "front" | "plan", config: Omit<Graphic, "id" | "indices" | "step">) {
    const indices = points.map(([x, v]) => {
      const index = vertices.length + drafting.length
      drafting.push({
        attachment: projection === "plan" ? "FoldingHorizontal" : "FixedFrontal",
        fade_flags: 0, x, y: projection === "plan" ? v : 0, z: projection === "front" ? v : 0,
        hx: 0, hy: 0, hz: 0, dx: 0, dy: 0, dz: 0,
      })
      return index
    })
    graphics.push({ ...config, id: `draft.${indices[0]}`, indices, step: 0 })
  }
  for (const plane of ["front", "plan"] as const) {
    const frontal = plane === "front"
    const color = frontal ? "#B7C2D8" : "#B3CAC7"
    add([[-x, 0], [x, 0], [x, v], [-x, v]], plane, {
      role: "RefPlane", kind: "fill", fill: frontal ? "#DEE5F3" : "#DCEBE5",
      color, closed: true,
    })
    const spacing = Math.max(1, Math.ceil(extent / 15))
    for (let i = -Math.floor(x); i < x; i++) {
      if (i % spacing) continue
      add([[i, 0], [i, v]], plane, { role: "RefPlane", kind: "stroke", color, width: i === 0 ? 0.9 : 0.45, grid: true })
      const tick = i % (2 * spacing) === 0 ? 0.14 : 0.08
      add([[i, 0], [i, tick]], plane, { role: "RefPlane", kind: "stroke", color: "#7E8C9C", width: 0.85, grid: true })
      if (frontal && i % (2 * spacing) === 0 && i !== 0) {
        add([[i, 0]], plane, { role: "RefPlane", kind: "label", label: String(i), color: "#687483", offset: [0, -14], grid: true })
      }
    }
    for (let i = spacing; i < v; i += spacing) {
      add([[-x, i], [x, i]], plane, { role: "RefPlane", kind: "stroke", color, width: 0.45, grid: true })
    }
    add([[-x + .42, v - .5]], plane, { role: "RefPlane", kind: "label", label: frontal ? "Π₂" : "Π₁", color: frontal ? colors.ElevProj : colors.PlanProj })
  }
  add([[-x - .23, 0], [x + .23, 0]], "front", { role: "GroundLine", kind: "stroke" })
  for (const side of [-1, 1]) {
    for (const v of [-.11, -.23]) {
      add([[side * (x - .55), v], [side * (x + .18), v]], "front", { role: "GroundLine", kind: "stroke", width: 1.25 })
    }
  }
  add([[x + .18, 0]], "front", { role: "GroundLine", kind: "label", label: "LT", offset: [17, -8] })
  if (vertices.length + drafting.length > MAX_FRAME_VERTICES) {
    return { vertices, drafting, graphics, extent }
  }
  return { vertices: vertices.concat(drafting), drafting: null, graphics, extent }
}

interface Label {
  x: number; y: number; color: string; text: string; opacity: number; offset?: [number, number]; grid?: boolean
}
interface Rect { left: number; top: number; right: number; bottom: number }
const labelOffsets: [number, number][] = [[1, -1], [1, 1], [-1, -1], [-1, 1], [0, -1], [0, 1], [1, 0], [-1, 0]]

export interface DrawOptions {
  progress: number
  rabattement: number
  step: ActiveStep
  camera: Camera
  grid: boolean
  projectors: boolean
  planeOpacity: number
  editable: boolean
  hovered: EditHandle | null
  selected: EditHandle | null
  ghost: Point2 | null
  placement: Point2 | null
  pointer: Point2 | null
}

export class DraftRenderer {
  private ctx: CanvasRenderingContext2D
  private width = 0
  private height = 0
  private header: FrameHeader | null = null
  private frame: Float64Array = new Float64Array(0)
  private aux: Float64Array = new Float64Array(0)
  private empty = buildDrawing(null)
  private reveal: number[] = []
  private lastScene: SceneGeometry | null = null
  private lastStep: ActiveStep | null = null
  private lastTick = 0
  frameMs = 0

  constructor(readonly canvas: HTMLCanvasElement, private readonly wasm: MonGDWasm) {
    const context = canvas.getContext("2d", { alpha: false })
    if (!context) throw new Error("Canvas 2D is unavailable.")
    this.ctx = context
  }

  toScreen(p: Point2) {
    const h = this.header
    return h ? { x: h.viewportCx + p.x * h.scale, y: h.viewportCy - p.v * h.scale } : { x: 0, y: 0 }
  }

  toEpure(x: number, y: number): Point2 {
    const h = this.header
    return h ? { x: (x - h.viewportCx) / h.scale, v: (h.viewportCy - y) / h.scale } : { x: 0, v: 0 }
  }

  get pixelsPerUnit() { return this.header?.scale ?? 1 }

  draw(scene: SceneGeometry | null, options: DrawOptions, time: number): boolean {
    const start = performance.now()
    const { ctx, canvas } = this
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return false
    this.width = width
    this.height = height
    const dpr = devicePixelRatio || 1
    const pixelWidth = Math.round(width * dpr)
    const pixelHeight = Math.round(height * dpr)
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight
    ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, width, height)
    const { progress, camera } = options
    const motion = choreography(progress, camera.yaw, camera.pitch)
    let drawing = scene ? drawings.get(scene) : this.empty
    if (!drawing && scene) {
      drawing = buildDrawing(scene)
      drawings.set(scene, drawing)
    }
    if (!drawing) return false
    const { extent, vertices, graphics, drafting } = drawing
    const scale = Math.min((width - 48) / (extent * 2.1), (height - 44) / (extent * 1.95))
    this.header = {
      ...motion, rabAngle: (scene?.rabattement?.target_angle ?? 0) * smoothstep(options.rabattement) * smoothstep(progress),
      focalDistance: extent * 3.2, targetX: 0, targetY: 0, targetZ: 0,
      scale: Math.max(0.1, scale) * (1 + (camera.zoom - 1) * smoothstep(progress)),
      viewportCx: width / 2, viewportCy: height / 2, nearPlane: 0.05,
    }
    this.frame = this.wasm.evalFrame(this.header, vertices, this.frame)
    let frame = this.frame
    if (drafting) {
      this.aux = this.wasm.evalFrame(this.header, drafting, this.aux)
      frame = new Float64Array(this.frame.length + this.aux.length)
      frame.set(this.frame)
      frame.set(this.aux, this.frame.length)
    }

    const count = scene?.steps.length ?? 0
    const activeStep = options.step === "all" ? count : options.step
    const sceneChanged = scene !== this.lastScene
    const immediate = sceneChanged || this.lastStep === null || matchMedia("(prefers-reduced-motion: reduce)").matches
    const delta = Math.min(1, Math.max(0.05, (time - this.lastTick) / 140))
    this.lastTick = time
    this.lastScene = scene
    this.lastStep = options.step
    let animating = false
    for (let i = 0; i <= count; i++) {
      const target = i <= activeStep ? 1 : 0
      const previous = this.reveal[i] ?? target
      const change = Math.min(delta, Math.abs(target - previous))
      this.reveal[i] = immediate ? target : previous + Math.sign(target - previous) * change
      animating ||= this.reveal[i] !== target
    }

    const commands = graphics.flatMap((item, index) => {
      if (item.grid && !options.grid) return []
      if ((item.role === "Projector" || item.role === "Recall") && !options.projectors) return []
      if (!item.indices.length) return []
      let opacity = 1
      let depth = 0
      for (const i of item.indices) {
        const offset = i * 4
        if (!Number.isFinite(frame[offset])) return []
        opacity = Math.min(opacity, frame[offset + 3])
        depth += frame[offset + 2]
      }
      opacity *= this.reveal[item.step] ?? 1
      if (opacity < 0.005) return []
      const sheet = planeSheet(item)
      const layer = sheet ? 0 : item.grid ? 1 : 2
      return [{ item, sheet, layer, opacity, depth: depth / item.indices.length, index }]
    })
    commands.sort((a, b) => {
      if (progress === 0) return a.layer - b.layer || a.index - b.index
      return a.depth - b.depth || Number(Boolean(b.sheet)) - Number(Boolean(a.sheet)) || a.index - b.index
    })
    const labels: Label[] = []
    const marks: Rect[] = []
    const planeScale = (options.planeOpacity ?? DEFAULT_PLANE_OPACITY) / DEFAULT_PLANE_OPACITY
    for (const { item, sheet, opacity } of commands) {
      if (item.kind === "point") {
        const i = item.indices[0] * 4
        marks.push({ left: frame[i] - 4, right: frame[i] + 4, top: frame[i + 1] - 4, bottom: frame[i + 1] + 4 })
      }
      this.paint(item, frame, opacity, progress, options.step !== "all" && item.step > 0 && item.step === activeStep, labels, sheet, planeScale)
    }
    this.paintLabels(labels, marks)
    if (options.editable) this.paintHandles(handlesForStep(scene, activeStep), options)
    this.frameMs = performance.now() - start
    return animating
  }

  private paint(item: Graphic, frame: Float64Array, opacity: number, progress: number, highlighted: boolean,
    labels: Label[], sheet: ReturnType<typeof planeSheet>, planeScale: number) {
    const { ctx } = this
    const color = item.color ?? sheet?.color ?? colors[item.role]
    ctx.save()
    const strokeAlpha = sheet?.border ?? (item.role === "Shadow" ? 0.78
      : item.role === "LightRay" ? (item.style === "Dashed" ? 0.38 : 0.68)
      : item.role === "SolidWire" ? 0.92 : 1)
    ctx.globalAlpha = opacity * strokeAlpha
    ctx.strokeStyle = ctx.fillStyle = color
    ctx.lineWidth = sheet?.width ?? widths[item.role] ?? item.width ?? 1.1
    if (item.role === "GroundLine" && item.width) ctx.lineWidth = item.width
    ctx.lineJoin = "round"
    ctx.lineCap = "round"
    ctx.setLineDash(dash[item.style ?? (
      item.role === "Recall" || item.role === "Projector" ? "Dotted" : item.role === "Arc" ? "Dashed" : "Solid"
    )])
    if (highlighted) {
      ctx.shadowColor = "#C4531677"
      ctx.shadowBlur = 7
    }
    if (item.role === "GroundLine" && progress > .02 && progress < .98) {
      ctx.shadowColor = "#B97D3B99"
      ctx.shadowBlur = 12 * Math.sin(Math.PI * progress)
    }
    const first = item.indices[0] * 4
    if (item.kind === "point") {
      ctx.beginPath()
      ctx.arc(frame[first], frame[first + 1], Math.max(2.2, item.width ?? 3), 0, Math.PI * 2)
      ctx.fill()
    } else if (item.kind !== "label") {
      ctx.beginPath()
      item.indices.forEach((index, i) => {
        const offset = index * 4
        if (i) ctx.lineTo(frame[offset], frame[offset + 1])
        else ctx.moveTo(frame[offset], frame[offset + 1])
      })
      if (item.closed) ctx.closePath()
      if (item.kind === "fill") {
        const fillAlpha = sheet ? Math.min(sheet.cap, Math.max(0, sheet.fill * planeScale))
          : item.role === "Shadow" ? 0.22
          : item.role === "SectionCurve" ? 0.075
          : item.role === "Rabattement" ? 0.065
          : (item.alpha ?? 0.2)
        if (fillAlpha > 0) {
          ctx.fillStyle = sheet?.color ?? color
          ctx.globalAlpha = opacity * fillAlpha
          ctx.fill()
          ctx.globalAlpha = opacity * strokeAlpha
        }
      }
      ctx.stroke()
    }
    if (item.label) {
      let x = 0
      let y = 0
      for (const index of item.indices) {
        x += frame[index * 4]
        y += frame[index * 4 + 1]
      }
      labels.push({ x: x / item.indices.length, y: y / item.indices.length, color, text: item.label,
        opacity, offset: item.offset, grid: item.grid })
    }
    ctx.restore()
  }

  private paintLabels(labels: Label[], occupied: Rect[]) {
    const { ctx } = this
    const placed = new Set<string>()
    ctx.save()
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.lineJoin = "round"
    for (const label of labels.sort((a, b) => Number(a.grid ?? false) - Number(b.grid ?? false))) {
      const key = `${label.text}:${Math.round(label.x / 5)}:${Math.round(label.y / 5)}`
      if (placed.has(key)) continue
      ctx.font = label.grid ? "10px ui-monospace, monospace" : "italic 600 14px Georgia, serif"
      const halfWidth = ctx.measureText(label.text).width / 2 + 3
      const offsets = labelOffsets.map(([x, y]): [number, number] => [x * (halfWidth + 7), y * 14])
      if (label.offset && (label.offset[0] || label.offset[1])) offsets.unshift(label.offset)
      for (const [dx, dy] of offsets) {
        const x = label.x + dx
        const y = label.y + dy
        const box = { left: x - halfWidth, right: x + halfWidth, top: y - 8, bottom: y + 8 }
        if (box.left < 3 || box.top < 3 || box.right > this.width - 3 || box.bottom > this.height - 3) continue
        if (occupied.some(b => box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top)) continue
        occupied.push(box)
        placed.add(key)
        ctx.globalAlpha = label.opacity
        ctx.lineWidth = label.grid ? 2 : 3.5
        ctx.strokeStyle = paper
        ctx.fillStyle = label.color
        ctx.strokeText(label.text, x, y)
        ctx.fillText(label.text, x, y)
        break
      }
    }
    ctx.restore()
  }

  private paintHandles(handles: EditHandle[], options: DrawOptions) {
    const { ctx } = this
    const focus = options.selected ?? options.hovered
    const handle = handles.find(h => h.id === focus?.id) ?? focus
    for (const h of handles) {
      if (!h.enabled || h.projection === "Spatial" || h.constraint === "RecallX" || h.constraint === "Locked") continue
      const { x, y } = this.toScreen(h)
      const active = handle?.id === h.id
      this.crosshair(x, y, h.projection === "Plan" ? colors.PlanProj : colors.ElevProj, active)
    }
    const anchor = options.placement ?? (options.selected && handle)
    if (anchor) {
      const { x } = this.toScreen(options.ghost ?? anchor)
      ctx.save()
      ctx.setLineDash([3, 5])
      ctx.strokeStyle = "#C4531680"
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, this.height)
      ctx.stroke()
      ctx.restore()
    }
    if (options.placement) {
      const plan = this.toScreen(options.placement)
      this.crosshair(plan.x, plan.y, colors.PlanProj, true)
      if (options.pointer) {
        const elevation = this.toScreen({ x: options.placement.x, v: options.pointer.v })
        this.crosshair(elevation.x, elevation.y, colors.ElevProj, true)
      }
    }
    if (options.ghost) {
      const { x, y } = this.toScreen(options.ghost)
      this.crosshair(x, y, colors.Result, true)
    }
    if (!handle) return
    const counterpart = handles.find(h => h.id !== handle.id && h.param_path === handle.param_path
      && h.projection !== handle.projection && h.projection !== "Spatial" && h.constraint !== "RecallX")
    const y = handle.projection === "Plan" ? -handle.v : counterpart ? -counterpart.v : null
    const z = handle.projection === "Elevation" ? handle.v : counterpart?.v ?? null
    const quadrant = y === null || z === null ? "" : y === 0 && z === 0 ? " · LT" : y === 0 ? " · Π₂" : z === 0 ? " · Π₁"
      : ` · Q-${z > 0 ? y > 0 ? "I" : "II" : y > 0 ? "IV" : "III"}`
    const number = (n: number | null) => n === null ? "–" : n.toFixed(2)
    const text = `x ${number(handle.x)}   y (afast.) ${number(y)}   z (cota) ${number(z)}${quadrant}`
    ctx.save()
    ctx.font = "11px ui-monospace, monospace"
    const w = ctx.measureText(text).width + 20
    const h = this.toScreen(handle)
    const left = Math.max(8, Math.min(this.width - w - 8, h.x - w / 2))
    const top = Math.max(35, Math.min(this.height - 33, h.y + 21))
    ctx.fillStyle = "#FFFEFA"
    ctx.strokeStyle = "#E4E0D8"
    ctx.beginPath()
    ctx.roundRect(left, top, w, 26, 13)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = ink
    ctx.textBaseline = "middle"
    ctx.fillText(text, left + 10, top + 13, Math.max(40, this.width - 36))
    ctx.restore()
  }

  private crosshair(x: number, y: number, color: string, active: boolean) {
    const { ctx } = this
    ctx.save()
    ctx.strokeStyle = color
    ctx.globalAlpha = active ? .85 : .3
    ctx.lineWidth = active ? 1 : .75
    if (active) {
      ctx.beginPath()
      ctx.arc(x, y, 9, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(x - 5, y)
    ctx.lineTo(x + 5, y)
    ctx.moveTo(x, y - 5)
    ctx.lineTo(x, y + 5)
    ctx.stroke()
    ctx.restore()
  }
}

export function handlesForStep(scene: SceneGeometry | null, _step: number): EditHandle[] {
  return scene?.handles ?? []
}
