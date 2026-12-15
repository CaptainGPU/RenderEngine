import { batchedCube } from './cubes.js'
import { partMesh, riggedModel } from './parts.js'
import { FontLoader } from 'three/addons/loaders/FontLoader.js'
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js'
import droid from 'virtual:title-font'
import { defaultTitle } from './scene.js'
import * as T from 'three/webgpu'
import {
  reflector,
  positionLocal,
  normalLocal,
  positionWorld,
  cameraPosition,
  uniform,
  time,
  vec2,
  vec3,
  mix,
  uv,
  mx_noise_float,
  color,
} from 'three/tsl'
import { character } from './animation.js'

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const result = new T.Mesh(geometry, material)
  result.position.set(x, y, z)
  parent.add(result)
  return result
}
const solid = (tint) => new T.MeshStandardMaterial({ color: tint, flatShading: true })
const box = (root, tint, w, h, d, x, y, z) =>
  mesh(root, new T.BoxGeometry(w, h, d), solid(tint), x, y, z)

export function water(scene) {
  const mirror = reflector({ resolutionScale: 0.65, bounces: false })
  const waves = uniform(1)
  const p = positionWorld.xz
  const t = time.mul(0.32)
  const a = mx_noise_float(vec3(p.mul(vec2(0.8, 2.7)), t))
  const b = mx_noise_float(vec3(p.mul(vec2(2, 7)), t.mul(1.6)))
  const ripples = a.add(b.mul(0.48)).mul(waves)
  mirror.uvNode = mirror.uvNode.add(vec2(b.mul(0.006).mul(waves), ripples.mul(0.045)))
  const fresnel = cameraPosition.sub(positionWorld).normalize().y.oneMinus().clamp().pow(3)
  const base = mix(color('#063048'), color('#287784'), ripples.mul(0.5).add(0.42))
  const reflected = new T.MeshBasicNodeMaterial()
  reflected.colorNode = mix(base, mirror.rgb, fresnel.mul(0.52).add(0.44))
  const plain = new T.MeshBasicNodeMaterial()
  plain.colorNode = base
  const surface = mesh(scene, new T.PlaneGeometry(200, 200), reflected)
  surface.rotation.x = -Math.PI / 2
  surface.add(mirror.target)
  return (data) => {
    surface.visible = data.water
    surface.material = data.reflections ? reflected : plain
    waves.value = data.waves
  }
}

function canvasMap(w, h, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function flame(root, tint, x, y, width, height) {
  const mat = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  })
  const q = uv()
  const n = mx_noise_float(vec3(q.x.mul(5).add(x + width * 13), q.y.mul(4).sub(time.mul(2.4)), time))
  const edge = q.x.sub(0.5).add(n.mul(q.y).mul(0.38)).abs().mul(2)
  const heat = q.y.oneMinus().sub(edge).add(n.mul(0.47)).clamp()
  mat.opacityNode = heat
    .mul(3)
    .clamp()
    .mul(q.y.smoothstep(0, 0.1))
    .mul(q.y.smoothstep(0.72, 1).oneMinus())
  mat.colorNode = mix(color(tint), color('#fff09d'), heat.pow(2)).mul(2)
  return mesh(root, new T.PlaneGeometry(width, height), mat, x, y, 0)
}

const font = new FontLoader().parse(droid)

function title(root, data) {
  const text = data.text ?? defaultTitle
  const letters = []
  const width = Math.min(0.84, 10 / text.length)
  const sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(0.016),
    new T.MeshBasicMaterial({ color: '#ffda65' }),
    text.length * 9,
  )
  const matrix = new T.Matrix4()
  root.add(sparks)
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ' ') continue
    const settings = data.letters?.[i]
    const tint = settings?.color ?? data.color
    const heat = settings?.heat ?? data.heat ?? 1
    const speed = settings?.speed ?? data.speed ?? 1
    const group = new T.Group()
    root.add(group)
    group.position.x = (i - (text.length - 1) / 2) * width
    const geometry = new TextGeometry(text[i], {
      font,
      size: 0.84,
      depth: 0.17,
      curveSegments: 6,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.016,
      bevelSegments: 2,
    })
    geometry.center()
    geometry.computeBoundingBox()
    const size = geometry.boundingBox.getSize(new T.Vector3())
    const sx = Math.min(1, (width * 0.85) / size.x)
    const material = new T.MeshBasicNodeMaterial()
    // The heat field moves upwards in glyph space, including the bevel and back.
    const noise = mx_noise_float(positionLocal.mul(5).add(vec3(i, time.mul(-2.4), 0)))
    const glow = noise.mul(0.55).add(0.53).sub(positionLocal.y.mul(0.56)).clamp().mul(heat).clamp()
    const shade = normalLocal.z.abs().mul(0.65).add(0.35)
    material.colorNode = mix(color(tint), color('#fff799'), glow.pow(1.7)).mul(shade)
    mesh(group, geometry, material).scale.x = sx
    if (heat > 0) {
      const height = 0.78 * heat
      const span = Math.max(0.23, size.x * sx)
      for (const side of [-1, 1]) {
        const plume = flame(
          group,
          tint,
          side * span * 0.27,
          size.y / 2 + height * 0.28,
          span * 0.98,
          height * (1 + 0.18 * Math.sin(i + side)),
        )
        plume.rotation.y = side * 0.53
      }
    }
    letters.push({ group, i, speed, heat })
  }
  return (t) => {
    let count = 0
    for (const { group, i, speed, heat } of letters) {
      const phase = (t * Math.abs(speed) * (0.19 + 0.01 * Math.sin(i)) + i * 0.023) % 1
      const u = Math.max(0, (phase - 0.7) / 0.3)
      group.rotation.y = Math.sign(speed) * Math.PI * 2 * u * u * (3 - 2 * u)
      group.position.y = 0.045 * Math.sin(t * 2 + i * 0.44)
      if (!heat) continue
      for (let j = 0; j < 9; j++) {
        const v = (t * (0.44 + j * 0.046) + i * 0.39 + j * 0.618) % 1
        matrix.makeTranslation(
          group.position.x + width * 0.45 * Math.sin(i + j * 8 + v * 4),
          0.31 + v * heat * 1.24,
          0.14 * Math.sin(j + i),
        )
        sparks.setMatrixAt(count++, matrix)
      }
    }
    sparks.count = count
    sparks.instanceMatrix.needsUpdate = true
  }
}

export function model(data) {
  const { type, color: tint } = data
  const result =
    type === 'actor'
      ? character(tint)
      : type === 'model' && data.rig
        ? riggedModel(data.parts)
        : { root: new T.Group() }
  result.animator?.play(data.clip ?? 'idle', 0)
  const root = result.root
  if (type === 'model' && !data.rig) {
    for (const part of data.parts) root.add(partMesh(part))
  }
  if (type === 'mirror') {
    const reflection = reflector({ resolutionScale: 0.75, bounces: false })
    const material = new T.MeshBasicNodeMaterial()
    material.colorNode = reflection.rgb.mul(color(tint))
    const panel = mesh(root, new T.PlaneGeometry(5, 3.2), material)
    panel.add(reflection.target)
    box(root, '#26374b', 5.24, 3.44, 0.12, 0, 0, -0.07)
    result.dispose = () => reflection.dispose()
  }
  if (type === 'light') {
    const power = data.intensity ?? 240
    const lamp = new T.SpotLight(tint, power, 14, 0.39, 0.6)
    lamp.castShadow = true
    lamp.shadow.mapSize.set(1024, 1024)
    lamp.shadow.normalBias = 0.025
    lamp.target.position.y = -1
    root.add(lamp, lamp.target)
    mesh(root, new T.CylinderGeometry(0.22, 0.3, 0.28, 18), solid('#283951'), 0, 0.12)
    const beam = new T.MeshBasicNodeMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
    beam.colorNode = color(tint)
    beam.opacityNode = uv()
      .y.pow(1.4)
      .mul(power / 1250)
    mesh(root, new T.CylinderGeometry(0.24, 2.7, 6.4, 48, 1, true), beam, 0, -3.2)
  }
  if (type === 'logo') result.animate = title(root, data)
  if (type === 'cube' && !batchedCube(data)) box(root, tint, 1, 1, 1, 0, 0, 0)
  if (type === 'platform') {
    const map = canvasMap(512, 512, (c) => {
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 16; j++) {
          c.fillStyle = (i + j) % 2 ? tint : '#293444'
          c.fillRect(i * 32, j * 32, 32, 32)
          c.fillStyle = '#acc6c9'
          c.fillRect(i * 32 + 15, j * 32 + 15, 2, 2)
        }
    })
    box(root, '#1e283b', 10, 0.39, 10, 0, -0.005, 0)
    mesh(root, new T.PlaneGeometry(10, 10), new T.MeshStandardMaterial({ map }), 0, 0.2, 0).rotation.x =
      -Math.PI / 2
  }
  if (type === 'orb') {
    const map =
      data.solid || data.body === 'trigger'
        ? null
        : canvasMap(512, 256, (c) => {
            for (let i = 0; i < 12; i++)
              for (let j = 0; j < 6; j++) {
                c.fillStyle = (i + j) % 2 ? tint : '#f5fbff'
                c.fillRect((i * 512) / 12, (j * 256) / 6, 44, 44)
              }
          })
    const material =
      data.body === 'trigger'
        ? new T.MeshBasicMaterial({ color: tint, wireframe: true, transparent: true, opacity: 0.42 })
        : new T.MeshStandardMaterial({ map, color: data.solid ? tint : '#ffffff', roughness: 0.24 })
    mesh(root, new T.SphereGeometry(0.5, data.body === 'trigger' ? 12 : 40, 20), material)
  }
  if (type === 'rock') mesh(root, new T.DodecahedronGeometry(1), solid(tint)).scale.y = 0.7
  if (type === 'pine') {
    box(root, '#332636', 0.23, 2, 0.23, 0, 1, 0)
    for (let i = 0; i < 3; i++)
      mesh(root, new T.ConeGeometry(0.95 - i * 0.18, 1.7, 8), solid(tint), 0, 1.2 + i * 0.58)
  }
  if (type === 'gate') {
    for (const x of [-1.7, 1.7]) box(root, tint, 0.4, 4, 0.4, x, 2, 0)
    box(root, tint, 4.5, 0.28, 0.35, 0, 3.1, 0)
    box(root, '#1c1c2c', 5, 0.35, 0.55, 0, 4, 0)
  }
  if (type === 'fire') {
    mesh(root, new T.CylinderGeometry(0.32, 0.53, 1, 8), solid('#384153'), 0, 0.5)
    mesh(root, new T.CylinderGeometry(0.65, 0.38, 0.32, 8), solid('#a4592a'), 0, 1.07)
    for (let i = 0; i < 4; i++) flame(root, tint, 0, 2.03, 1.7, 2.1).rotation.y = (i * Math.PI) / 4
    const light = new T.PointLight(tint, 12, 7)
    light.position.y = 1.8
    root.add(light)
    const sparks = new T.InstancedMesh(
      new T.OctahedronGeometry(0.025),
      new T.MeshBasicMaterial({ color: '#ffcc50' }),
      35,
    )
    root.add(sparks)
    const matrix = new T.Matrix4()
    result.animate = (t) => {
      light.intensity = 14 + Math.sin(t * 13 + data.x) * 3 + Math.sin(t * 21)
      for (let i = 0; i < sparks.count; i++) {
        const u = (i * 0.618 + t * (0.36 + 0.15 * Math.sin(i))) % 1
        matrix.makeTranslation(Math.sin(i * 19 + u * 5) * 0.46, 1.25 + u * 2.4, Math.cos(i * 7) * 0.38)
        sparks.setMatrixAt(i, matrix)
      }
      sparks.instanceMatrix.needsUpdate = true
    }
  }
  root.traverse((child) => {
    if (child.material?.isMeshStandardMaterial) {
      if (data.roughness !== undefined) child.material.roughness = data.roughness
      if (data.metalness !== undefined) child.material.metalness = data.metalness
      child.receiveShadow = true
      child.castShadow = type !== 'light'
    }
  })
  root.position.set(data.x, data.y, data.z)
  root.scale.setScalar(data.scale)
  root.rotation.y = T.MathUtils.degToRad(data.rotation)
  root.userData.id = data.id
  result.data = data
  return result
}

export function landscape(scene) {
  scene.background = new T.Color('#477593')
  scene.fog = new T.FogExp2('#5686a0', 0.024)
  const sky = new T.MeshBasicNodeMaterial({ side: T.BackSide, fog: false })
  const horizon = mix(color('#ffcf9e'), color('#6fb4d9'), positionWorld.y.div(21).clamp())
  sky.colorNode = mix(horizon, color('#09183d'), positionWorld.y.div(72).clamp().pow(0.85))
  mesh(scene, new T.SphereGeometry(96, 40, 24), sky)
  const mountains = new T.InstancedMesh(new T.ConeGeometry(1, 1, 7), solid('#1d344c'), 80)
  const temp = new T.Object3D()
  for (let i = 0; i < 80; i++) {
    const h = 6 + Math.sin(i * 21) * 4 + Math.cos(i * 0.64) * 3
    const r = 32 + 7 * Math.sin(i * 16)
    temp.position.set(r * Math.sin(i * 0.079), 0, r * Math.cos(i * 0.079))
    temp.scale.set(8, h * 2, 9)
    temp.rotation.z = Math.cos(i) * 0.4
    temp.updateMatrix()
    mountains.setMatrixAt(i, temp.matrix)
  }
  scene.add(mountains)
}
