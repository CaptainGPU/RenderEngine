import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const url = process.env.URL ?? 'http://localhost:5173/'
  await page.route(url, (r) =>
    r.fulfill({ contentType: 'text/html', body: '<title>Promin benchmark</title>' }),
  )
  await page.goto(url)
  const rows = await page.evaluate(async () => {
    const { skinWeights, hasWasm } = await import('/wasm/weights.js')
    if (!hasWasm) throw Error('Wasm kernel unavailable')
    const xyz = Float32Array.from({ length: 180000 }, (_, i) => Math.sin(i))
    const results = []
    function measure(name, fn, n) {
      for (let i = 0; i < 20; i++) fn(i)
      const times = []
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 15; i++) {
          const start = performance.now()
          for (let k = 0; k < n; k++) fn(k)
          times.push((1000 * (performance.now() - start)) / n)
        }
      times.sort((a, b) => a - b)
      results.push({ name, median_us: +times[22].toFixed(2), p95_us: +times[42].toFixed(2) })
    }
    for (const wasm of [false, true])
      measure(wasm ? 'Wasm weights' : 'JS weights', () => skinWeights(xyz, wasm), 10)
    return results
  })
  console.table(rows)
} finally {
  await browser.close()
}
