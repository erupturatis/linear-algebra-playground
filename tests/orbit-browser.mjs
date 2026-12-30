// Run with the standalone Vite server or set URL to the hosted playground.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { readShare } from '../src/share.ts'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 880 },
    reducedMotion: 'no-preference',
    extraHTTPHeaders: { DNT: '1' },
  })
  page.setDefaultTimeout(5000)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1' })
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (link) => (window.copied = link) },
    })
  })
  const start = Date.now()
  await page.clock.install({ time: start })
  await page.goto(process.env.URL || 'http://127.0.0.1:5173/')
  const click = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).click()
  await click('Examples')
  await click(/^Project onto a plane/)
  await page.keyboard.press('Escape')
  await click('View')
  await click('Separate')
  await page.keyboard.press('Escape')
  const plots = page.locator('svg.plot.orbit')
  await plots.nth(1).waitFor()
  await page.mouse.move(2, 2)
  await page.clock.pauseAt(start + 60000)
  const advance = (ms) => page.clock.runFor(ms)
  async function cameras() {
    // Let React commit updates queued by the last simulated animation frame.
    await page.waitForTimeout(40)
    await page.locator('.share-view').dispatchEvent('click')
    const link = await page.evaluate(() => window.copied)
    return readShare(new URL(link).hash).cams
  }
  async function still(ms) {
    const before = await cameras()
    await advance(ms)
    assert.deepEqual(await cameras(), before)
  }
  async function speed() {
    const before = await cameras()
    await advance(1000)
    return (await cameras()).map(({ angle }, i) => ((angle - before[i].angle) * 180) / Math.PI)
  }
  function near(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 0.4, 'Expected ' + expected + '°, got ' + actual + '°')
  }
  await advance(5200)
  const [left, right] = await speed()
  near(left, 3)
  near(right, 3)
  const box = await plots.first().boundingBox()
  const x = box.x + 45,
    y = box.y + box.height * 0.65
  await page.mouse.move(x, y)
  await page.mouse.down()
  await still(1300)
  const before = await cameras()
  await page.mouse.move(x + 55, y - 25, { steps: 5 })
  const dragged = await cameras()
  assert.notEqual(dragged[0].angle, before[0].angle)
  assert.deepEqual(dragged[1], before[1])
  await page.mouse.up()
  await still(2800)
  await advance(5200)
  const resumed = await speed()
  near(resumed[0], 3)
  assert.ok(Math.abs(resumed[0] - resumed[1]) < 1e-8)
  // In Transformation only the input is draggable. Ax follows it.
  assert.equal(await plots.last().locator('.grab-tip').count(), 0)
  const tip = await plots.first().locator('[data-target="x"] .grab-tip').boundingBox()
  await page.mouse.move(tip.x + tip.width / 2, tip.y + tip.height / 2)
  await still(1400)
  await page.mouse.down()
  await page.mouse.move(tip.x + 30, tip.y + 32, { steps: 4 })
  await still(1200)
  await page.mouse.up()
  await page.mouse.move(x, y)
  await advance(5200)
  near((await speed())[1], 3)
  await plots.first().dispatchEvent('wheel', { deltaY: -120, cancelable: true })
  assert.ok((await cameras())[0].zoom > dragged[0].zoom)
  await still(2800)
  await click('Matrix')
  const entry = page.locator('.equation input').first()
  await entry.focus()
  await page.keyboard.press('ArrowUp')
  await still(1600)
  await entry.blur()
  await click('Matrix')
  await click('Expand rows')
  await advance(5200)
  const solo = await speed()
  near(solo[0], 3)
  assert.equal(solo[1], 0)
  await click('Restore both panels')
  await click('More controls')
  await click('Auto rotate')
  await still(2400)
  await click('Auto rotate')
  for (const example of [/^A plane in 3D/, /^Collapse to a line/]) {
    await click('Examples')
    await click(example)
    await page.keyboard.press('Escape')
    await page.mouse.move(2, 2)
    await advance(1500)
    const flat = page.locator('svg.plot:not(.orbit)')
    await flat.locator('.vector-text').first().hover()
    await still(1300)
    await page.mouse.down()
    await still(1300)
    await page.mouse.up()
    await page.mouse.move(2, 2)
    await advance(5200)
    const speeds = await speed()
    near(Math.max(...speeds), 3)
    assert.equal(Math.min(...speeds), 0)
  }
  console.log('Passed mixed 2D and 3D pauses in both directions')
  console.log(
    'Passed paired rotation, hold, manual drag, shared resume, hover, zoom, entry editing, solo speed and auto rotate off.',
  )
} finally {
  await browser.close()
}
