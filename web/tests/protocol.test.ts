import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { categories, point, presets } from "../src/presets"
import { deserializeURL, serializeURL, StudioState } from "../src/state"
import { choreography, radians, Timeline } from "../src/timeline"
import { problemType, type HandleEdit, type ProblemSpec, type SolveRequest, type SolveResponse } from "../src/types"
import { MonGDWasm, type FrameHeader } from "../src/wasm"

const engineFile = Bun.file(new URL("../public/mongd.wasm", import.meta.url))
const hasEngine = await engineFile.exists()
const wasmTest = test.skipIf(!hasEngine)
let wasm: MonGDWasm

beforeAll(async () => {
  if (hasEngine) wasm = await MonGDWasm.load(await engineFile.arrayBuffer())
})
afterAll(() => wasm?.dispose())

function request(problem: ProblemSpec, edit: HandleEdit | null = null): SolveRequest {
  return { version: 1, problem, edit, extent: 8, visibility_mode: "OpaquePlanes" }
}

function solved(response: SolveResponse) {
  expect("Ok" in response).toBe(true)
  if ("Err" in response) throw new Error(JSON.stringify(response.Err.error))
  return response.Ok.scene
}

function presetProblem(id: string) {
  const preset = presets.find(preset => preset.id === id)
  if (!preset) throw new Error(`Missing preset ${id}`)
  return preset.problem
}

function frameHeader(progress: number): FrameHeader {
  return {
    ...choreography(progress), rabAngle: 0, focalDistance: 28,
    targetX: 0, targetY: 0, targetZ: 0, scale: 20,
    viewportCx: 320, viewportCy: 240, nearPlane: 0.05,
  }
}

test("the preset catalog contains 28 unique presets across all 10 categories", () => {
  expect(presets).toHaveLength(28)
  expect(new Set(presets.map(preset => preset.id)).size).toBe(28)
  expect(new Set(presets.map(preset => problemType(preset.problem))).size).toBe(10)
  for (const [kind, { defaultPreset }] of Object.entries(categories)) {
    expect(problemType(presetProblem(defaultPreset))).toBe(kind)
  }
  const state = new StudioState(() => { throw new Error("Sharing must not solve geometry") })
  for (const { id, problem } of presets) {
    const share = { ...state.share(0, 0, "all"), preset: id, problem }
    expect(deserializeURL(serializeURL(share))).toEqual(share)
  }
})

describe("Blood WASM solve protocol", () => {
  for (const preset of presets) {
    wasmTest(`solves preset ${preset.id}`, () => {
      const scene = solved(wasm.solve(request(preset.problem)))
      expect(scene.vertices.length).toBeGreaterThan(0)
      expect(scene.primitives.length).toBeGreaterThan(0)
      expect(scene.steps.length).toBeGreaterThanOrEqual(2)
      expect(scene.handles.length).toBeGreaterThan(0)
      if ("TrueShape" in preset.problem) expect(scene.rabattement?.available).toBe(true)
    })
  }

  wasmTest("a.plan updates x and y like numeric input and preserves z", () => {
    const problem = presetProblem("four-quadrant")
    if (!("LineStudy" in problem)) throw new Error("Expected LineStudy")
    const { a, b } = problem.LineStudy
    const dragged = solved(wasm.solve(request(problem, { handle_id: "a.plan", x: 2, v: -3 })))
    const numericProblem = { LineStudy: { a: point(2, 3, a.z), b } }
    const numeric = solved(wasm.solve(request(numericProblem)))
    expect(dragged.problem).toEqual(numericProblem)
    expect(dragged).toEqual(numeric)
  })

  wasmTest("a.elevation updates x and z and preserves y", () => {
    const problem = presetProblem("four-quadrant")
    if (!("LineStudy" in problem)) throw new Error("Expected LineStudy")
    const { a, b } = problem.LineStudy
    const scene = solved(wasm.solve(request(problem, { handle_id: "a.elevation", x: 1.5, v: 4.5 })))
    expect(scene.problem).toEqual({ LineStudy: { a: point(1.5, a.y, 4.5), b } })
  })

  wasmTest("v0.plan updates the vertex and keeps it on its plane", () => {
    const problem = presetProblem("triangle")
    const { problem: edited } = solved(wasm.solve(request(problem, { handle_id: "v0.plan", x: 2, v: -3 })))
    if (!("TrueShape" in edited) || !("Implicit" in edited.TrueShape.plane)) throw new Error("Expected an implicit TrueShape plane")
    const { a, b, c, d } = edited.TrueShape.plane.Implicit
    const { x, y, z } = edited.TrueShape.vertices[0]
    expect(x).toBe(2)
    expect(y).toBe(3)
    expect(Math.abs(a * x + b * y + c * z + d)).toBeLessThan(1e-12)
  })

  wasmTest("invalid and degenerate edits return structured errors and leave the engine usable", () => {
    const problem = presetProblem("frontal-line")
    if (!("LineStudy" in problem)) throw new Error("Expected LineStudy")
    const { b } = problem.LineStudy
    const invalid = wasm.solve(request(problem, { handle_id: "unknown", x: 0, v: 0 }))
    expect(invalid).toEqual({ Err: { error: {
      code: "InvalidReference", message: expect.any(String), field: "unknown",
    } } })
    const degenerate = wasm.solve(request(problem, { handle_id: "a.elevation", x: b.x, v: b.z }))
    expect(degenerate).toEqual({ Err: { error: {
      code: "CoincidentPoints", message: expect.any(String), field: expect.any(String),
    } } })
    expect(solved(wasm.solve(request(problem))).problem).toEqual(problem)
  })
})

describe("Blood WASM frame protocol", () => {
  wasmTest("flat projections are exact and intermediate frames retrace in reverse", () => {
    const { vertices } = solved(wasm.solve(request(presetProblem("four-quadrant"))))
    const flat = frameHeader(0)
    const progress = [0, 0.25, 0.5, 0.75, 1]
    const project = (p: number) => Array.from(wasm.evalFrame(frameHeader(p), vertices))
    const forward = progress.map(project)
    for (const frame of forward) {
      expect(frame.length).toBe(vertices.length * 4)
      expect(frame.every(Number.isFinite)).toBe(true)
    }
    vertices.forEach((vertex, index) => {
      const { x, y, z, attachment } = vertex
      const v = attachment === "FixedFrontal" || attachment === "ProjectorFromElevation" || attachment === "Fixed3D"
        ? z : -y
      expect(forward[0][index * 4]).toBe(flat.viewportCx + x * flat.scale)
      expect(forward[0][index * 4 + 1]).toBe(flat.viewportCy - v * flat.scale)
    })
    expect(forward[4]).not.toEqual(forward[0])
    for (let i = progress.length - 1; i >= 0; i--) {
      expect(project(progress[i])).toEqual(forward[i])
    }
  })

  wasmTest("growing one caller's output leaves other frame buffers intact", () => {
    const { vertices } = solved(wasm.solve(request(presetProblem("frontal-quad"))))
    const epure = wasm.evalFrame(frameHeader(0), vertices, new Float64Array(0))
    const saved = Array.from(epure)
    const space = wasm.evalFrame(frameHeader(1), vertices, new Float64Array(0))
    expect(space.buffer).not.toBe(epure.buffer)
    expect(Array.from(epure)).toEqual(saved)
    expect(wasm.evalFrame(frameHeader(1), vertices, space)).toBe(space)
  })

  wasmTest("linear memory stabilizes during 200 solve and frame cycles", async () => {
    const engine = await MonGDWasm.load(await engineFile.arrayBuffer())
    try {
      const initialMemory = engine.memoryByteLength
      const memory: number[] = []
      for (let i = 0; i < 200; i++) {
        const scene = solved(engine.solve(request(presets[i % presets.length].problem)))
        const frame = engine.evalFrame(frameHeader((i % 5) / 4), scene.vertices)
        expect(frame.length).toBe(scene.vertices.length * 4)
        memory.push(engine.memoryByteLength)
      }
      expect(engine.memoryByteLength).toBeGreaterThan(initialMemory)
      const warmup = presets.length * 3
      expect(memory.slice(warmup).every(bytes => bytes === memory[warmup])).toBe(true)
    } finally {
      engine.dispose()
    }
  })
})

describe("studio controls", () => {
  test("choreography reaches the orthographic and fully folded endpoints", () => {
    expect(choreography(0, 1, 1)).toEqual({ foldAngle: 0, yaw: 0, pitch: 0, perspective: 0, emergence: 0 })
    expect(choreography(1)).toEqual({
      foldAngle: Math.PI / 2, yaw: radians(32), pitch: radians(22), perspective: 0.85, emergence: 1,
    })
  })

  test("reduced motion jumps to the target and rewinding scales rabattement back to zero", () => {
    const timeline = new Timeline(() => {}, 1350, () => true)
    timeline.toggle()
    expect(timeline.foldProgress).toBe(1)
    expect(timeline.playing).toBe(false)
    timeline.setRabattement(0.8)
    timeline.setFold(0.25)
    expect(timeline.rabattementProgress).toBe(0.2)
    timeline.playTo(0)
    expect(timeline.foldProgress).toBe(0)
    expect(timeline.rabattementProgress).toBe(0)
    expect(timeline.playing).toBe(false)
  })

  wasmTest("undo and redo restore a full drag transaction and its solved scene", () => {
    const state = new StudioState(req => wasm.solve(req))
    state.initialize(null)
    const initial = state.scene!
    state.beginDrag(initial.handles.find(handle => handle.id === "a.plan")!)
    expect(state.edit({ handle_id: "a.plan", x: 1, v: -2 })).toBe(true)
    expect(state.edit({ handle_id: "a.plan", x: 2, v: -3 })).toBe(true)
    state.endDrag()
    const changed = state.scene!
    expect(changed.problem).not.toEqual(initial.problem)
    expect(state.canUndo).toBe(true)
    state.undo()
    expect(state.scene).toBe(initial)
    expect(state.exercise.problem).toEqual(initial.problem)
    expect(state.canUndo).toBe(false)
    expect(state.canRedo).toBe(true)
    state.redo()
    expect(state.scene).toBe(changed)
    expect(state.exercise.problem).toEqual(changed.problem)
    expect(state.canRedo).toBe(false)
  })

  wasmTest("a share hash round-trips the edited problem and the studio controls", () => {
    const state = new StudioState(req => wasm.solve(req))
    state.initialize(null)
    expect(state.loadPreset("triangle")).toBe(true)
    expect(state.edit({ handle_id: "v0.plan", x: 2, v: -3 })).toBe(true)
    expect(state.change({ ...state.exercise, visibilityMode: "AllSolid" })).toBe(true)
    state.view = "split"
    state.grid = false
    state.projectors = false
    state.setPlaneOpacity(72)
    const share = state.share(0.75, 0.4, 3)
    const hash = new URL(serializeURL(share), "https://example.test/").hash
    expect(deserializeURL(hash)).toEqual(share)
    expect(deserializeURL(serializeURL({ ...share, step: "all" }))).toEqual({ ...share, step: "all" })
    expect(deserializeURL("#exercise=%")).toBeNull()
    const restored = new StudioState(req => wasm.solve(req))
    expect(restored.initialize(deserializeURL(hash))).toBe(true)
    expect(restored.share(share.fold, share.rabattement, share.step)).toEqual(share)
  })

  test("plane opacity defaults to 35 and redraws without solving or adding undo history", () => {
    let redraws = 0
    const state = new StudioState(() => { throw new Error("Plane opacity must not solve geometry") }, () => { redraws++ })
    expect(state.planeOpacity).toBe(35)
    state.setPlaneOpacity(-5)
    expect(state.planeOpacity).toBe(0)
    state.setPlaneOpacity(105)
    expect(state.planeOpacity).toBe(100)
    state.setPlaneOpacity(100)
    expect(redraws).toBe(2)
    expect(state.error).toBeNull()
    expect(state.canUndo).toBe(false)
  })

  test("shared plane opacity round-trips and older links default to 35", () => {
    const state = new StudioState(() => { throw new Error("Sharing must not solve geometry") })
    for (const opacity of [0, 68, 100]) {
      state.setPlaneOpacity(opacity)
      const share = state.share(0, 0, "all")
      expect(deserializeURL(serializeURL(share))).toEqual(share)
    }

    const { planeOpacity, ...olderShare } = state.share(0, 0, "all")
    const olderHash = "#exercise=" + encodeURIComponent(JSON.stringify(olderShare))
    expect(deserializeURL(olderHash)).toEqual({ ...olderShare, planeOpacity: 35 })
    const malformedHash = "#exercise=" + encodeURIComponent(JSON.stringify({ ...olderShare, planeOpacity: "80" }))
    expect(deserializeURL(malformedHash)?.planeOpacity).toBe(35)
  })
})
