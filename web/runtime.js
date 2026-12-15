import { Physics } from './physics.js'

export class Runtime {
  constructor(scene, models) {
    this.scene = scene
    this.models = models
    this.collected = new Set()
    this.time = 0
    this.physics = new Physics(scene.objects, (sensor, other) => this.emit('enter', other, sensor))
    this.emit('start')
  }
  emit(event, source, sensor) {
    for (const rule of this.scene.rules) {
      const { target, action } = rule
      if (rule.event !== event || (event === 'click' && source !== target)) continue
      const m = this.models.get(target)
      const b = this.physics.bodies.get(target)
      switch (action) {
        case 'score':
          if (sensor && source === target) {
            this.collected.add(sensor)
            this.models.get(sensor).root.visible = false
          }
          break
        case 'launch':
        case 'jump':
          if (b?.mass) {
            b.wakeUp()
            if (action === 'jump') b.velocity.y = 5
            else b.velocity.set(0, 3, -16)
          }
          break
        case 'run':
        case 'wave':
        case 'dance':
        case 'idle':
        case 'walk':
          m.animator?.play(action)
          break
        case 'toggle':
          m.root.visible = !m.root.visible
          break
        case 'spin':
          m.spin = !m.spin
          break
        case 'pulse':
          m.pulse = !m.pulse
          break
        case 'lift':
          if (b) {
            b.position.y++
            b.wakeUp()
          } else m.root.position.y++
          break
        case 'reset':
          m.spin = m.pulse = false
          m.root.visible = true
          m.root.position.set(m.data.x, m.data.y, m.data.z)
          m.root.rotation.set(0, (m.data.rotation * Math.PI) / 180, 0)
          m.root.scale.setScalar(m.data.scale)
          if (b) {
            b.position.copy(b.initPosition)
            b.quaternion.copy(b.initQuaternion)
            b.velocity.setZero()
            b.angularVelocity.setZero()
            b.wakeUp()
          }
          break
      }
    }
  }
  update(dt, keys) {
    this.time += dt
    const x = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    const z = Number(keys.has('KeyS')) - Number(keys.has('KeyW'))
    for (const [id, m] of this.models) {
      if (!m.animator) continue
      const b = this.physics.bodies.get(id)
      if (!b?.mass) continue
      if (x || z || m.moving) {
        m.moving = !!(x || z)
        m.animator.play(m.moving ? 'walk' : 'idle')
        b.wakeUp()
        const speed = 4 / (Math.hypot(x, z) || 1)
        b.velocity.x = x * speed
        b.velocity.z = z * speed
        if (m.moving) b.quaternion.setFromEuler(0, Math.atan2(x, z), 0)
      }
    }
    this.physics.step(dt)
    for (const [id, m] of this.models) {
      const b = this.physics.bodies.get(id)
      if (b) {
        if (b.position.y < -8) {
          b.position.copy(b.initPosition)
          b.velocity.setZero()
        }
        m.root.position.copy(b.position)
        m.root.position.y -= b.offset
        m.root.quaternion.copy(b.quaternion)
      }
      if (m.spin) m.root.rotateY(b ? this.time * 2 : dt * 2)
      if (m.pulse) m.root.scale.setScalar(m.data.scale * (1 + 0.15 * Math.sin(this.time * 4)))
    }
  }
}
