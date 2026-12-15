import { build } from 'vite'
import { readFileSync } from 'node:fs'
import { readScene, saveScene } from './storage.js'
const fontPlugin = {
  name: 'title-font',
  resolveId(id) {
    if (id === 'virtual:title-font') return '\0title-font'
  },
  load(id) {
    if (id !== '\0title-font') return
    const font = JSON.parse(
      readFileSync(
        new URL(
          './node_modules/three/examples/fonts/droid/droid_sans_bold.typeface.json',
          import.meta.url,
        ),
        'utf8',
      ),
    )
    for (const key of Object.keys(font.glyphs)) {
      if (!/^[a-zA-Zа-яА-ЯіІїЇєЄґҐ0-9 .!?-]$/.test(key)) delete font.glyphs[key]
    }
    return 'export default ' + JSON.stringify(font)
  },
}

async function bundlePlayer() {
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    plugins: [fontPlugin],
    build: { write: false, lib: { entry: 'player.js', formats: ['iife'], name: 'ProminPlayer' } },
  })
  const notices = [
    'public/Droid-NOTICE.txt',
    ...['three', 'cannon-es', 'zod'].map((name) => 'node_modules/' + name + '/LICENSE'),
  ]
    .map((path) => path + '\n' + readFileSync(new URL(path, import.meta.url), 'utf8'))
    .join('\n')
    .replaceAll('*/', '* /')
  return '/*!\n' + notices + '\n*/\n' + result[0].output.find((chunk) => chunk.type === 'chunk').code
}
export default {
  base: './',
  optimizeDeps: {
    include: ['three/addons/controls/TransformControls.js', 'three/addons/loaders/OBJLoader.js'],
  },
  server: { watch: { ignored: ['**/.local-scene.*'] } },
  plugins: [
    fontPlugin,
    {
      name: 'standalone-game',
      async generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'game-bundle.js', source: await bundlePlayer() })
      },
      configureServer(server) {
        server.middlewares.use('/game-bundle.js', async (req, res, next) => {
          if (req.url !== '/' || req.method !== 'GET') return next()
          try {
            res.setHeader('Content-Type', 'application/javascript')
            res.setHeader('Cache-Control', 'no-store')
            res.end(await bundlePlayer())
          } catch (error) {
            next(error)
          }
        })
      },
    },
    {
      name: 'local-scene',
      configureServer(server) {
        server.middlewares.use('/api/scene', async (req, res) => {
          res.setHeader('Content-Type', 'application/json')
          try {
            if (req.method === 'GET') return res.end(JSON.stringify(readScene()))
            if (
              req.method !== 'PUT' ||
              req.headers.origin !== 'http://' + req.headers.host ||
              req.headers['content-type'] !== 'application/json'
            ) {
              res.writeHead(403).end()
              return
            }
            let body = ''
            for await (const chunk of req) {
              body += chunk
              if (body.length > 6000000) throw Error('Too large')
            }
            res.end(JSON.stringify(saveScene(JSON.parse(body))))
          } catch {
            res.writeHead(400).end()
          }
        })
      },
    },
  ],
}
