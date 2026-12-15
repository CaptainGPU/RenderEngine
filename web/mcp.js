import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { readScene, saveScene } from './storage.js'
import { lightSettings, objectSchema, ruleSchema, demos, clips, object } from './scene.js'
import { z } from 'zod'

const server = new McpServer({ name: 'render-engine', version: '0.1.0' })
const result = (scene) => ({ content: [{ type: 'text', text: JSON.stringify(scene) }] })
server.registerTool(
  'read_scene',
  { description: 'Read saved scene including object IDs and event blocks.' },
  () => result(readScene()),
)
server.registerTool(
  'edit_scene',
  {
    description:
      'Update the saved scene. Upsert complete objects by ID. Rules replace the event list when provided. Load in the editor to see changes.',
    inputSchema: {
      objects: z.array(objectSchema).optional(),
      remove: z.array(objectSchema.shape.id).optional(),
      rules: z.array(ruleSchema).optional(),
      ...lightSettings,
      player: objectSchema.shape.id.nullable().optional(),
      water: z.boolean().optional(),
      reflections: z.boolean().optional(),
      waves: z.number().min(0).max(2).optional(),
    },
  },
  ({ objects = [], remove = [], rules, ...settings }) => {
    const scene = readScene()
    const byId = new Map(scene.objects.map((o) => [o.id, o]))
    for (const id of remove) byId.delete(id)
    for (const o of objects) byId.set(o.id, o)
    if (scene.player && !byId.has(scene.player)) delete scene.player
    return result(
      saveScene({
        ...scene,
        ...settings,
        objects: [...byId.values()],
        rules: rules ?? scene.rules.filter((r) => byId.has(r.target)),
      }),
    )
  },
)
server.registerTool(
  'list_demos',
  { description: 'List available demo templates and animation clips without modifying the project.' },
  () => result({ demos: Object.keys(demos), clips }),
)
server.registerTool(
  'read_demo',
  { description: 'Read a demo as a template.', inputSchema: { name: z.enum(Object.keys(demos)) } },
  ({ name }) => result(demos[name]),
)
server.registerTool(
  'create_model',
  {
    description:
      'Add a compound model from primitives to the saved project. Optionally fit a humanoid rig.',
    inputSchema: {
      id: objectSchema.shape.id,
      parts: objectSchema.shape.parts.unwrap(),
      rig: z.boolean(),
      clip: z.enum(Object.keys(clips)),
    },
  },
  ({ id, parts, rig, clip }) => {
    const scene = readScene()
    const model = { ...object('model', id, 0, 0, 1, rig ? 0.25 : 1), parts, rig, clip }
    return result(saveScene({ ...scene, objects: [...scene.objects, model] }))
  },
)
server.registerTool(
  'animate_model',
  {
    description: 'Set a character clip or enable/disable an automatic rig for a compound model.',
    inputSchema: {
      id: objectSchema.shape.id,
      clip: z.enum(Object.keys(clips)),
      rig: z.boolean().optional(),
    },
  },
  ({ id, clip, rig }) => {
    const scene = readScene()
    const target = scene.objects.find((o) => o.id === id)
    if (!target || !['actor', 'model'].includes(target.type)) throw Error('Expected a model or actor ID')
    target.clip = clip
    if (target.type === 'model') target.rig = rig ?? true
    return result(saveScene(scene))
  },
)
await server.connect(new StdioServerTransport())
