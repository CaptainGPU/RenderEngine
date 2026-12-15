import { readFileSync } from 'node:fs'
import { readScene, saveScene } from './storage.js'
export default {
  base: './',
  optimizeDeps: {
    include: ['three/addons/controls/TransformControls.js', 'three/addons/loaders/OBJLoader.js'],
  },
  server: { watch: { ignored: ['**/.local-scene.*'] } },
  plugins: [
    {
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
