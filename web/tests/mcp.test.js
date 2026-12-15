import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { newPart } from '../parts.js'
import { object } from '../scene.js'

test('MCP stdio lists tools, edits objects and rules, rejects invalid edits atomically', async (t) => {
  const dir = await mkdtemp('./.test-mcp-')
  const client = new Client({ name: 'integration', version: '1.0' })
  t.after(async () => {
    await client.close()
    await rm(dir, { recursive: true, force: true })
  })
  for (const name of ['scene.js', 'mcp.js', 'storage.js']) await copyFile(name, dir + '/' + name)
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [dir + '/mcp.js'] }))
  assert.deepEqual((await client.listTools()).tools.map((tool) => tool.name).sort(), [
    'animate_model',
    'create_model',
    'edit_scene',
    'list_demos',
    'read_demo',
    'read_scene',
  ])
  const edit = (args) => client.callTool({ name: 'edit_scene', arguments: args })
  const read = async () =>
    JSON.parse((await client.callTool({ name: 'read_scene', arguments: {} })).content[0].text)
  for (const [name, args] of [
    ['list_demos', {}],
    ['read_demo', { name: 'studio' }],
    ['create_model', { id: 'robot', parts: [newPart('box')], rig: false, clip: 'idle' }],
    ['animate_model', { id: 'robot', clip: 'wave' }],
  ]) {
    const reply = await client.callTool({ name, arguments: args })
    assert.ok(!reply.isError, reply.content[0].text)
  }
  const model = (await read()).objects.at(-1)
  assert.equal(model.rig, true)
  assert.equal(model.clip, 'wave')
  const cube = object('cube', 'test')
  await edit({
    objects: [cube],
    water: false,
    rules: [{ target: 'test', event: 'space', action: 'spin' }],
  })
  const scene = await read()
  assert.deepEqual(scene.objects.at(-1), cube)
  assert.equal(scene.water, false)
  assert.equal(
    (await edit({ rules: [{ target: 'unknown', event: 'click', action: 'lift' }] })).isError,
    true,
  )
  assert.deepEqual(await read(), scene)
  await edit({ remove: ['test'] })
  assert.deepEqual((await read()).rules, [])
})
