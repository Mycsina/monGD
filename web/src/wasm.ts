import { attachmentCode, type SceneVertex, type SolveRequest, type SolveResponse } from "./types"

export const FRAME_HEADER_BYTES = 128
export const FRAME_VERTEX_BYTES = 80
export const FRAME_OUTPUT_BYTES = 32
export const MAX_FRAME_VERTICES = 16384

export interface FrameHeader {
  foldAngle: number
  emergence: number
  rabAngle: number
  yaw: number
  pitch: number
  perspective: number
  focalDistance: number
  targetX: number
  targetY: number
  targetZ: number
  scale: number
  viewportCx: number
  viewportCy: number
  nearPlane: number
}

export function packFrameHeader(view: DataView, header: FrameHeader, count: number): void {
  if (!Number.isInteger(count) || count < 0 || count > MAX_FRAME_VERTICES) {
    throw new RangeError("Invalid frame vertex count")
  }
  view.setUint32(0, 1, true)
  view.setUint32(4, count, true)
  view.setUint32(8, header.perspective > 0 ? 1 : 0, true)
  view.setUint32(12, 0, true)
  const values = [
    header.foldAngle, header.emergence, header.rabAngle, header.yaw, header.pitch,
    header.perspective, header.focalDistance, header.targetX, header.targetY, header.targetZ,
    header.scale, header.viewportCx, header.viewportCy, header.nearPlane,
  ]
  values.forEach((value, index) => view.setFloat64(16 + index * 8, value, true))
}

export function packFrameVertices(view: DataView, vertices: readonly SceneVertex[]): void {
  vertices.forEach((vertex, index) => {
    const offset = FRAME_HEADER_BYTES + index * FRAME_VERTEX_BYTES
    view.setUint32(offset, attachmentCode(vertex.attachment), true)
    view.setUint32(offset + 4, vertex.fade_flags, true)
    const values = [vertex.x, vertex.y, vertex.z, vertex.hx, vertex.hy, vertex.hz, vertex.dx, vertex.dy, vertex.dz]
    values.forEach((value, component) => view.setFloat64(offset + 8 + component * 8, value, true))
  })
}

type Call = (input: number, inputSize: number, output: number, capacity: number) => number
type HeapBuffer = { ptr: number; capacity: number }
interface EngineExports {
  memory: WebAssembly.Memory
  __wasm_call_ctors?: () => void
  blood_alloc: (size: number, alignment: number) => number
  blood_free: (ptr: number, size: number) => void
  mongd_solve_v1: Call
  mongd_frame_v1: Call
}

export class MonGDWasm {
  private solveInput: HeapBuffer = { ptr: 0, capacity: 0 }
  private solveOutput: HeapBuffer = { ptr: 0, capacity: 0 }
  private frameInput: HeapBuffer = { ptr: 0, capacity: 0 }
  private frameOutput: HeapBuffer = { ptr: 0, capacity: 0 }
  private packedVertices?: readonly SceneVertex[]
  private frame = new Float64Array(0)
  private encoder = new TextEncoder()
  private decoder = new TextDecoder()
  private disposed = false

  constructor(private readonly wasm: EngineExports) {
    for (const name of ["blood_alloc", "blood_free", "mongd_solve_v1", "mongd_frame_v1"] as const) {
      if (typeof wasm[name] !== "function") throw new Error(`The WASM engine is missing ${name}.`)
    }
    wasm.__wasm_call_ctors?.()
  }

  static async load(source: string | URL | Response | ArrayBuffer = "/mongd.wasm"): Promise<MonGDWasm> {
    let instance: WebAssembly.Instance
    if (source instanceof ArrayBuffer) {
      ;({ instance } = await WebAssembly.instantiate(source, {}))
    } else {
      const response = source instanceof Response ? source : await fetch(source)
      if (!response.ok) throw new Error(`WASM engine request failed (HTTP ${response.status}).`)
      try {
        ;({ instance } = await WebAssembly.instantiateStreaming(response.clone(), {}))
      } catch {
        ;({ instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {}))
      }
    }
    return new MonGDWasm(instance.exports as unknown as EngineExports)
  }

  private reserve(buffer: HeapBuffer, size: number): boolean {
    if (this.disposed) throw new Error("The WASM engine has been disposed.")
    if (buffer.capacity >= size) return false
    const capacity = Math.max(size, buffer.capacity * 2, 1024)
    const ptr = this.wasm.blood_alloc(capacity, 16) >>> 0
    if (!ptr) throw new Error("Could not allocate WASM memory.")
    if (buffer.ptr) this.wasm.blood_free(buffer.ptr, buffer.capacity)
    Object.assign(buffer, { ptr, capacity })
    return true
  }

  private invoke(call: Call, input: HeapBuffer, size: number, output: HeapBuffer, initial: number): number {
    this.reserve(output, initial)
    let written = call(input.ptr, size, output.ptr, output.capacity)
    while (written < -output.capacity) {
      this.reserve(output, -written)
      written = call(input.ptr, size, output.ptr, output.capacity)
    }
    if (written <= 0 || written > output.capacity) throw new Error("The WASM engine returned an invalid response.")
    return written
  }

  solve(req: SolveRequest): SolveResponse {
    const bytes = this.encoder.encode(JSON.stringify(req))
    this.reserve(this.solveInput, bytes.length)
    new Uint8Array(this.wasm.memory.buffer, this.solveInput.ptr, bytes.length).set(bytes)
    const written = this.invoke(this.wasm.mongd_solve_v1, this.solveInput, bytes.length, this.solveOutput, 8192)
    return JSON.parse(this.decoder.decode(new Uint8Array(this.wasm.memory.buffer, this.solveOutput.ptr, written)))
  }

  get memoryByteLength(): number { return this.wasm.memory.buffer.byteLength }

  // A new scene owns a new vertex array. The same array can be projected by both panes.
  evalFrame(header: FrameHeader, vertices: readonly SceneVertex[], outBuffer?: Float64Array): Float64Array {
    if (vertices.length > MAX_FRAME_VERTICES) throw new RangeError("Too many frame vertices.")
    const length = FRAME_HEADER_BYTES + vertices.length * FRAME_VERTEX_BYTES
    const allocated = this.reserve(this.frameInput, length)
    const input = new DataView(this.wasm.memory.buffer, this.frameInput.ptr, length)
    packFrameHeader(input, header, vertices.length)
    if (allocated || this.packedVertices !== vertices) {
      packFrameVertices(input, vertices)
      this.packedVertices = vertices
    }
    if (!vertices.length) return this.frame.subarray(0, 0)
    const required = vertices.length * FRAME_OUTPUT_BYTES
    const written = this.invoke(this.wasm.mongd_frame_v1, this.frameInput, length, this.frameOutput, 1024)
    if (written !== required) throw new Error("The WASM frame has an unexpected byte count.")
    const count = vertices.length * 4
    let target: Float64Array
    if (outBuffer) {
      target = outBuffer.length >= count ? outBuffer : new Float64Array(count)
    } else {
      if (this.frame.length < count) this.frame = new Float64Array(count)
      target = this.frame
    }
    const output = new DataView(this.wasm.memory.buffer, this.frameOutput.ptr, written)
    for (let i = 0; i < count; i++) target[i] = output.getFloat64(i * 8, true)
    return target.length === count ? target : target.subarray(0, count)
  }

  dispose(): void {
    if (this.disposed) return
    for (const buffer of [this.solveInput, this.solveOutput, this.frameInput, this.frameOutput]) {
      if (buffer.ptr) this.wasm.blood_free(buffer.ptr, buffer.capacity)
    }
    this.packedVertices = undefined
    this.disposed = true
  }
}
