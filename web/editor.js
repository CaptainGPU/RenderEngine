import { sceneSchema } from './scene.js'

// Store snapshots by value. Bound both the edit count and the serialized
// size so a scene with embedded OBJ geometry cannot grow history indefinitely.
export class History {
  past = []
  future = []
  clear() {
    this.past = []
    this.future = []
  }
  record(before) {
    this.future = []
    this.past.push(before)
    let bytes = 0
    for (let i = this.past.length - 1; i >= 0; i--) {
      bytes += 2 * this.past[i].length
      if (i < this.past.length - 1 && (bytes > 24000000 || this.past.length - i > 40)) {
        this.past.splice(0, i + 1)
        break
      }
    }
  }
  move(current, redo = false) {
    const [from, to] = redo ? [this.future, this.past] : [this.past, this.future]
    if (!from.length) return
    to.push(current)
    return JSON.parse(from.pop())
  }
}

export function prefab(scene, id) {
  const source = scene.objects.find((o) => o.id === id)
  return sceneSchema.parse({
    water: false,
    waves: 0,
    reflections: false,
    objects: [source],
    rules: scene.rules.filter((r) => r.target === id),
  })
}

export function instantiate(scene, template) {
  const checked = sceneSchema.parse(template)
  if (checked.objects.length !== 1) throw Error('Expected one object')
  const source = checked.objects[0]
  const name = source.id.slice(0, 42)
  let n = 1
  while (scene.objects.some((o) => o.id === name + '_' + n)) n++
  const id = name + '_' + n
  const x = source.x > 28 ? source.x - 1.5 : source.x + 1.5
  scene.objects.push({ ...source, id, x })
  scene.rules.push(...checked.rules.map((r) => ({ ...r, target: id })))
  return id
}
