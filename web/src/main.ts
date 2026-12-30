import { CanvasInteraction } from "./interaction"
import { exercisePath } from "../seo/content"
import { categories, presets } from "./presets"
import { DraftRenderer, type DrawOptions } from "./renderer"
import { deserializeURL, isUnmodifiedPreset, serializeURL, StudioState, type ShareState, type ViewMode } from "./state"
import { Timeline, type ActiveStep } from "./timeline"
import type { ProblemType, VisibilityMode } from "./types"
import { byId, StudioUI, updateExerciseGuide } from "./ui"
import { MonGDWasm } from "./wasm"

const editLimit = 0.08
const frameWindow = 60

function showStartupError(message: string) {
  const toast = byId("toast")
  toast.textContent = message
  toast.hidden = false
}

function start(wasm: MonGDWasm) {
  const entryPreset = document.body.dataset.preset
  const defaultPreset = categories.LineStudy.defaultPreset
  const webProtocol = location.protocol === "https:" || location.protocol === "http:"
  let lastAddress = location.href
  let presentedPreset = ""
  let presentedAsHome = false
  let ready = false
  let frame = 0
  let renderError: StudioState["error"] = null
  const frameTimes: number[] = []
  const state = new StudioState(request => wasm.solve(request), () => {
    syncSteps()
    requestDraw()
  })
  const timeline = new Timeline(requestDraw)
  const epure = new DraftRenderer(byId<HTMLCanvasElement>("epure"), wasm)
  const space = new DraftRenderer(byId<HTMLCanvasElement>("space"), wasm)
  const epureMode = () => {
    const orbit = state.view === "morph" && timeline.foldProgress > editLimit
    return { edit: !orbit, orbit }
  }
  const epureInteraction = new CanvasInteraction(epure, state, epureMode, requestDraw, (x, y, z) => ui.addPoint(x, y, z))
  const spaceInteraction = new CanvasInteraction(space, state, () => ({
    edit: false, orbit: state.view === "split",
  }), requestDraw, () => false)
  const ui: StudioUI = new StudioUI(state, timeline, () => {
    if (epureInteraction.adding) {
      epureInteraction.cancel()
      return
    }
    if (!epureMode().edit) timeline.setFold(0)
    epureInteraction.setAdding(true)
  }, () => epureInteraction.adding)

  function syncSteps() {
    timeline.stepCount = state.scene?.steps.length ?? 0
    if (timeline.activeStepIndex !== "all" && timeline.activeStepIndex > timeline.stepCount) {
      timeline.setStep(timeline.stepCount)
    }
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(draw)
  }

  function draw(time: number) {
    frame = 0
    const { edit } = epureMode()
    if (epureInteraction.adding && (!edit || state.kind !== "Sandbox")) epureInteraction.cancel()
    ui.refresh()
    const id = state.exercise.preset
    const isHome = location.pathname === "/" && id === defaultPreset
    if (presentedPreset !== id || presentedAsHome !== isHome) {
      updateExerciseGuide(id, isHome)
      presentedPreset = id
      presentedAsHome = isHome
    }
    byId("drag-hint").textContent = epureInteraction.adding
      ? epureInteraction.placement ? "Click the elevation to set the height" : "Click the plan to set the point"
      : edit ? "Drag a projection point to edit · Alt disables snapping" : "Drag to orbit · Scroll to zoom"
    const options: DrawOptions = {
      progress: state.view === "morph" ? timeline.foldProgress : 0,
      rabattement: timeline.rabattementProgress,
      step: timeline.activeStepIndex,
      camera: epureInteraction.camera,
      grid: state.grid,
      projectors: state.projectors,
      planeOpacity: state.planeOpacity,
      editable: edit,
      hovered: state.hovered,
      selected: state.selected,
      ghost: state.ghost,
      placement: epureInteraction.placement,
      pointer: epureInteraction.pointer,
    }
    const started = performance.now()
    try {
      const epureAnimating = epure.draw(state.scene, options, time)
      const spaceAnimating = state.view === "split" && space.draw(state.scene, {
        ...options,
        progress: 1,
        camera: spaceInteraction.camera,
        editable: false,
      }, time)
      if (epureAnimating || spaceAnimating) requestDraw()
      if (renderError && !state.error) ui.notify("")
      renderError = null
      frameTimes.push(performance.now() - started)
      if (frameTimes.length > frameWindow) frameTimes.shift()
      ready = state.scene !== null
    } catch (error) {
      ready = false
      renderError = { code: "FrameError", message: String(error), field: null }
      ui.notify(`The geometry engine could not draw the current frame. ${renderError.message}`, true)
    }
  }

  function cancelInteractions() {
    epureInteraction.cancel()
    spaceInteraction.cancel()
    state.hovered = state.selected = null
  }

  function setView(view: ViewMode) {
    if (state.view === view) return
    cancelInteractions()
    state.view = view
    requestDraw()
  }

  function loadPreset(id: string) {
    cancelInteractions()
    if (!state.loadPreset(id)) return false
    timeline.setStep("all")
    timeline.setRabattement(0)
    return true
  }

  function setPreset(id: string) {
    if (!loadPreset(id)) return false
    const path = exercisePath(id)
    if (webProtocol && (location.pathname !== path || location.search || location.hash)) {
      history.pushState({ preset: id }, "", path)
      lastAddress = location.href
    }
    return true
  }

  function fit() {
    epureInteraction.resetCamera()
    spaceInteraction.resetCamera()
  }

  function reset() {
    if (!loadPreset(state.exercise.preset)) return
    timeline.setFold(0)
    fit()
  }

  function restoreLocation(bodyPreset: string | undefined) {
    const saved = deserializeURL(location.hash)
    const queryPreset = new URLSearchParams(location.search).get("preset")
    const initialPreset = [queryPreset, bodyPreset].find(id => presets.some(preset => preset.id === id)) ?? defaultPreset
    const restored = state.initialize(saved, initialPreset) ? saved : null
    syncSteps()
    timeline.setFold(restored?.fold ?? 0)
    timeline.setRabattement(restored?.rabattement ?? 0)
    timeline.setStep(restored?.step ?? "all")
  }

  function navigate() {
    if (lastAddress === location.href) return
    lastAddress = location.href
    cancelInteractions()
    const pathPreset = presets.find(preset => exercisePath(preset.id) === location.pathname)?.id
    restoreLocation(location.pathname === "/" ? defaultPreset : pathPreset ?? entryPreset)
  }

  function fold(action: () => void) {
    setView("morph")
    action()
  }

  const togglePlay = () => fold(() => timeline.toggle())
  const toggleGrid = () => { state.grid = !state.grid; requestDraw() }
  const toggleProjectors = () => { state.projectors = !state.projectors; requestDraw() }
  const undo = () => state.undo()
  const redo = () => state.redo()
  const click = (id: string, handler: () => void) => byId(id).addEventListener("click", handler)
  const slider = (id: string, handler: (value: number) => void) => {
    const input = byId<HTMLInputElement>(id)
    input.addEventListener("input", () => handler(input.valueAsNumber))
  }

  const problem = byId<HTMLSelectElement>("problem")
  problem.addEventListener("change", () => setPreset(categories[problem.value as ProblemType].defaultPreset))
  const preset = byId<HTMLSelectElement>("preset")
  preset.addEventListener("change", () => setPreset(preset.value))
  const visibility = byId<HTMLSelectElement>("visibility")
  visibility.addEventListener("change", () => {
    cancelInteractions()
    state.change({ ...state.exercise, visibilityMode: visibility.value as VisibilityMode })
  })
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-view]")) {
    button.addEventListener("click", () => setView(button.dataset.view as ViewMode))
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-camera]")) {
    button.addEventListener("click", () => {
      const name = button.dataset.camera!
      if (name === "Épure") fold(() => timeline.playTo(0))
      else (state.view === "split" ? spaceInteraction : epureInteraction).cameraPreset(name)
    })
  }

  click("undo", undo)
  click("redo", redo)
  click("reset", reset)
  click("grid", toggleGrid)
  click("projectors", toggleProjectors)
  click("play", togglePlay)
  click("fold-back", () => fold(() => timeline.playTo(0)))
  click("fold-forward", () => fold(() => timeline.playTo(1)))
  click("step-back", () => timeline.step(-1))
  click("step-forward", () => timeline.step(1))
  click("step-play", () => timeline.toggleSteps())
  click("step-all", () => timeline.setStep("all"))
  slider("fold", progress => fold(() => timeline.setFold(progress)))
  slider("plane-opacity", value => state.setPlaneOpacity(value))
  slider("rabattement", progress => {
    if (state.view === "2d" || (state.view === "morph" && timeline.foldProgress === 0)) {
      fold(() => timeline.setFold(1))
    }
    timeline.setRabattement(progress)
  })

  const shareDialog = byId<HTMLDialogElement>("share-dialog")
  click("share", () => {
    const share = state.share(timeline.foldProgress, timeline.rabattementProgress, timeline.activeStepIndex)
    const url = new URL(webProtocol ? exercisePath(share.preset) : location.pathname, location.href)
    if (!webProtocol || !isUnmodifiedPreset(share)) url.hash = serializeURL(share)
    const input = byId<HTMLInputElement>("share-link")
    input.value = url.href
    shareDialog.showModal()
    input.select()
  })

  window.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing) return
    const target = event.target
    if (target instanceof HTMLElement && (target.matches("input, select, textarea") || target.isContentEditable)) {
      if (event.key === "Escape") {
        if (!shareDialog.open) event.preventDefault()
        target.blur()
      }
      return
    }
    if (shareDialog.open || event.altKey) return
    const key = event.key.toLowerCase()
    if (event.metaKey || event.ctrlKey) {
      if (key !== "z") return
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
      return
    }
    switch (key) {
      case " ": togglePlay(); break
      case "f": fold(() => timeline.reverse()); break
      case "1": setView("2d"); break
      case "2": setView("split"); break
      case "3": setView("morph"); break
      case "arrowleft":
      case "arrowright": {
        const direction = key === "arrowleft" ? -1 : 1
        if (event.shiftKey) fold(() => timeline.setFold(timeline.foldProgress + direction * 0.05))
        else timeline.step(direction)
        break
      }
      case "r": fit(); break
      case "g": toggleGrid(); break
      case "p": toggleProjectors(); break
      case "escape": cancelInteractions(); break
      default: return
    }
    event.preventDefault()
  })

  const resize = new ResizeObserver(requestDraw)
  resize.observe(byId("stage"))
  window.addEventListener("resize", requestDraw)
  window.addEventListener("hashchange", navigate)
  window.addEventListener("popstate", navigate)
  window.addEventListener("beforeunload", () => {
    ready = false
    cancelAnimationFrame(frame)
    resize.disconnect()
    wasm.dispose()
  })

  const debug = {
    get ready() { return ready },
    get state() {
      const scene = state.scene
      return {
        preset: state.exercise.preset,
        kind: state.kind,
        view: state.view,
        visibilityMode: state.exercise.visibilityMode,
        planeOpacity: state.planeOpacity,
        fold: timeline.foldProgress,
        rabattement: timeline.rabattementProgress,
        step: timeline.activeStepIndex,
        error: structuredClone(renderError ?? state.error),
        measurements: structuredClone(scene?.measurements ?? []),
        stepsCount: scene?.steps.length ?? 0,
        handlesCount: scene?.handles.length ?? 0,
        verticesCount: scene?.vertices.length ?? 0,
        primitivesCount: scene?.primitives.length ?? 0,
        lastFrameMs: frameTimes.at(-1) ?? 0,
      }
    },
    setPreset,
    setView,
    setPlaneOpacity: (value: number) => state.setPlaneOpacity(value),
    setFold: (progress: number) => timeline.setFold(progress),
    setRabattement: (progress: number) => timeline.setRabattement(progress),
    setStep: (step: ActiveStep) => timeline.setStep(step),
    applyEdit: (handleId: string, x: number, v: number) => state.edit({ handle_id: handleId, x, v }),
    undo,
    redo,
    reset,
    getHandles: () => structuredClone(state.scene?.handles ?? []),
    getScene: () => structuredClone(state.scene),
    handleScreenPos: (handleId: string) => {
      const h = state.scene?.handles.find(item => item.id === handleId)
      if (!h) return null
      const p = epure.toScreen(h)
      const rect = epure.canvas.getBoundingClientRect()
      return { x: rect.left + p.x, y: rect.top + p.y }
    },
  }
  Object.defineProperty(window, "__MONGD_DEBUG__", { value: Object.freeze(debug) })

  restoreLocation(entryPreset)
}

async function initialize() {
  let wasm: MonGDWasm
  try {
    wasm = await MonGDWasm.load("/mongd.wasm")
  } catch (error) {
    showStartupError(`Could not load the geometry engine. ${String(error)}`)
    return
  }

  try {
    start(wasm)
  } catch (error) {
    wasm.dispose()
    showStartupError(`Could not start the drafting studio. ${String(error)}`)
  }
}

void initialize()
