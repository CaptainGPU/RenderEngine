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
  const index = (name) => bones.findIndex((b) => b.name === name)
  meshes.forEach((mesh, i) => {
    const geo = mesh.geometry
    geo.applyMatrix4(mesh.matrix).applyMatrix4(fit)
    const pos = geo.attributes.position
    const indices = [],
      weights = []
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j),
        y = pos.getY(j),
        side = x < 0 ? '-1' : '1'
      let a = 'spine',
        b = 'head',
        v = (y - 1.46) / 0.18
      if (y < 0.94) {
        a = 'shin' + side
        b = 'thigh' + side
        v = (y - 0.38) / 0.2
        if (y > 0.76) {
          a = b
          b = 'hips'
          v = (y - 0.76) / 0.18
        }
      }
      if (Math.abs(x) > 0.27 && y > 0.72 && y < 1.58) {
        a = 'spine'
        b = 'arm' + side
        v = (Math.abs(x) - 0.27) / 0.1
      }
      if (parts[i].bone && parts[i].bone !== 'auto') {
        a = parts[i].bone
        v = 0
      }
      v = T.MathUtils.clamp(v, 0, 1)
      indices.push(index(a), index(b), 0, 0)
      weights.push(1 - v, v, 0, 0)
    }
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
    const skin = new T.SkinnedMesh(geo, mesh.material)
    skin.bind(rig.skeleton, new T.Matrix4())
    skin.frustumCulled = false
    rig.root.add(skin)
  })
  return rig
}
