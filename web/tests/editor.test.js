import test from 'node:test'
import assert from 'node:assert/strict'
import { History, instantiate, prefab } from '../editor.js'
import { demos, sceneSchema } from '../scene.js'
import { gameHTML } from '../export.js'
import { hasWasm, skinWeights } from '../wasm/weights.js'

test('undo, redo, branching edits and bounded history', () => {
  const history = new History()
  history.record('1')
  assert.equal(history.move('2'), 1)
  assert.equal(history.move('1', true), 2)
  history.move('2')
  history.record('3')
  assert.equal(history.move('4', true), undefined)
  for (let i = 0; i < 100; i++) history.record(JSON.stringify(i))
  assert.equal(history.past.length, 40)
  history.clear()
  assert.equal(history.move('0'), undefined)
})
test('prefab copies retain material and independent event targets', () => {
  const template = prefab(demos.game, 'hero')
  const scene = structuredClone(demos.empty)
  const first = instantiate(scene, template)
  const second = instantiate(scene, template)
  assert.notEqual(first, second)
  scene.objects.at(-1).metalness = 1
  assert.equal(scene.objects.at(-2).metalness, 0.32)
  assert.deepEqual(
    scene.rules.map((r) => r.target),
    [first, first, second, second],
  )
  assert.ok(sceneSchema.safeParse(scene).success)
  assert.throws(() => sceneSchema.parse({ ...scene, player: 'floor' }))
})
test('Wasm and JS skin weights agree for edge cases and maximum OBJ size', () => {
  assert.equal(hasWasm, true)
  const xyz = Float32Array.from({ length: 180000 }, (_, i) => Math.sin(i) * 1.9)
  xyz.set([0.27, 0.72, 0, -0.27, 0.76, 0, 0.41, 1.58, 0, 0, 0.94, 0])
  const [joints, weights] = skinWeights(xyz)
  const [jsJoints, jsWeights] = skinWeights(xyz, false)
  assert.deepEqual(joints, jsJoints)
  assert.ok(weights.every((w, i) => Math.abs(w - jsWeights[i]) < 1e-6))
  skinWeights(new Float32Array(3))
  assert.deepEqual(joints, jsJoints)
  assert.throws(() => skinWeights(new Float32Array(180003)))
})
test('export isolates the level data and preserves non-ASCII text', () => {
  const level = { text: 'ПРОМІНЬ </script>' }
  const html = gameHTML(level, 'void 0')
  assert.deepEqual(JSON.parse(html.split('id="level">')[1].split('</script>')[0]), level)
})

test('prefab allocates a unique ID even when the source and copies already exist', () => {
  const scene = structuredClone(demos.game)
  const template = prefab(scene, 'hero')
  assert.equal(instantiate(scene, template), 'hero_1')
  assert.equal(instantiate(scene, template), 'hero_2')
  assert.equal(sceneSchema.parse(scene).player, 'hero')
  assert.throws(() => instantiate(scene, demos.game))
})
test('JS fallback works if browser policy forbids Wasm', async () => {
  const original = globalThis.WebAssembly
  try {
    globalThis.WebAssembly = undefined
    const fallback = await import('../wasm/weights.js?fallback')
    assert.equal(fallback.hasWasm, false)
    const data = new Float32Array([0, 0, 0, 0.5, 1, 0])
    assert.deepEqual(fallback.skinWeights(data), skinWeights(data, false))
  } finally {
    globalThis.WebAssembly = original
  }
})
