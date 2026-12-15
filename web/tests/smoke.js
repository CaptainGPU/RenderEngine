import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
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
  const url = process.env.URL ?? 'http://localhost:5173/'
  for (const mode of ['', '?webgl']) {
    await page.goto(url + mode)
    await page.waitForSelector('#fps:not(:empty)', { timeout: 20000 })
    console.log(await page.locator('#stats').innerText())
    await page.click('#learn')
    await page.click('#skip')
    await page.click('#finish')
    assert.equal(await page.isVisible('#tour'), false)
    await page.click('#learn')
    for (let i = 0; i < 12; i++) await page.click('#next')
    assert.equal(await page.isVisible('#tour'), false)
    for (const demo of ['empty', 'lab', 'flame', 'game', 'motion', 'studio']) {
      await page.selectOption('#demo', demo)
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
      if (!mode) await page.screenshot({ path: join(tmpdir(), 'promin-' + demo + '.png') })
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
}
