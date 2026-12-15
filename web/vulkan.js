// Chromium exposes the ANGLE device via CDP. Fail explicitly on fallback.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'linux') {
  throw Error(
    'This launcher needs Linux, Chrome and a Vulkan driver. Use npm run dev for the browser backend.',
  )
}
const server = await createServer({
  root: fileURLToPath(new URL('.', import.meta.url)),
  server: { host: 'localhost' },
})
await server.listen()
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: false,
    args: ['--use-angle=vulkan', '--enable-features=Vulkan'],
  })
  const page = await browser.newPage({ viewport: null })
  await page.goto(server.resolvedUrls.local[0] + '?webgl')
  await page.waitForSelector('#fps:not(:empty)')
  const session = await browser.newBrowserCDPSession()
  const { gpu } = await session.send('SystemInfo.getInfo')
  const name = gpu.auxAttributes.glRenderer
  if (!/Vulkan/i.test(name) || /SwiftShader|llvmpipe/i.test(name))
    throw Error('Hardware Vulkan unavailable: ' + name)
  console.log(name)
  await page.waitForEvent('close', { timeout: 0 })
} finally {
  await browser?.close()
  await server.close()
}
