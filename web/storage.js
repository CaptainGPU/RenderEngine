import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { sceneSchema, demo } from './scene.js'

const file = new URL('./.local-scene.json', import.meta.url)
export function readScene() {
  try {
    return sceneSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
  } catch (error) {
    if (error.code === 'ENOENT') return demo
    throw error
  }
}
export function saveScene(input) {
  const scene = sceneSchema.parse(input)
  const tmp = new URL('./.local-scene.' + process.pid + '.tmp', import.meta.url)
  writeFileSync(tmp, JSON.stringify(scene, null, 2))
  renameSync(tmp, file)
  return scene
}
