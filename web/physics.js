import * as C from 'cannon-es'

export function dimensions(o) {
  const size = {
    model: o.rig ? [0.8, 1.9, 0.65] : [1, 1, 1],
    platform: [10, 0.4, 10],
    actor: [0.8, 1.9, 0.65],
    rock: [2, 1.4, 2],
    fire: [1, 2, 1],
    pine: [1.5, 3, 1.5],
    gate: [5, 4, 0.5],
    logo: [10, 1.3, 0.3],
  }
  return (size[o.type] ?? [1, 1, 1]).map((v) => v * o.scale)
}

export class Physics {
  constructor(objects, onEnter) {
    this.world = new C.World({ gravity: new C.Vec3(0, -9.81, 0), allowSleep: true })
    this.world.solver.iterations = 16
    this.bodies = new Map()
    const actorSurface = new C.Material('actor')
    const surface = new C.Material('solid')
    this.world.addContactMaterial(
      new C.ContactMaterial(actorSurface, surface, { friction: 0, restitution: 0 }),
    )
    this.world.addContactMaterial(
      new C.ContactMaterial(surface, surface, { friction: 0.15, restitution: 0.02 }),
    )
    for (const o of objects) {
      const actor = o.type === 'actor' || (o.type === 'model' && o.rig)
      if (o.body === 'none' && !actor) continue
      const [x, y, z] = dimensions(o)
      const trigger = o.body === 'trigger'
      const body = new C.Body({
        material: actor ? actorSurface : surface,
        mass: o.body === 'dynamic' || (actor && o.body === 'none') ? o.scale ** 3 : 0,
        shape: o.type === 'orb' ? new C.Sphere(x / 2) : new C.Box(new C.Vec3(x / 2, y / 2, z / 2)),
        position: new C.Vec3(o.x, o.y + (actor ? y / 2 : 0), o.z),
        fixedRotation: actor,
        collisionResponse: !trigger,
        isTrigger: trigger,
      })
      body.quaternion.setFromEuler(0, (o.rotation * Math.PI) / 180, 0)
      body.offset = actor ? y / 2 : 0
      body.key = o.id
      this.bodies.set(o.id, body)
      this.world.addBody(body)
    }
    this.world.addEventListener('beginContact', ({ bodyA: a, bodyB: b }) => {
      if (a.isTrigger) onEnter(a.key, b.key)
      if (b.isTrigger) onEnter(b.key, a.key)
    })
  }
  step(dt) {
    this.world.step(1 / 60, Math.min(dt, 0.1), 6)
  }
}
