import { AABB, Vec3 } from 'cannon-es'

// Cannon contact normals point from bi toward bj. Only upward support counts.
export function grounded(world, body) {
  return (
    body.velocity.y < 0.1 &&
    world.contacts.some(
      (c) =>
        c.enabled &&
        !c.bi.isTrigger &&
        !c.bj.isTrigger &&
        ((c.bi === body && c.ni.y < -0.6) || (c.bj === body && c.ni.y > 0.6)),
    )
  )
}

export class Controller {
  constructor(body, world, animator) {
    this.body = body
    body.allowSleep = false
    this.world = world
    this.animator = animator
    this.height = body.offset
    this.state = 'idle'
    this.low = false
    this.active = false
  }
  posture(low) {
    if (this.low === low) return
    const b = this.body
    const shape = b.shapes[0]
    if (!low) {
      b.updateAABB()
      const { lowerBound: min, upperBound: max } = b.aabb
      const headroom = new AABB({
        lowerBound: new Vec3(min.x, max.y, min.z),
        upperBound: new Vec3(max.x, min.y + 2 * this.height, max.z),
      })
      if (
        this.world.bodies.some((other) => {
          if (other === b || other.isTrigger) return false
          other.updateAABB()
          return other.aabb.overlaps(headroom)
        })
      )
        return
    }
    const half = this.height * (low ? 0.68 : 1)
    b.position.y += half - b.offset
    b.offset = shape.halfExtents.y = half
    shape.updateConvexPolyhedronRepresentation()
    shape.updateBoundingSphereRadius()
    b.updateBoundingRadius()
    b.aabbNeedsUpdate = true
    b.wakeUp()
    this.low = low
  }
  jump() {
    if (this.low || !grounded(this.world, this.body)) return
    this.active = true
    this.body.wakeUp()
    this.body.velocity.y = 5
  }
  update(keys) {
    const x = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    const z = Number(keys.has('KeyS')) - Number(keys.has('KeyW'))
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const b = this.body
    const moving = !!(x || z)
    if (!this.active && !moving && !keys.has('KeyC')) return
    this.posture(keys.has('KeyC'))
    const speed = (this.low ? 1.7 : sprint ? 7 : 4) / (Math.hypot(x, z) || 1)
    b.wakeUp()
    b.velocity.x = x * speed
    b.velocity.z = z * speed
    if (moving) b.quaternion.setFromEuler(0, Math.atan2(x, z), 0)
    const air = !grounded(this.world, b)
    this.state = air ? 'air' : this.low ? 'crouch' : moving ? (sprint ? 'run' : 'walk') : 'idle'
    this.animator.play(this.state, 0.14)
    this.active = this.state !== 'idle'
  }
}
