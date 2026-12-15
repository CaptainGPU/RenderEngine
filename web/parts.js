import { boneOrder, skinWeights } from './wasm/weights.js'
import { character } from './animation.js'
import * as T from 'three/webgpu'

export const partNames = {
  box: 'Куб',
  sphere: 'Сфера',
  cylinder: 'Циліндр',
  cone: 'Конус',
  torus: 'Кільце',
}
export function newPart(shape, y = 0) {
  return { shape, x: 0, y, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, color: '#67e5bf' }
}
export function partMesh(p) {
  const factory = {
    obj: () => {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(p.vertices, 3))
      g.computeVertexNormals()
      return g
    },
    box: () => new T.BoxGeometry(),
    sphere: () => new T.SphereGeometry(0.5, 24, 16),
    cone: () => new T.ConeGeometry(0.5, 1, 24),
    cylinder: () => new T.CylinderGeometry(0.5, 0.5, 1, 24),
    torus: () => new T.TorusGeometry(0.38, 0.12, 12, 32),
  }
  const mesh = new T.Mesh(factory[p.shape](), new T.MeshStandardMaterial({ color: p.color }))
  mesh.position.set(p.x, p.y, p.z)
  mesh.rotation.set(...[p.rx, p.ry, p.rz].map(T.MathUtils.degToRad))
  mesh.scale.set(p.sx, p.sy, p.sz)
  return mesh
}

// Fit an upright, front-facing mesh to the demo skeleton. Blend across joints
// and allow a rigid per-part override for mechanical characters.
export function riggedModel(parts) {
  const rig = character('#ffffff', false)
  const meshes = parts.map(partMesh)
  const bounds = new T.Box3()
  for (const mesh of meshes) bounds.expandByObject(mesh)
  const center = bounds.getCenter(new T.Vector3())
  const scale = 1.9 / Math.max(0.01, bounds.max.y - bounds.min.y)
  const fit = new T.Matrix4()
    .makeScale(scale, scale, scale)
    .multiply(new T.Matrix4().makeTranslation(-center.x, -bounds.min.y, -center.z))
  const bones = rig.skeleton.bones
  if (boneOrder.some((name, i) => bones[i]?.name !== name)) throw Error('Unexpected humanoid bone order')
  meshes.forEach((mesh, i) => {
    const geo = mesh.geometry
    geo.applyMatrix4(mesh.matrix).applyMatrix4(fit)
    const pos = geo.attributes.position
    const [indices, weights] = skinWeights(pos.array)
    const override = boneOrder.indexOf(parts[i].bone)
    if (override >= 0) {
      weights.fill(0)
      for (let j = 0; j < pos.count * 4; j += 4) {
        indices[j] = override
        weights[j] = 1
      }
    }
    geo.setAttribute('skinIndex', new T.BufferAttribute(indices, 4))
    geo.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
    const skin = new T.SkinnedMesh(geo, mesh.material)
    skin.bind(rig.skeleton, new T.Matrix4())
    skin.frustumCulled = false
    rig.root.add(skin)
  })
  return rig
}
