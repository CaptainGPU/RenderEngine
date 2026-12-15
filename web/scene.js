import { z } from 'zod'

export const types = {
  model: 'Модель',
  mirror: 'Дзеркало',
  light: 'Промінь',
  logo: 'ПРОМІНЬ ENGINE',
  platform: 'Платформа',
  actor: 'Персонаж',
  gate: 'Брама',
  fire: 'Вогонь',
  pine: 'Сосна',
  rock: 'Скеля',
  cube: 'Куб',
  orb: 'Сфера',
}
export const events = {
  start: 'На старті',
  click: 'При натисканні',
  space: 'Пробіл',
  enter: 'Вхід у тригер',
}
export const clips = { idle: 'Спокій', walk: 'Ходьба', run: 'Біг', wave: 'Привітання', dance: 'Танець' }
export const actions = {
  ...clips,
  score: 'Зібрати бал',
  launch: 'Запустити',
  jump: 'Стрибок',
  spin: 'Обертати',
  lift: 'Підняти',
  toggle: 'Показати / сховати',
  pulse: 'Пульсувати',
  reset: 'Відновити',
}
const tint = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const speed = z.number().min(-3).max(3)
const heat = z.number().min(0).max(2)
export const defaultTitle = 'ПРОМІНЬ ENGINE'
const coord = z.number().min(-20).max(20)
const angle = z.number().min(-360).max(360)
const size = z.number().min(0.05).max(10)
export const partSchema = z
  .object({
    bone: z
      .enum(['auto', 'hips', 'head', 'spine', 'arm1', 'arm-1', 'thigh1', 'thigh-1', 'shin1', 'shin-1'])
      .optional(),
    vertices: z
      .array(z.number().min(-10).max(10))
      .min(9)
      .max(180000)
      .refine((v) => v.length % 9 === 0)
      .optional(),
    shape: z.enum(['obj', 'box', 'sphere', 'cylinder', 'cone', 'torus']),
    x: coord,
    y: coord,
    z: coord,
    rx: angle,
    ry: angle,
    rz: angle,
    sx: size,
    sy: size,
    sz: size,
    color: tint,
  })
  .refine((p) => (p.shape === 'obj' ? !!p.vertices : !p.vertices))
export const objectSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/),
  type: z.enum(Object.keys(types)),
  x: z.number().min(-30).max(30),
  y: z.number().min(-5).max(20),
  z: z.number().min(-30).max(30),
  scale: z.number().min(0.1).max(5),
  rotation: z.number().min(-360).max(360),
  body: z.enum(['none', 'static', 'dynamic', 'trigger']).default('none'),
  color: tint,
  clip: z.enum(Object.keys(clips)).optional(),
  rig: z.boolean().optional(),
  parts: z.array(partSchema).min(1).max(64).optional(),
  intensity: z.number().min(0).max(600).optional(),
  text: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(/^[a-zA-Zа-яА-ЯіІїЇєЄґҐ0-9 .!?-]+$/)
    .optional(),
  speed: speed.optional(),
  heat: heat.optional(),
  letters: z
    .record(
      z.string().regex(/^(?:[0-9]|[12][0-9]|3[01])$/),
      z.object({
        color: tint.optional(),
        speed: speed.optional(),
        heat: heat.optional(),
      }),
    )
    .optional(),
})
export const ruleSchema = z.object({
  event: z.enum(Object.keys(events)),
  target: objectSchema.shape.id,
  action: z.enum(Object.keys(actions)),
})
export const maxObjects = 80
export const sceneSchema = z
  .object({
    water: z.boolean(),
    reflections: z.boolean(),
    waves: z.number().min(0).max(2),
    objects: z.array(objectSchema).max(maxObjects),
    rules: z.array(ruleSchema).max(64),
  })
  .refine((s) => {
    const ids = new Set(s.objects.map((o) => o.id))
    return (
      ids.size === s.objects.length &&
      s.rules.every((r) => ids.has(r.target)) &&
      s.objects.filter((o) => o.type === 'fire').length <= 8 &&
      s.objects.filter((o) => o.type === 'mirror').length <= 3 &&
      s.objects.filter((o) => o.type === 'light').length <= 4 &&
      s.objects.reduce(
        (n, o) => n + (o.parts ?? []).reduce((total, p) => total + (p.vertices?.length ?? 0), 0),
        0,
      ) <= 360000 &&
      s.objects.every((o) => o.type !== 'model' || o.parts?.length) &&
      s.objects.reduce((n, o) => n + (o.parts?.length ?? 0), 0) <= 256 &&
      s.objects.reduce((n, o) => n + (o.type === 'logo' ? (o.text ?? defaultTitle).length : 0), 0) <= 64
    )
  }, 'Check unique IDs, rule targets and the eight-fire limit')

const colors = {
  model: '#ffffff',
  mirror: '#b4dff9',
  light: '#ffe1a3',
  platform: '#79889d',
  logo: '#ff6c18',
  actor: '#f4ad42',
  gate: '#e44223',
  fire: '#ff721e',
  pine: '#175055',
  rock: '#435363',
  cube: '#64e2be',
  orb: '#ffc263',
}
export function object(type, id, x = 0, z = 0, scale = 1, y = 0) {
  return { id, type, x, y, z, scale, rotation: 0, body: 'none', color: colors[type] }
}

const body = (mode, ...args) => ({ ...object(...args), body: mode })
const platform = () => body('static', 'platform', 'floor', 0, 0, 1, 0.05)
const actor = () => object('actor', 'hero', 0, 3, 1, 0.25)
const fires = () => [object('fire', 'west', -5.6, 1), object('fire', 'east', 5.6, 1)]
const base = { water: true, reflections: true, waves: 0.8 }
export const demo = {
  ...base,
  objects: [
    platform(),
    actor(),
    ...fires(),
    body('dynamic', 'orb', 'ball', -1.6, 3, 1.5, 1.1),
    body('dynamic', 'cube', 'box', 2.8, 1, 1.4, 2),
    body('trigger', 'orb', 'sensor', -1.6, 0, 1.4, 1),
    ...Array.from({ length: 18 }, (_, i) => ({
      ...body('dynamic', 'cube', 'brick' + i, (i % 6) - 3.5, -2, 0.98, 0.75 + Math.floor(i / 6)),
      color: ['#8facc1', '#d1e4ee', '#627c99'][Math.floor(i / 6)],
    })),
  ],
  rules: [
    { event: 'start', target: 'hero', action: 'walk' },
    { event: 'space', target: 'ball', action: 'launch' },
    { event: 'enter', target: 'hero', action: 'spin' },
  ],
}
export const demos = {
  lab: demo,
  flame: {
    ...base,
    objects: [
      { ...object('logo', 'title', 0, 0, 1, 2.8), text: defaultTitle, heat: 1, speed: 1 },
      ...fires(),
      object('rock', 'left', -6, -2, 2),
      object('pine', 'cedar', -6, -2, 1.5, 0.8),
      object('rock', 'right', 6, -1, 1.5),
      object('pine', 'fir', 6, -1, 1, 0.6),
    ],
    rules: [{ event: 'space', target: 'title', action: 'spin' }],
  },
  game: {
    ...base,
    objects: [
      platform(),
      actor(),
      ...fires(),
      ...[
        [-3, 2],
        [2, 1],
        [-2, -2],
        [3, -3],
      ].map(([x, z], i) => body('trigger', 'orb', 'star' + i, x, z, 0.8, 1.1)),
    ],
    rules: [
      { event: 'enter', target: 'hero', action: 'score' },
      { event: 'space', target: 'hero', action: 'jump' },
    ],
  },
  motion: {
    ...base,
    objects: [
      platform(),
      ...Object.keys(clips).map((clip, i) => ({
        ...object('actor', 'actor' + i, (i - 2) * 1.85, 0, 1.3, 0.25),
        clip,
        color: ['#ef9971', '#39deac', '#67aff4', '#e8709f', '#ffbd35'][i],
      })),
    ],
    rules: [],
  },
  studio: {
    ...base,
    objects: [
      platform(),
      object('mirror', 'mirror', 0, -3, 1.4, 2.6),
      object('light', 'beam', 0, 0, 1, 5.8),
      object('actor', 'hero', -1, 0, 1.2, 0.25),
      object('orb', 'ball', 1, 0, 1.3, 0.9),
    ],
    rules: [{ event: 'start', target: 'hero', action: 'walk' }],
  },
  empty: { ...base, objects: [platform()], rules: [] },
}
