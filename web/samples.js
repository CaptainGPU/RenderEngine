import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { gameHTML } from './export.js'
import { demos, sceneSchema } from './scene.js'

const bundle = await readFile('dist/game-bundle.js', 'utf8')
await mkdir('dist/samples', { recursive: true })
for (const [name, demo] of Object.entries(demos)) {
  if (name === 'empty') continue
  const file = 'dist/samples/' + name + '.html'
  await writeFile(file, gameHTML(sceneSchema.parse(demo), bundle))
  console.log(file)
}
