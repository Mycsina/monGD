import { defaultCamera, type Camera, type DraftRenderer } from "./renderer"
import type { StudioState } from "./state"
import { clamp, radians } from "./timeline"
import type { EditHandle, Point2 } from "./types"

const isEditable = (handle: EditHandle) =>
  handle.enabled && handle.projection !== "Spatial" && handle.constraint !== "Locked"

export function hitHandle(renderer: DraftRenderer, handles: EditHandle[], x: number, y: number, radius: number) {
  let nearest: EditHandle | null = null
  let best = radius
  for (const handle of handles.filter(isEditable)) {
    if (handle.constraint === "RecallX") continue
    const position = renderer.toScreen(handle)
    const distance = Math.hypot(position.x - x, position.y - y)
    if (distance <= best) {
      nearest = handle
      best = distance
    }
  }
  if (nearest) return nearest
  for (const handle of handles.filter(h => isEditable(h) && h.constraint === "RecallX")) {
    const position = renderer.toScreen(handle)
    const ground = renderer.toScreen({ x: handle.x, v: 0 }).y
    const ordinates = handles.filter(h => h.param_path === handle.param_path && h.x === handle.x)
      .map(h => renderer.toScreen(h).y)
    const dy = Math.max(0, Math.min(ground, position.y, ...ordinates) - y, y - Math.max(ground, position.y, ...ordinates))
    const distance = Math.hypot(position.x - x, dy)
    if (distance <= best) {
      nearest = handle
      best = distance
    }
  }
  return nearest
}

function nearestSnap(value: number, candidates: number[], radius: number): number {
  let result = value
  let best = radius
  for (const candidate of candidates) {
    const distance = Math.abs(candidate - value)
    if (distance <= best) {
      result = candidate
      best = distance
    }
  }
  return result
}

export function snapPoint(p: Point2, pixelsPerUnit: number, handles: EditHandle[], modifiers: { altKey: boolean; shiftKey: boolean }, handle?: EditHandle): Point2 {
  const radius = 8 / pixelsPerUnit
  const grid = (value: number) => [Math.round(value * 2) / 2, Math.round(value)]
  const xs = handles.filter(h => isEditable(h) && h.param_path !== handle?.param_path).map(h => h.x)
  return {
    x: modifiers.shiftKey && handle ? handle.x : modifiers.altKey ? p.x : nearestSnap(p.x, [...grid(p.x), ...xs], radius),
    v: handle?.constraint === "TraceHinge" ? 0
      : handle?.constraint === "RecallX" ? handle.v
      : modifiers.altKey ? p.v : Math.abs(p.v) <= radius ? 0 : nearestSnap(p.v, grid(p.v), radius),
  }
}

type Drag =
  | { kind: "edit"; id: number; handle: EditHandle; x: number; y: number; scale: number; dirty: boolean }
  | { kind: "orbit"; id: number; x: number; y: number }
  | { kind: "place"; id: number; x: number; y: number; radius: number }

export class CanvasInteraction {
  camera: Camera = defaultCamera()
  adding = false
  placement: Point2 | null = null
  pointer: Point2 | null = null
  private drag: Drag | null = null

  constructor(
    private readonly renderer: DraftRenderer,
    private readonly state: StudioState,
    private readonly mode: () => { edit: boolean; orbit: boolean },
    private readonly update: () => void,
    private readonly add: (x: number, y: number, z: number) => boolean,
  ) {
    const canvas = renderer.canvas
    canvas.addEventListener("pointerdown", this.down)
    canvas.addEventListener("pointermove", this.move)
    window.addEventListener("pointermove", this.windowMove)
    window.addEventListener("pointerup", this.up)
    window.addEventListener("pointercancel", this.cancelPointer)
    window.addEventListener("blur", this.windowBlur)
    canvas.addEventListener("pointerleave", () => {
      if (!this.drag && this.mode().edit) {
        this.state.hovered = null
        this.pointer = null
        this.update()
      }
    })
    canvas.addEventListener("wheel", event => {
      if (!this.mode().orbit) return
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1
      this.camera.zoom = Math.max(.45, Math.min(3.2, this.camera.zoom * Math.exp(-event.deltaY * unit * .0012)))
      this.update()
    }, { passive: false })
    canvas.addEventListener("dblclick", () => {
      if (this.mode().orbit) this.resetCamera()
    })
  }

  resetCamera() {
    this.camera = defaultCamera()
    this.update()
  }

  cameraPreset(name: string) {
    const presets: Record<string, [number, number]> = { Isometric: [45, 35.264], Top: [0, 90], Front: [0, 0] }
    const angles = presets[name]
    if (!angles) return
    this.camera = { yaw: radians(angles[0] - 32), pitch: radians(angles[1] - 22), zoom: 1 }
    this.update()
  }

  setAdding(active: boolean) {
    this.adding = active
    this.placement = null
    this.pointer = null
    this.update()
  }

  cancel() {
    const drag = this.drag
    this.drag = null
    if (drag?.kind === "edit") this.state.endDrag(true)
    if (drag && this.renderer.canvas.hasPointerCapture(drag.id)) this.renderer.canvas.releasePointerCapture(drag.id)
    this.setAdding(false)
  }

  private local(event: PointerEvent) {
    const rect = this.renderer.canvas.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  private down = (event: PointerEvent) => {
    if (event.button !== 0 || this.drag) return
    const { x, y } = this.local(event)
    const mode = this.mode()
    const radius = event.pointerType === "touch" ? 22 : 12
    if (mode.edit) {
      const handle = hitHandle(this.renderer, this.state.scene?.handles ?? [], x, y, radius)
      if (handle && !(this.adding && this.placement)) {
        this.drag = { kind: "edit", id: event.pointerId, handle, x, y, scale: this.renderer.pixelsPerUnit, dirty: false }
        this.state.beginDrag(handle)
      } else if (this.adding) {
        this.drag = { kind: "place", id: event.pointerId, x, y, radius }
      } else {
        this.state.selected = null
        this.update()
      }
    } else if (mode.orbit) {
      this.drag = { kind: "orbit", id: event.pointerId, x, y }
    }
    if (this.drag) {
      event.preventDefault()
      try { this.renderer.canvas.setPointerCapture(event.pointerId) } catch {}
      this.update()
    }
  }

  private windowMove = (event: PointerEvent) => {
    if (this.drag && event.target !== this.renderer.canvas) this.move(event)
  }

  private windowBlur = () => {
    if (this.drag) this.cancel()
  }

  private move = (event: PointerEvent) => {
    const { x, y } = this.local(event)
    const drag = this.drag
    if (!drag) {
      if (!this.mode().edit) return
      const handles = this.state.scene?.handles ?? []
      this.state.hovered = hitHandle(this.renderer, handles, x, y, event.pointerType === "touch" ? 22 : 12)
      this.pointer = this.adding
        ? snapPoint(this.renderer.toEpure(x, y), this.renderer.pixelsPerUnit, handles, event)
        : null
      this.renderer.canvas.style.cursor = this.state.hovered ? "grab" : this.adding ? "crosshair" : ""
      this.update()
      return
    }
    if (event.pointerId !== drag.id) return
    const mode = this.mode()
    if (drag.kind === "orbit" ? !mode.orbit : !mode.edit) {
      this.cancel()
      return
    }
    if (drag.kind === "edit") {
      if (!drag.dirty && Math.hypot(x - drag.x, y - drag.y) < 2) return
      drag.dirty = true
      const coordinates = snapPoint({
        x: drag.handle.x + (x - drag.x) / drag.scale,
        v: drag.handle.v - (y - drag.y) / drag.scale,
      }, drag.scale, this.state.scene?.handles ?? [], event, drag.handle)
      this.state.edit({ handle_id: drag.handle.id, ...coordinates })
    } else if (drag.kind === "orbit") {
      this.camera.yaw += (x - drag.x) * .007
      const pitch = radians(22) + this.camera.pitch + (y - drag.y) * .007
      this.camera.pitch = (clamp(pitch / Math.PI + .5) - .5) * Math.PI - radians(22)
      drag.x = x
      drag.y = y
      this.update()
    }
  }

  private up = (event: PointerEvent) => {
    const drag = this.drag
    if (!drag || drag.id !== event.pointerId) return
    const mode = this.mode()
    if (drag.kind === "orbit" ? !mode.orbit : !mode.edit) {
      this.cancel()
      return
    }
    if (drag.kind === "edit") {
      this.move(event)
      this.state.endDrag()
    } else if (drag.kind === "place") {
      const { x, y } = this.local(event)
      if (Math.hypot(x - drag.x, y - drag.y) <= drag.radius) {
        const p = snapPoint(this.renderer.toEpure(x, y), this.renderer.pixelsPerUnit, this.state.scene?.handles ?? [], event)
        if (!this.placement) this.placement = p
        else if (this.add(this.placement.x, -this.placement.v, p.v)) this.setAdding(false)
      }
    }
    this.drag = null
    if (this.renderer.canvas.hasPointerCapture(event.pointerId)) {
      this.renderer.canvas.releasePointerCapture(event.pointerId)
    }
    this.update()
  }

  private cancelPointer = (event: PointerEvent) => {
    if (this.drag?.id !== event.pointerId) return
    if (this.drag.kind === "edit") this.state.endDrag(true)
    this.drag = null
    this.update()
  }
}
