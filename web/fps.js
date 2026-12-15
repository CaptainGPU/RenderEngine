// One sample per rendered animation frame, independent of physics substeps
// and additional passes such as the reflection camera.
export class FrameRate {
  reset() {
    this.start = undefined
    this.frames = 0
  }
  constructor() {
    this.reset()
  }
  sample(now) {
    if (this.start === undefined) {
      this.start = now
      return null
    }
    this.frames++
    const ms = now - this.start
    if (ms < 1000) return null
    const result = { fps: (1000 * this.frames) / ms, ms: ms / this.frames }
    this.start = now
    this.frames = 0
    return result
  }
}
