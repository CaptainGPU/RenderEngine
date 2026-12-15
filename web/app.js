import { daylight } from './lighting.js'
import { History, prefab, instantiate } from './editor.js'
import { gameHTML } from './export.js'
import {
  createIcons,
  Aperture,
  FolderOpen,
  Save,
  Download,
  Upload,
  Shapes,
  Layers,
  Focus,
  Maximize,
  SlidersHorizontal,
  Waves,
  Workflow,
  Plus,
  Play,
  Square,
  Trash2,
  Box,
  Flame,
  PersonStanding,
  TreePine,
  Mountain,
  Type,
  Grid3x3,
  Landmark,
  ArrowRight,
  Circle,
} from 'lucide'
import { clips, defaultTitle, demos, object, sceneSchema, types, events, actions } from './scene.js'
import { tutorial } from './tutorial.js'
import { viewport } from './viewport.js'

const $ = (s) => document.querySelector(s)
const icons = {
  Aperture,
  FolderOpen,
  Save,
  Download,
  Upload,
  Shapes,
  Layers,
  Focus,
  Maximize,
  SlidersHorizontal,
  Waves,
  Workflow,
  Plus,
  Play,
  Square,
  Trash2,
  Box,
  Flame,
  PersonStanding,
  TreePine,
  Mountain,
  Type,
  Grid3x3,
  Landmark,
  ArrowRight,
  Circle,
}
const glyph = {
  model: 'shapes',
  light: 'aperture',
  mirror: 'square',
  cube: 'box',
  platform: 'grid-3x3',
  actor: 'person-standing',
  fire: 'flame',
  orb: 'circle',
  pine: 'tree-pine',
  rock: 'mountain',
  logo: 'type',
  gate: 'landmark',
}
const icon = (name) => '<i data-lucide="' + name + '"></i>'
const options = (dict, key) =>
  Object.entries(dict)
    .map(
      ([id, label]) =>
        '<option value="' + id + '" ' + (id === key ? 'selected' : '') + '>' + label + '</option>',
    )
    .join('')
let letter = 'all'
let scene,
  selected,
  playing = false,
  view,
  timer
function notify(message) {
  clearTimeout(timer)
  $('#notice').textContent = message
  timer = setTimeout(() => ($('#notice').textContent = ''), 3500)
}
function select(id) {
  letter = 'all'
  selected = id
  render()
}
const history = new History()
const snapshot = () => JSON.stringify({ scene, selected })
function travel(redo) {
  if (playing || document.body.classList.contains('modeling') || !scene) return
  const state = history.move(snapshot(), redo)
  if (!state) return
  scene = state.scene
  selected = state.selected
  letter = 'all'
  view.sync(scene)
  render()
}
$('#undo').onclick = () => travel(false)
$('#redo').onclick = () => travel(true)
window.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.target.matches('input,select,textarea') || $('#tour')?.open) return
  if (e.code === 'KeyZ' || e.code === 'KeyY') {
    e.preventDefault()
    travel(e.shiftKey || e.code === 'KeyY')
  }
})
function change(fn) {
  const before = snapshot()
  fn()
  if (!sceneSchema.safeParse(scene).success) {
    const state = JSON.parse(before)
    scene = state.scene
    selected = state.selected
    notify('Перевірте діапазон, кількість об’єктів або блоків')
  } else if (before !== snapshot()) history.record(before)
  view.sync(scene)
  render()
}
function open(data) {
  scene = sceneSchema.parse(data)
  clearTimeout(timer)
  $('#notice').textContent=''
  history.clear()
  letter = 'all'
  playing = false
  selected = scene.objects.find((o) => o.type === 'actor')?.id ?? scene.objects[0]?.id
  view.sync(scene, false, true)
  render()
}
function titleOptions(o) {
  const text = o.text ?? defaultTitle
  const choices = { all: 'Усі літери' }
  Array.from(text).forEach((char, i) => {
    if (char !== ' ') choices[i] = i + 1 + ' · ' + char
  })
  if (!Object.hasOwn(choices, letter)) letter = 'all'
  const custom = o.letters?.[letter]
  return (
    '<label>Текст<input name="text" maxlength="32" value="' +
    text +
    '"></label>' +
    '<label>Літера<select name="letter">' +
    options(choices, letter) +
    '</select></label>' +
    '<label>Обертання<input type="number" name="speed" min="-3" max="3" step="0.1" value="' +
    (custom?.speed ?? o.speed ?? 1) +
    '"></label>' +
    '<label>Вогонь<input type="number" name="heat" min="0" max="2" step="0.1" value="' +
    (custom?.heat ?? o.heat ?? 1) +
    '"></label>' +
    '<label>Колір<input type="color" name="color" value="' +
    (custom?.color ?? o.color) +
    '"></label>' +
    (custom ? '<button id="inherit">Як у всього напису</button>' : '')
  )
}
function materialOptions(o) {
  if (['logo', 'light', 'mirror'].includes(o.type) || (o.type === 'orb' && o.body === 'trigger'))
    return ''
  const slider = (key, label, value) =>
    '<label>' +
    label +
    '<input type="range" min="0" max="1" step="0.01" name="' +
    key +
    '" value="' +
    value +
    '"></label>'
  return (
    '<fieldset><legend>PBR</legend>' +
    slider('roughness', 'Шорсткість', o.roughness ?? (o.type === 'orb' ? 0.24 : 1)) +
    slider('metalness', 'Металевість', o.metalness ?? 0) +
    '</fieldset>'
  )
}
const libraryKey = 'promin-prefabs-v1'
let templates = []
try {
  const list = JSON.parse(localStorage.getItem(libraryKey) ?? '[]')
  templates = list.map((data) => sceneSchema.parse(data)).filter((data) => data.objects.length === 1)
} catch {
  notify('Не вдалося прочитати префаби')
}
function saveLibrary(next) {
  try {
    localStorage.setItem(libraryKey, JSON.stringify(next))
    templates = next
    $('#library').open = true
    drawLibrary()
  } catch {
    notify('Недостатньо місця для префаба')
  }
}
function drawLibrary() {
  $('#templates').innerHTML =
    templates
      .map(
        (t, i) =>
          '<div><button data-copy="' +
          i +
          '">+ ' +
          t.objects[0].id +
          '</button><button title="Видалити префаб" data-remove="' +
          i +
          '">×</button></div>',
      )
      .join('') || '<p>Збережіть об’єкт в інспекторі</p>'
}
drawLibrary()
$('#templates').onclick = ({ target }) => {
  if (target.dataset.copy !== undefined)
    change(() => (selected = instantiate(scene, templates[+target.dataset.copy])))
  if (target.dataset.remove !== undefined)
    saveLibrary(templates.filter((_, i) => i !== +target.dataset.remove))
}
function render() {
  $('#undo').disabled = !history.past.length
  $('#redo').disabled = !history.future.length
  document.body.classList.toggle('playing', playing)
  $('#play').innerHTML = playing ? icon('square') + 'Стоп' : icon('play') + 'Грати'
  $('#hint').textContent = playing
    ? 'WASD · Shift — біг · C — присісти · Пробіл — дія · Esc — стоп'
    : 'Миша — огляд · Колесо — масштаб'
  $('#count').textContent = scene.objects.length
  $('#tree').innerHTML = scene.objects
    .map(
      (o) =>
        '<button data-id="' +
        o.id +
        '" class="' +
        (o.id === selected ? 'chosen' : '') +
        '">' +
        icon(glyph[o.type]) +
        o.id +
        '</button>',
    )
    .join('')
  const o = scene.objects.find((o) => o.id === selected)
  $('#props').innerHTML = o
    ? '<strong>' +
      icon(glyph[o.type]) +
      o.id +
      '</strong>' +
      (o.type === 'logo' ? titleOptions(o) : '') +
      (o.type === 'light'
        ? '<label>Сила світла<input type="number" name="intensity" min="0" max="600" value="' +
          (o.intensity ?? 240) +
          '"></label>'
        : '') +
      (o.type === 'actor' || o.rig
        ? '<label>Кліп<select name="clip">' + options(clips, o.clip ?? 'idle') + '</select></label>'
        : '') +
      Object.entries({ x: 'X', y: 'Y', z: 'Z', scale: 'Масштаб', rotation: 'Кут °', color: 'Колір' })
        .filter(([key]) => key !== 'color' || !['logo', 'model'].includes(o.type))
        .map(
          ([key, label]) =>
            '<label>' +
            label +
            '<input name="' +
            key +
            '" type="' +
            (key === 'color' ? 'color' : 'number') +
            '" step="0.1" value="' +
            o[key] +
            '"></label>',
        )
        .join('') +
      '<label>Тіло<select name="body">' +
      options(
        {
          none: o.type === 'actor' || o.rig ? 'Гравець' : 'Немає',
          static: 'Статичне',
          dynamic: 'Динамічне',
          trigger: 'Тригер',
        },
        o.body,
      ) +
      '</select></label>' +
      (o.type === 'orb' && o.body !== 'trigger'
        ? '<label>Суцільний колір<input type="checkbox" name="solid" ' +
          (o.solid ? 'checked' : '') +
          '></label>'
        : '') +
      materialOptions(o) +
      '<button id="prefab">Зберегти префаб</button>' +
      '<button id="delete">' +
      icon('trash-2') +
      'Видалити</button>'
    : 'Додайте об’єкт'
  if (o) $('#prefab').onclick = () => saveLibrary([...templates, prefab(scene, o.id)])
  if ($('#inherit')) $('#inherit').onclick = () => change(() => delete o.letters[letter])
  if (o)
    $('#delete').onclick = () =>
      change(() => {
        if (scene.player === o.id) delete scene.player
        scene.objects = scene.objects.filter((x) => x !== o)
        scene.rules = scene.rules.filter((r) => r.target !== o.id)
        selected = scene.objects[0]?.id
      })
  const players = scene.objects.filter(
    (o) => (o.type === 'actor' || (o.type === 'model' && o.rig)) && ['none', 'dynamic'].includes(o.body),
  )
  $('#world').innerHTML =
    '<label>Гравець<select name="player"><option value="">Авто</option><option value="!" ' +
    (scene.player === null ? 'selected' : '') +
    '>Немає</option>' +
    options(Object.fromEntries(players.map((o) => [o.id, o.id])), scene.player) +
    '</select></label>' +
    ['water', 'reflections']
      .map(
        (k, i) =>
          '<label>' +
          ['Вода', 'Відбиття'][i] +
          '<input name="' +
          k +
          '" type="checkbox" ' +
          (scene[k] ? 'checked' : '') +
          '></label>',
      )
      .join('') +
    '<label>Хвилі<input name="waves" type="range" min="0" max="2" step="0.05" value="' +
    scene.waves +
    '"></label>' +
    [
      ['sunPower', 'Сонце', 0, 6, 0.1],
      ['sunAngle', 'Азимут °', -180, 180, 1],
      ['fill', 'Заповнення', 0, 2, 0.05],
    ]
      .map(
        ([name, label, min, max, step]) =>
          '<label>' +
          label +
          '<input type="range" name="' +
          name +
          '" min="' +
          min +
          '" max="' +
          max +
          '" step="' +
          step +
          '" value="' +
          (scene[name] ?? daylight[name]) +
          '"></label>',
      )
      .join('')
  const targets = Object.fromEntries(scene.objects.map((o) => [o.id, o.id]))
  $('#rules').innerHTML = scene.rules
    .map(
      (r, i) =>
        '<div class="row" data-index="' +
        i +
        '">' +
        Object.entries({ event: events, target: targets, action: actions })
          .map(
            ([key, dict]) =>
              '<select aria-label="' +
              key +
              '" class="' +
              key +
              '">' +
              options(dict, r[key]) +
              '</select>',
          )
          .join(icon('arrow-right')) +
        '<button title="Видалити блок">' +
        icon('trash-2') +
        '</button></div>',
    )
    .join('')
  $('#add').disabled = !selected
  createIcons({ icons })
}
$('#palette').innerHTML = Object.entries(types)
  .map(([k, label]) => '<button data-type="' + k + '">' + icon(glyph[k]) + label + '</button>')
  .join('')
$('#palette').onclick = (e) => {
  const type = e.target.closest('button')?.dataset.type
  if (type === 'model') return startModel()
  if (type)
    change(() => {
      letter = 'all'
      let i = 1
      while (scene.objects.some((o) => o.id === type + i)) i++
      selected = type + i
      scene.objects.push(object(type, selected, 0, 0, 1, type === 'light' ? 5.8 : 1))
    })
}
$('#tree').onclick = (e) => {
  const id = e.target.closest('button')?.dataset.id
  if (id) select(id)
}
$('#props').onchange = ({ target: t }) => {
  if (t.name === 'letter') {
    letter = t.value
    render()
    return
  }
  change(() => {
    const o = scene.objects.find((o) => o.id === selected)
    let dest = o
    if (t.name === 'text') {
      letter = 'all'
      delete o.letters
      t.value = t.value.trim()
    }
    if (o.type === 'logo' && letter !== 'all' && ['heat', 'speed', 'color'].includes(t.name)) {
      o.letters ??= {}
      dest = o.letters[letter] ??= {}
    }
    if (t.name === 'body' && ['static', 'trigger'].includes(t.value) && scene.player === o.id)
      delete scene.player
    dest[t.name] =
      t.type === 'checkbox'
        ? t.checked
        : ['number', 'range'].includes(t.type)
          ? t.valueAsNumber
          : t.value
  })
}
$('#world').onchange = ({ target: t }) =>
  change(() => {
    if (t.name === 'player') {
      if (t.value === '') delete scene.player
      else scene.player = t.value === '!' ? null : t.value
    } else scene[t.name] = t.type === 'checkbox' ? t.checked : t.valueAsNumber
  })
$('#rules').onchange = ({ target: t }) =>
  change(() => (scene.rules[t.closest('.row').dataset.index][t.className] = t.value))
$('#rules').onclick = (e) => {
  if (e.target.closest('button'))
    change(() => scene.rules.splice(e.target.closest('.row').dataset.index, 1))
}
$('#add').onclick = () => {
  change(() => scene.rules.push({ event: 'start', target: selected, action: 'spin' }))
  $('#logic').scrollTop = $('#logic').scrollHeight
}
$('#play').onclick = () => {
  playing = !playing
  $('#play').blur()
  view.sync(scene, playing)
  render()
}
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && playing) $('#play').click()
})
$('#home').onclick = () => view.home()
$('#full').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : $('#view').requestFullscreen()
$('#demo').onchange = (e) => {
  open(demos[e.target.value])
  e.target.blur()
}
$('#save').onclick = async () => {
  try {
    if (import.meta.env.DEV) {
      const res = await fetch('/api/scene', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scene),
      })
      if (!res.ok) throw Error()
    } else localStorage.setItem('promin', JSON.stringify(scene))
    notify('Сцену збережено')
  } catch {
    notify('Не вдалося зберегти сцену')
  }
}
$('#load').onclick = async () => {
  try {
    open(
      import.meta.env.DEV
        ? await (await fetch('/api/scene')).json()
        : JSON.parse(localStorage.getItem('promin')),
    )
    notify('Сцену відкрито')
  } catch {
    notify('Збережену сцену не знайдено')
  }
}
$('#exportGame').onclick = async ({ currentTarget: button }) => {
  button.disabled = true
  const level = structuredClone(scene)
  try {
    const res = await fetch('./game-bundle.js')
    if (!res.ok) throw Error()
    const script = await res.text()
    if (!script.startsWith('/*!')) throw Error()
    const a = document.createElement('a')
    a.download = 'promin-game.html'
    a.href = URL.createObjectURL(
      new Blob([gameHTML(level, script)], { type: 'text/html;charset=utf-8' }),
    )
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  } catch {
    notify('Не вдалося експортувати гру')
  } finally {
    button.disabled = false
  }
}
$('#download').onclick = () => {
  const a = document.createElement('a')
  a.download = 'promin.json'
  a.href = URL.createObjectURL(new Blob([JSON.stringify(scene, null, 2)], { type: 'application/json' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
$('#upload').onclick = () => $('#file').click()
$('#file').onchange = async ({ target }) => {
  try {
    open(JSON.parse(await target.files[0].text()))
  } catch {
    notify('Некоректний файл сцени')
  }
  target.value = ''
}
try {
  view = await viewport($('canvas'), select)
  open(demos.lab)
} catch (error) {
  console.error(error)
  $('#notice').textContent = 'Помилка запуску. Перевірте WebGPU або WebGL 2.'
}

async function startModel(existing) {
  if (playing || document.body.classList.contains('modeling')) return
  document.body.classList.add('modeling')
  const { workshop } = await import('./workshop.js')
  $('#hint').textContent = 'Оберіть деталь · Потягніть за вісь або змініть X Y Z'
  view.edit(
    workshop(
      existing,
      (settings) => {
        let next, draft
        if (settings) {
          draft = structuredClone(scene)
          let target = draft.objects.find((o) => o.id === existing?.id)
          if (!target) {
            let i = 1
            while (draft.objects.some((o) => o.id === 'model' + i)) i++
            target = object('model', 'model' + i, 0, 0, 1, settings.rig ? 0.25 : 1)
            draft.objects.push(target)
          }
          Object.assign(target, settings)
          if (!settings.rig && draft.player === target.id) delete draft.player
          if (!sceneSchema.safeParse(draft).success) return notify('Перевищено ліміт сцени')
          next = target.id
        }
        view.edit()
        document.body.classList.remove('modeling')
        if (next) {
          history.record(snapshot())
          scene = draft
          selected = next
          view.sync(scene)
        }
        render()
      },
      notify,
    ),
  )
}
$('#modelTab').onclick = () =>
  startModel(scene.objects.find((o) => o.id === selected && o.type === 'model'))
tutorial()
