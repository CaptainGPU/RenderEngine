import { Cubes } from '../cubes.js'
import { newPart, riggedModel } from '../parts.js'
import { importObj } from '../workshop.js'
import { clips, maxObjects } from '../scene.js'

import test from 'node:test'
import assert from 'node:assert/strict'
import { character } from '../animation.js'
import { FrameRate } from '../fps.js'
import { Physics } from '../physics.js'
import { Runtime } from '../runtime.js'
import { demos, sceneSchema, object } from '../scene.js'
import { Group } from 'three/webgpu'

function run(scene) {
  const models = new Map(
    scene.objects.map((data) => [
      data.id,
      { data, ...(data.type === 'actor' ? character(data.color) : { root: new Group() }) },
    ]),
  )
  return new Runtime(scene, models)
}
function step(game, n, ...keys) {
  for (let i = 0; i < n; i++) game.update(1 / 60, new Set(keys))
}
for (const [name, scene] of Object.entries(demos))
  test(name + ' is valid and round-trips', () =>
    assert.deepEqual(sceneSchema.parse(JSON.parse(JSON.stringify(scene))), scene),
  )

for (const rate of [12, 30, 59, 60, 90, 120, 144, 240])
  test('FPS ' + rate, () => {
    const counter = new FrameRate()
    for (let i = 0; i < rate; i++) assert.equal(counter.sample((i * 1000) / rate), null)
    const result = counter.sample(1000)
    assert.equal(result.fps, rate)
    assert.equal(result.ms, 1000 / rate)
    counter.reset()
    assert.equal(counter.sample(99999), null)
  })
test('FPS uses actual elapsed time including slow frames', () => {
  const f = new FrameRate()
  for (const t of [0, 20, 40, 80]) f.sample(t)
  assert.equal(f.sample(2000).fps, 2)
})
test('duplicate identifiers, invalid targets and bad geometry are rejected', () => {
  const scene = demos.lab
  for (const objects of [[...scene.objects, scene.objects[0]], [], [object('cube', 'bad', Infinity)]])
    assert.throws(() => sceneSchema.parse({ ...scene, objects }))
  assert.throws(() => sceneSchema.parse({ ...demos.empty, objects: [object('cube', '<img>')] }))
})
test('rig has independent named tracks and crossfades to idle', () => {
  const { animator, skeleton } = character('#ffaa00')
  const arm = skeleton.getBoneByName('arm1')
  animator.play('walk')
  animator.update(0.5)
  assert.ok(Math.abs(arm.rotation.x) > 0.5)
  animator.play('idle')
  animator.update(0.1)
  assert.ok(animator.current.getEffectiveWeight() > 0 && animator.current.getEffectiveWeight() < 1)
  animator.update(0.3)
  assert.ok(Math.abs(arm.rotation.x) < 0.001)
})
test('rigid body settles on static floor at multiple refresh rates', () => {
  for (const rate of [30, 60, 120]) {
    const p = new Physics(demos.lab.objects, () => {})
    for (let i = 0; i < rate * 3; i++) p.step(1 / rate)
    assert.ok(Math.abs(p.bodies.get('box').position.y - 0.95) < 0.03)
    assert.equal(p.bodies.get('floor').position.y, 0.05)
  }
})
test('launch crosses sensor without blocking and knocks down wall', () => {
  const game = run(demos.lab)
  step(game, 60)
  assert.ok(!game.models.get('hero').spin)
  game.emit('space')
  step(game, 15)
  assert.equal(game.models.get('hero').spin, true)
  step(game, 85)
  assert.ok(
    [...game.physics.bodies.values()].some(
      (b) => b.key.startsWith('brick') && Math.abs(b.position.z + 2) > 0.4,
    ),
  )
})
test('WASD route can collect all four spheres once', () => {
  const game = run(demos.game)
  for (const [n, key] of [
    [45, 'KeyA'],
    [15, 'KeyW'],
    [75, 'KeyD'],
    [15, 'KeyW'],
    [60, 'KeyA'],
    [45, 'KeyW'],
    [75, 'KeyD'],
    [15, 'KeyW'],
  ])
    step(game, n, key)
  assert.equal(game.collected.size, 4)
  game.emit('enter', 'hero', 'star0')
  assert.equal(game.collected.size, 4)
  game.emit('space')
  step(game, 10)
  assert.ok(game.physics.bodies.get('hero').position.y > 1.5)
})
test('click targets a single object', () => {
  const scene = { ...demos.empty, rules: [{ event: 'click', target: 'floor', action: 'toggle' }] }
  const game = run(scene)
  game.emit('click', 'other')
  assert.ok(game.models.get('floor').root.visible)
  game.emit('click', 'floor')
  assert.ok(!game.models.get('floor').root.visible)
})

test('one cube batch retains picking IDs when visibility changes', () => {
  const game = run(demos.lab)
  const batch = new Cubes(maxObjects)
  batch.update(game.models, true)
  assert.equal(batch.mesh.count, 19)
  game.models.get('box').root.visible = false
  batch.update(game.models)
  assert.equal(batch.mesh.count, 18)
  assert.equal(batch.ids[0], 'brick0')
  assert.equal(batch.ids.at(-1), 'brick17')
})
test('OBJ mesh is normalized and invalid input rejected', () => {
  const p = importObj('v 0 0 0\nv 0 5 0\nv 5 0 0\nf 1 2 3')
  assert.equal(p.vertices.length, 9)
  assert.equal(Math.max(...p.vertices), 1)
  assert.throws(() => importObj(''))
})
test('skin weights sum to one and manual bindings follow the chosen bone', () => {
  const rig = riggedModel([newPart('sphere'), { ...newPart('box'), bone: 'head' }])
  const meshes = rig.root.children.filter((m) => m.isSkinnedMesh)
  assert.equal(meshes.length, 2)
  for (const m of meshes) {
    const { skinIndex, skinWeight } = m.geometry.attributes
    for (let i = 0; i < skinIndex.count; i++) {
      assert.ok(Math.abs(skinWeight.getX(i) + skinWeight.getY(i) - 1) < 1e-5)
      if (m === meshes[1]) assert.equal(rig.skeleton.bones[skinIndex.getX(i)].name, 'head')
    }
  }
  for (const clip of Object.keys(clips)) {
    rig.animator.play(clip)
    rig.animator.update(0.4)
    assert.equal(rig.animator.current.getClip().name, clip)
    rig.root.updateMatrixWorld(true)
    rig.skeleton.update()
    assert.ok(rig.skeleton.boneMatrices.every(Number.isFinite))
  }
})
test('letter overrides round trip and reject invalid indices', () => {
  const title = structuredClone(demos.flame)
  const o = title.objects[0]
  o.letters = { 2: { speed: -1, heat: 0, color: '#112233' } }
  assert.deepEqual(sceneSchema.parse(title), title)
  o.letters['32'] = { speed: 0 }
  assert.throws(() => sceneSchema.parse(title))
})

test('controller keeps jump state past apex and rejects a second jump', () => {
  const game = run(demos.game)
  step(game, 160)
  const { controller: c } = game
  game.emit('space')
  step(game, 30)
  assert.equal(c.state, 'air')
  assert.ok(c.body.position.y > 2)
  const vy = c.body.velocity.y
  game.emit('space')
  assert.equal(c.body.velocity.y, vy)
  step(game, 12)
  assert.equal(c.state, 'air')
  step(game, 60)
  assert.equal(c.state, 'idle')
})
test('only selected player moves and sprint and crouch change gait', () => {
  const game = run({
    ...demos.game,
    objects: [...demos.game.objects, object('actor', 'friend', 2, 3, 1, 0.25)],
  })
  step(game, 15, 'KeyW', 'ShiftLeft')
  assert.equal(game.controller.state, 'run')
  assert.equal(game.physics.bodies.get('friend').position.z, 3)
  step(game, 6, 'KeyC')
  assert.equal(game.controller.state, 'crouch')
  assert.ok(game.controller.body.offset < 0.7)
  step(game, 6)
  assert.equal(game.controller.body.offset, 0.95)
})
test('a moved overhead object prevents standing until it clears', () => {
  const roof = { ...object('cube', 'roof', 5, 3, 1, 2.2), body: 'static' }
  const game = run({ ...demos.game, objects: [...demos.game.objects, roof] })
  step(game, 30, 'KeyC')
  const b = game.physics.bodies.get('roof')
  b.position.x = 0
  step(game, 3)
  assert.ok(game.controller.low)
  b.position.x = 0.95
  step(game, 3)
  assert.ok(!game.controller.low)
})
test('restarting the same clip rewinds playback', () => {
  const { animator } = character('#ffaa00')
  animator.play('dance')
  animator.update(0.35)
  animator.restart('dance')
  assert.equal(animator.current.time, 0)
})
test('static batches sleep and refresh after a block or physical movement', () => {
  const scene = {
    ...demos.empty,
    objects: [object('cube', 'test')],
    rules: [{ event: 'click', target: 'test', action: 'toggle' }],
  }
  const game = run(scene)
  const frame = () => game.update(1 / 60, new Set())
  assert.ok(frame())
  assert.ok(!frame())
  game.emit('click', 'test')
  assert.ok(frame())
  assert.ok(!frame())
  const lab = run(demos.lab)
  assert.ok(lab.update(1 / 60, new Set()))
  const batch = new Cubes(80)
  lab.models.get('box').data = { ...lab.models.get('box').data, roughness: 0.2 }
  batch.update(lab.models, true)
  assert.equal(batch.mesh.count, 18)
})
