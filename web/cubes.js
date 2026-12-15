import * as T from 'three/webgpu'

// Keep independent transforms and physics IDs while drawing every cube in
// one instanced call per pass. Hidden cubes are omitted from the pick list.
export function batchedCube(data) {
  return data.type === 'cube' && data.roughness === undefined && data.metalness === undefined
}
export class Cubes {
  constructor(capacity) {
    this.mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), capacity)
    this.mesh.count = 0
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.ids = []
    this.tint = new T.Color()
  }
  update(models, refresh = false) {
    let count = 0
    for (const { data, root } of models.values()) {
      if (!batchedCube(data) || !root.visible) continue
      root.updateMatrix()
      this.mesh.setMatrixAt(count, root.matrix)
      if (refresh || this.ids[count] !== data.id) {
        this.mesh.setColorAt(count, this.tint.set(data.color))
        this.mesh.instanceColor.needsUpdate = true
      }
      this.ids[count++] = data.id
    }
    this.ids.length = count
    this.mesh.count = count
    this.mesh.visible = count > 0
    if (count) {
      this.mesh.instanceMatrix.needsUpdate = true
      this.mesh.boundingSphere = null
    }
  }
}
