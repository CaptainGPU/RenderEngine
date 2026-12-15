import { viewport } from './viewport.js'
import { sceneSchema } from './scene.js'

async function start() {
  const data = sceneSchema.parse(JSON.parse(document.querySelector('#level').textContent))
  const game = await viewport(document.querySelector('canvas'), () => {})
  const restart = () => game.sync(data, true, true)
  restart()
  document.querySelector('button').onclick = (e) => {
    e.currentTarget.blur()
    restart()
  }
}
start().catch((error) => {
  console.error(error)
  document.querySelector('#hint').textContent =
    'Не вдалося запустити гру. Перевірте підтримку WebGPU чи WebGL 2.'
})
