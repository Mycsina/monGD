export const clamp = (value: number) => Math.min(1, Math.max(0, value))
export const smoothstep = (t: number) => t * t * (3 - 2 * t)
export const radians = (degrees: number) => degrees * Math.PI / 180

export function choreography(progress: number, orbitYaw = 0, orbitPitch = 0) {
  const p = clamp(progress)
  const blend = smoothstep(p)
  return {
    foldAngle: Math.PI / 2 * blend,
    yaw: radians(32) * smoothstep(clamp((p - 0.08) / 0.82)) + orbitYaw * blend,
    pitch: radians(22) * smoothstep(clamp((p - 0.12) / 0.83)) + orbitPitch * blend,
    perspective: 0.85 * smoothstep(clamp((p - 0.25) / 0.75)),
    emergence: smoothstep(clamp((p - 0.30) / 0.58)),
  }
}

export type ActiveStep = number | "all"

export class Timeline {
  foldProgress = 0
  rabattementProgress = 0
  activeStepIndex: ActiveStep = "all"
  playing = false
  stepsPlaying = false
  target: 0 | 1 = 1
  stepCount = 0
  private raf = 0
  private lastTime = 0
  private stepElapsed = 0

  constructor(
    private readonly onChange: () => void,
    readonly duration = 1350,
    private readonly reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  ) {}

  private animate = (time: number) => {
    this.raf = 0
    const elapsed = this.lastTime ? time - this.lastTime : 0
    this.lastTime = time
    if (this.playing) {
      this.applyFold(clamp(this.foldProgress + Math.sign(this.target - this.foldProgress) * elapsed / this.duration))
      this.playing = this.target === 1 ? this.foldProgress < 1 : this.foldProgress > 0
    }
    if (this.stepsPlaying) {
      this.stepElapsed += elapsed
      if (this.stepElapsed >= 1150) {
        this.stepElapsed %= 1150
        this.step(1, false)
        this.stepsPlaying = this.activeStepIndex !== this.stepCount
      }
    }
    this.onChange()
    this.schedule()
  }

  private schedule() {
    if (this.playing || this.stepsPlaying) {
      if (!this.raf) this.raf = requestAnimationFrame(this.animate)
    } else {
      if (this.raf) cancelAnimationFrame(this.raf)
      this.raf = 0
      this.lastTime = 0
    }
  }

  private applyFold(progress: number) {
    if (progress < this.foldProgress) {
      this.rabattementProgress *= progress / this.foldProgress
    }
    this.foldProgress = progress
  }

  setFold(progress: number) {
    this.playing = false
    this.applyFold(clamp(progress))
    this.schedule()
    this.onChange()
  }

  playTo(target: 0 | 1) {
    this.target = target
    this.playing = target !== this.foldProgress
    if (this.reducedMotion()) this.setFold(target)
    else {
      this.schedule()
      this.onChange()
    }
  }

  toggle() {
    if (this.playing) {
      this.playing = false
      this.schedule()
      this.onChange()
    } else {
      this.playTo(this.foldProgress === 1 ? 0 : this.foldProgress === 0 ? 1 : this.target)
    }
  }

  reverse() {
    this.playTo(this.playing || (this.foldProgress > 0 && this.foldProgress < 1)
      ? this.target === 1 ? 0 : 1
      : this.foldProgress === 0 ? 1 : 0)
  }

  setRabattement(progress: number) {
    this.rabattementProgress = clamp(progress)
    this.onChange()
  }

  setStep(index: ActiveStep) {
    this.activeStepIndex = index === "all" ? index : Math.min(this.stepCount, Math.max(0, index))
    this.stepsPlaying = false
    this.schedule()
    this.onChange()
  }

  step(direction: -1 | 1, notify = true) {
    const current = this.activeStepIndex === "all"
      ? direction > 0 ? 0 : this.stepCount + 1
      : this.activeStepIndex
    const index = Math.min(this.stepCount, Math.max(0, current + direction))
    if (notify) this.setStep(index)
    else this.activeStepIndex = index
  }

  toggleSteps() {
    if (!this.stepCount) return
    this.stepsPlaying = !this.stepsPlaying
    if (this.stepsPlaying && (this.activeStepIndex === "all" || this.activeStepIndex === this.stepCount)) {
      this.activeStepIndex = 1
    }
    if (this.activeStepIndex === this.stepCount) this.stepsPlaying = false
    this.stepElapsed = 0
    this.schedule()
    this.onChange()
  }
}
