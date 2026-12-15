import { lighting, captureSky } from './lighting.js'
import { Cubes } from './cubes.js'
import { maxObjects } from './scene.js'
import { FrameRate } from './fps.js'
import * as T from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { model, landscape, water } from './art.js'
import { Runtime } from './runtime.js'

export async function viewport(canvas, pick) {
  const renderer = new T.WebGPURenderer({
    canvas,
    antialias: true,
    forceWebGL: location.search.includes('webgl'),
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  await renderer.init()
  document.querySelector('#api').textContent = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'
  const camera = new T.PerspectiveCamera(48, 1, 0.1, 200)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.maxDistance = 42
  controls.minDistance = 2
  controls.maxPolarAngle = Math.PI / 2 - 0.04
  const scene = new T.Scene()
  landscape(scene)
  const illuminate = lighting(scene)
  captureSky(scene, renderer)
  const environment = water(scene)
  const models = new Map()
  const cubes = new Cubes(maxObjects)
  scene.add(cubes.mesh)
  const keys = new Set()
  let workshop,
    runtime,
    logo,
    elapsed = 0,
    last = performance.now()
  const counter = new FrameRate()
  const label = document.querySelector('#fps')
  function resetFPS() {
    counter.reset()
    label.textContent = ''
    last = performance.now()
  }
  document.addEventListener('visibilitychange', resetFPS)
  function home() {
    if (workshop) return workshop.home()
    const distance = Math.max(1, 1.2 / camera.aspect)
    camera.position.set(
      ...(logo ? [0, 3.3, 11 * distance] : [5 * distance, 7 * distance, 13 * distance]),
    )
    controls.target.set(0, logo ? 2 : 0.9, 0)
    controls.update()
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  new ResizeObserver(resize).observe(canvas)
  function sync(data, play = false, reframe = false) {
    resetFPS()
    if (play || runtime) elapsed = 0
    runtime = null
    keys.clear()
    for (const [id, m] of models) {
      if (data.objects.includes(m.data) && m.snapshot === JSON.stringify(m.data)) {
        if (play || m.dirty) {
          const o = m.data
          m.root.position.set(o.x, o.y, o.z)
          m.root.rotation.set(0, T.MathUtils.degToRad(o.rotation), 0)
          m.root.scale.setScalar(o.scale)
          m.root.visible = true
          m.spin = m.pulse = m.moving = false
          m.animator?.restart(o.clip ?? 'idle')
        }
        m.dirty = play
        continue
      }
      m.dispose?.()
      scene.remove(m.root)
      m.root.traverse((child) => {
        child.geometry?.dispose()
        child.material?.map?.dispose()
        child.material?.dispose()
        child.dispose?.()
      })
      m.skeleton?.dispose()
      models.delete(id)
    }
    for (const o of data.objects) {
      if (models.has(o.id)) continue
      const m = model(o)
      m.snapshot = JSON.stringify(o)
      m.dirty = play
      models.set(o.id, m)
      scene.add(m.root)
    }
    cubes.update(models, true)
    environment(data)
    illuminate(data)
    logo = data.objects.some((o) => o.type === 'logo')
    if (play) runtime = new Runtime(data, models)
    if (reframe) home()
  }
  const ray = new T.Raycaster()
  let down
  canvas.onpointerdown = (e) => {
    down = [e.clientX, e.clientY]
  }
  canvas.onpointerup = (e) => {
    if (workshop) return
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(
      { x: (2 * (e.clientX - r.left)) / r.width - 1, y: 1 - (2 * (e.clientY - r.top)) / r.height },
      camera,
    )
    const roots = [...models.values()].map((m) => m.root).filter((o) => o.visible)
    if (cubes.mesh.visible) roots.push(cubes.mesh)
    const intersection = ray.intersectObjects(roots)[0]
    let hit = intersection?.object
    if (hit === cubes.mesh) hit = models.get(cubes.ids[intersection.instanceId]).root
    while (hit && !hit.userData.id) hit = hit.parent
    if (hit) runtime ? runtime.emit('click', hit.userData.id) : pick(hit.userData.id)
  }
  window.addEventListener('keydown', (e) => {
    if (!runtime || e.target.matches('input,select')) return
    keys.add(e.code)
    if (e.code === 'Space') {
      e.preventDefault()
      if (!e.repeat) runtime.emit('space')
    }
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => keys.clear())
  renderer.setAnimationLoop(() => {
    if (document.hidden) return
    const now = performance.now()
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    elapsed += dt
    if (runtime?.update(dt, keys)) cubes.update(models)
    if (!workshop)
      for (const m of models.values()) {
        m.animate?.(elapsed)
        m.animator?.update(dt)
      }
    workshop?.update(dt)
    controls.update()
    renderer.render(workshop?.scene ?? scene, camera)
    const rate = counter.sample(performance.now())
    if (rate) label.textContent = rate.fps.toFixed(1) + ' FPS · ' + rate.ms.toFixed(1) + ' мс'
    if (runtime?.scene.rules.some((r) => r.action === 'score')) {
      const n = runtime.scene.objects.filter((o) => o.body === 'trigger').length
      const score = runtime.collected.size
      document.querySelector('#hint').textContent =
        score === n
          ? 'Перемога! ' + n + ' / ' + n
          : 'WASD · Shift — біг · C — присісти · Пробіл — стрибок · ' + score + ' / ' + n
    }
  })
  function edit(create) {
    workshop?.dispose()
    workshop = create?.(camera, controls, canvas)
    controls.maxPolarAngle = workshop ? Math.PI : Math.PI / 2 - 0.04
    resetFPS()
    home()
  }
  return { sync, home, edit }
}
