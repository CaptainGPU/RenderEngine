import * as T from 'three/webgpu'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { newPart, partMesh, partNames, riggedModel } from './parts.js'
import { clips, partSchema } from './scene.js'

export function importObj(text) {
  const group = new OBJLoader().parse(text)
  const vertices = []
  const box = new T.Box3().setFromObject(group)
  const center = box.getCenter(new T.Vector3())
  const scale = 2 / Math.max(...box.getSize(new T.Vector3()).toArray())
  group.traverse((m) => {
    if (!m.isMesh) return
    const pos = m.geometry.attributes.position
    if (vertices.length + pos.count * 3 > 180000) throw Error('Too many faces')
    for (let i = 0; i < pos.count; i++) {
      const point = new T.Vector3().fromBufferAttribute(pos, i).sub(center).multiplyScalar(scale)
      vertices.push(...point.toArray().map((n) => Number(n.toFixed(5))))
    }
  })
  return partSchema.parse({ ...newPart('obj'), vertices })
}

export function workshop(data, done, notify) {
  return (camera, controls, canvas) => {
    const scene = new T.Scene()
    scene.background = new T.Color('#18202d')
    const sun = new T.DirectionalLight(0xffffff, 2)
    sun.position.set(4, 7, 3)
    const grid = new T.GridHelper(20, 20, 0x5689a4, 0x354659)
    grid.position.y = -1
    scene.add(grid, sun, new T.HemisphereLight(0xffffff, 0xb0c5ef, 1.7))
    const gizmo = new TransformControls(camera, canvas)
    gizmo.setSize(0.78)
    scene.add(gizmo.getHelper())
    const parts = structuredClone(data?.parts ?? [newPart('box')])
    let index = 0,
      rig = data?.rig ?? false,
      clip = data?.clip ?? 'walk',
      preview,
      helper,
      group
    const $ = (s) => document.querySelector(s)
    const options = (dict, value) =>
      Object.entries(dict)
        .map(
          ([k, v]) =>
            '<option value="' + k + '" ' + (value === k ? 'selected' : '') + '>' + v + '</option>',
        )
        .join('')
    const panel = $('#modelPanel')
    panel.innerHTML =
      '<h3>Конструктор</h3><div id="shapes">' +
      Object.entries(partNames)
        .map(([key, name]) => '<button data-shape="' + key + '">' + name + '</button>')
        .join('') +
      '<button id="importObj">+ OBJ</button><input type="file" id="obj" accept=".obj" hidden></div>' +
      '<label>Деталь<select id="parts"></select></label><div id="values"></div>' +
      '<div id="modes"><button data-mode="translate">Рух</button><button data-mode="rotate">Кут</button><button data-mode="scale">Розмір</button></div>' +
      '<button id="removePart">Видалити деталь</button>' +
      '<label>Скелет<input id="rig" type="checkbox"></label><label>Анімація<select id="clip">' +
      options(clips, clip) +
      '</select></label>' +
      '<button id="apply">До сцени</button><button id="cancel">Скасувати</button>'
    $('#rig').checked = rig
    function clear() {
      gizmo.detach()
      helper?.dispose()
      if (helper) scene.remove(helper)
      preview?.skeleton.dispose()
      if (group) {
        group.traverse((m) => {
          m.geometry?.dispose()
          m.material?.dispose()
        })
        scene.remove(group)
      }
      helper = preview = null
    }
    function rebuild() {
      clear()
      if (rig) {
        preview = riggedModel(parts)
        preview.animator.play(clip, 0)
        group = preview.root
        helper = new T.SkeletonHelper(group)
        helper.material.depthTest = false
        helper.renderOrder = 3
        scene.add(helper)
      } else {
        group = new T.Group()
        parts.forEach((p) => group.add(partMesh(p)))
        gizmo.attach(group.children[index])
      }
      scene.add(group)
      $('#parts').innerHTML = parts
        .map(
          (p, i) =>
            '<option value="' + i + '">' + (i + 1) + ' · ' + (partNames[p.shape] ?? 'OBJ') + '</option>',
        )
        .join('')
      $('#parts').value = index
      $('#removePart').disabled = parts.length === 1
      $('#modes').hidden = rig
      const part = parts[index]
      $('#values').innerHTML =
        [
          ['', 'Позиція'],
          ['r', 'Кут'],
          ['s', 'Розмір'],
        ]
          .map(
            ([prefix, label]) =>
              '<div>' +
              label +
              ' · X Y Z<div class="xyz">' +
              ['x', 'y', 'z']
                .map(
                  (axis) =>
                    '<input aria-label="' +
                    prefix +
                    axis +
                    '" name="' +
                    prefix +
                    axis +
                    '" type="number" step="0.1" value="' +
                    part[prefix + axis] +
                    '">',
                )
                .join('') +
              '</div></div>',
          )
          .join('') +
        '<label>Колір<input type="color" name="color" value="' +
        part.color +
        '"></label>' +
        '<label>Кістка<select name="bone">' +
        options(
          {
            auto: 'Авто',
            hips: 'Таз',
            spine: 'Спина',
            head: 'Голова',
            arm1: 'Рука +X',
            'arm-1': 'Рука −X',
            thigh1: 'Стегно +X',
            'thigh-1': 'Стегно −X',
            shin1: 'Гомілка +X',
            'shin-1': 'Гомілка −X',
          },
          part.bone ?? 'auto',
        ) +
        '</select></label>'
    }
    function updatePart(next) {
      if (partSchema.safeParse(next).success) parts[index] = next
      else notify('Перевірте розміри та координати')
      rebuild()
    }
    gizmo.addEventListener('dragging-changed', (e) => {
      controls.enabled = !e.value
      if (e.value) return
      const m = gizmo.object
      const p = { ...parts[index] }
      for (const a of ['x', 'y', 'z']) {
        p[a] = +m.position[a].toFixed(3)
        p['s' + a] = +m.scale[a].toFixed(3)
        p['r' + a] = +T.MathUtils.radToDeg(m.rotation[a]).toFixed(2)
      }
      updatePart(p)
    })
    function add(part) {
      if (parts.length >= 64) return notify('До 64 деталей')
      index = parts.push(part) - 1
      rebuild()
    }
    $('#shapes').onclick = (e) => {
      if (e.target.dataset.shape) add(newPart(e.target.dataset.shape, 0.7))
    }
    $('#importObj').onclick = () => $('#obj').click()
    $('#obj').onchange = async (e) => {
      const file = e.target.files[0]
      if (!file) return
      try {
        if (file.size > 5000000) throw Error()
        add(importObj(await file.text()))
      } catch {
        notify('Потрібен OBJ до 5 МБ та 20 000 трикутників')
      }
      e.target.value = ''
    }
    $('#parts').onchange = (e) => {
      index = +e.target.value
      rebuild()
    }
    $('#values').onchange = ({ target: t }) =>
      updatePart({ ...parts[index], [t.name]: t.type === 'number' ? t.valueAsNumber : t.value })
    $('#removePart').onclick = () => {
      parts.splice(index, 1)
      index = 0
      rebuild()
    }
    $('#modes').onclick = (e) => {
      if (e.target.dataset.mode) gizmo.setMode(e.target.dataset.mode)
    }
    $('#rig').onchange = (e) => {
      rig = e.target.checked
      rebuild()
    }
    $('#clip').onchange = (e) => {
      clip = e.target.value
      preview?.animator.play(clip)
    }
    $('#apply').onclick = () => done({ parts, rig, clip })
    $('#cancel').onclick = () => done()
    rebuild()
    return {
      scene,
      home() {
        camera.position.set(3, 2.4, 5)
        controls.target.set(0, 0.5, 0)
        controls.update()
      },
      update(dt) {
        preview?.animator.update(dt)
      },
      dispose() {
        clear()
        grid.dispose()
        gizmo.dispose()
        controls.enabled = true
        panel.replaceChildren()
      },
    }
  }
}
