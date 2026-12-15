import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three/webgpu'
import { daylight, lighting } from '../lighting.js'
import { demos, sceneSchema } from '../scene.js'

test('light controls rotate the key, preserve intensity at zero and restore defaults', () => {
  const scene = new Scene()
  const apply = lighting(scene)
  const key = scene.children.find((light) => light.castShadow)
  assert.ok(key.isDirectionalLight)
  apply({ sunAngle: 90, sunPower: 0, fill: 0 })
  assert.equal(key.intensity, 0)
  assert.ok(key.position.x > 0 && Math.abs(key.position.z) < 1e-6)
  assert.equal(scene.environmentIntensity, 0)
  apply({})
  assert.equal(key.intensity, daylight.sunPower)
  assert.ok(scene.environmentIntensity > 0)
})
test('reflection showcase preserves finishes and rejects invalid lighting', () => {
  const level = sceneSchema.parse(demos.reflections)
  assert.ok(level.objects.some((o) => o.type === 'mirror'))
  assert.ok(level.water && level.reflections)
  assert.deepEqual(
    level.objects.filter((o) => o.type === 'orb').map((o) => o.roughness),
    [0.05, 0.28, 0.75],
  )
  for (const bad of [{ sunPower: 7 }, { fill: -1 }, { sunAngle: 181 }])
    assert.throws(() => sceneSchema.parse({ ...level, ...bad }))
})
