import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
let server
try {
  if (!process.env.URL) server = await preview({ preview: { host: '127.0.0.1', port: 4173 } })
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } })
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e.message)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 350))
    if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text())
  })
  const url = process.env.URL ?? server.resolvedUrls.local[0]
  for (const mode of ['', '?webgl']) {
    await page.goto(url + mode)
    await page.waitForSelector('#fps:not(:empty)', { timeout: 20000 })
    if (!mode) await page.screenshot({ path: join(tmpdir(), 'promin-main.png') })
    await page.setInputFiles('#file', {
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{}'),
    })
    await page.waitForFunction(() =>
      document.querySelector('#notice').textContent.includes('Некоректний'),
    )
    assert.equal(await page.locator('#tree button').count(), 25)
    console.log(await page.locator('#stats').innerText())
    await page.click('#learn')
    await page.click('#skip')
    await page.click('#finish')
    assert.equal(await page.isVisible('#tour'), false)
    await page.click('#learn')
    for (let i = 0; i < 14; i++) await page.click('#next')
    assert.equal(await page.isVisible('#tour'), false)
    for (const demo of ['reflections', 'empty', 'lab', 'flame', 'game', 'motion', 'studio']) {
      await page.selectOption('#demo', demo)
      if (demo === 'reflections') {
        await page.locator('[name="sunAngle"]').evaluate((t) => {
          t.value = '75'
          t.dispatchEvent(new Event('change', { bubbles: true }))
        })
        await page.keyboard.press('Control+z')
        assert.equal(await page.inputValue('[name="sunAngle"]'), '-45')
        await page.keyboard.press('Control+Shift+z')
        assert.equal(await page.inputValue('[name="sunAngle"]'), '75')
        await page.keyboard.press('Control+z')
      }
      if (demo === 'game') {
        await page.click('[data-id="star0"]')
        await page.fill('[name="z"]', '3')
        await page.locator('[name="z"]').blur()
        const getFile = page.waitForEvent('download')
        await page.click('#exportGame')
        const dir = await mkdtemp(join(tmpdir(), 'promin-offline-'))
        const offline = await browser.newPage()
        offline.on('pageerror', (error) => errors.push(error.message))
        try {
          const file = join(dir, 'game.html')
          await copyFile(await (await getFile).path(), file)
          await offline.context().setOffline(true)
          await offline.goto(pathToFileURL(file).href + mode)
          await offline.waitForSelector('#fps:not(:empty)')
          assert.match(await offline.innerText('#hint'), /0 \/ 4/)
          await offline.keyboard.down('a')
          await offline.waitForFunction(() =>
            document.querySelector('#hint').textContent.includes('1 / 4'),
          )
          await offline.keyboard.up('a')
          await offline.click('button')
          await offline.waitForSelector('#fps:not(:empty)')
          assert.match(await offline.innerText('#hint'), /0 \/ 4/)
          console.log('Offline game OK', await offline.innerText('#api'))
        } finally {
          await offline.close()
          await rm(dir, { recursive: true, force: true })
        }
      }
      if (demo === 'flame') {
        await page.selectOption('[name="letter"]', '0')
        await page.fill('[name="speed"]', '-1.5')
        await page.press('[name="speed"]', 'Enter')
        await page.selectOption('[name="letter"]', '1')
        assert.equal(await page.inputValue('[name="speed"]'), '1')
        await page.selectOption('[name="letter"]', '0')
        assert.equal(await page.inputValue('[name="speed"]'), '-1.5')
        await page.click('#inherit')
        await page.waitForTimeout(500)
        if (!mode) await page.screenshot({ path: join(tmpdir(), 'promin-editor.png') })
      }
      if (demo === 'empty') {
        await page.click('#modelTab')
        await page.click('[data-shape="sphere"]')
        await page.check('#rig')
        await page.selectOption('#clip', 'dance')
        await page.waitForSelector('#fps:not(:empty)')
        if (!mode) await page.screenshot({ path: join(tmpdir(), 'promin-rig.png') })
        await page.click('#apply')
        await page.click('#modelTab')
        assert.equal(await page.inputValue('#clip'), 'dance')
        assert.equal(await page.locator('#parts option').count(), 2)
        await page.click('#cancel')
        const download = page.waitForEvent('download')
        await page.click('#download')
        const path = await (await download).path()
        await page.click('#delete')
        await page.setInputFiles('#file', path)
        await page.waitForSelector('[data-id="model1"]')
        const obj = await page.locator('[data-id="model1"]').count()
        assert.equal(obj, 1)
        await page.click('[data-type="cube"]')
        await page.locator('[name="metalness"]').evaluate((t) => {
          t.value = '0.7'
          t.dispatchEvent(new Event('change', { bubbles: true }))
        })
        await page.click('#prefab')
        await page.click('[data-copy="0"]')
        assert.equal(await page.inputValue('[name="metalness"]'), '0.7')
        await page.click('#undo')
        assert.equal(await page.locator('[data-id="cube1_1"]').count(), 0)
        await page.click('#redo')
        assert.equal(await page.locator('[data-id="cube1_1"]').count(), 1)
        await page.click('#undo')
        await page.fill('[name="x"]', '2')
        await page.press('[name="x"]', 'Enter')
        await page.click('#add')
        await page.selectOption('.action', 'pulse')
        await page.selectOption('[name="body"]', 'dynamic')
        await page.uncheck('[name="reflections"]')
        await page.uncheck('[name="water"]')
      }
      await page.click('#play')
      await page.keyboard.press('Space')
      await page.waitForSelector('#fps:not(:empty)')
      assert.equal(await page.isVisible('#left'), false)
      assert.match(await page.innerText('#fps'), /^[0-9.]+ FPS · [0-9.]+ мс$/)
      if (!mode || demo === 'reflections')
        await page.screenshot({ path: join(tmpdir(), 'promin-' + demo + (mode ? '-gl' : '') + '.png') })
      if (demo === 'game') assert.match(await page.innerText('#hint'), /0 \/ 4/)
      await page.keyboard.press('Escape')
      await page.waitForSelector('body:not(.playing)')
      if (demo === 'empty') {
        assert.equal(await page.inputValue('[name="x"]'), '2')
        await page.click('#delete')
        assert.equal(await page.locator('.row').count(), 0)
      }
      console.log(demo, 'OK')
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  if (server) await server.close()
}
