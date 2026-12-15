import binary from './module.js'
let kernel
try {
  const bytes = Uint8Array.from(atob(binary), (c) => c.charCodeAt(0))
  kernel = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
} catch {
  // Scripting policy or browser support may prevent Wasm compilation.
}
export const hasWasm = !!kernel
export const boneOrder = [
  'hips',
  'spine',
  'head',
  'arm-1',
  'thigh-1',
  'shin-1',
  'arm1',
  'thigh1',
  'shin1',
]

export function skinWeights(xyz, wasm = hasWasm) {
  const count = xyz.length / 3
  if (!Number.isInteger(count) || count > 60000) throw RangeError('Expected up to 60000 xyz vertices')
  if (wasm && kernel) {
    const { memory, skin, __heap_base } = kernel
    const start = __heap_base.value
    const joints = start + count * 12
    const weights = joints + count * 8
    const missing = weights + count * 16 - memory.buffer.byteLength
    if (missing > 0) memory.grow(Math.ceil(missing / 65536))
    new Float32Array(memory.buffer, start, xyz.length).set(xyz)
    skin(start, joints, weights, count)
    // Copy out before the next part reuses the scratch space.
    return [
      new Uint16Array(memory.buffer, joints, count * 4).slice(),
      new Float32Array(memory.buffer, weights, count * 4).slice(),
    ]
  }
  const joints = new Uint16Array(count * 4),
    weights = new Float32Array(count * 4)
  const f = Math.fround
  for (let i = 0; i < count; i++) {
    const x = Math.abs(xyz[i * 3]),
      y = xyz[i * 3 + 1],
      arm = xyz[i * 3] < 0 ? 3 : 6
    let a = 1,
      b = 2,
      t = (y - f(1.46)) / f(0.18)
    if (x > f(0.27) && y > f(0.72) && y < f(1.58)) {
      b = arm
      t = (x - f(0.27)) / f(0.1)
    } else if (y < f(0.94)) {
      a = arm + 2
      b = arm + 1
      t = (y - f(0.38)) / f(0.2)
      if (y > f(0.76)) {
        a = b
        b = 0
        t = (y - f(0.76)) / f(0.18)
      }
    }
    joints[i * 4] = a
    joints[i * 4 + 1] = b
    weights[i * 4 + 1] = Math.min(1, Math.max(0, t))
    weights[i * 4] = 1 - weights[i * 4 + 1]
  }
  return [joints, weights]
}
