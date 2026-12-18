// Run with the Astro development server on port 4397.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { planeFrame } from '../recording/plane.ts'

const browser = await chromium.launch()
try {
  for (const [width, height] of [
    [720, 720],
    [390, 844],
    [1280, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e))
    await page.addInitScript(() => {
      window.playgroundRecorder = {}
    })
    await page.goto('http://127.0.0.1:4397/work/linear-algebra/')
    await page.waitForFunction(() => window.playgroundRecorder.seek !== undefined)
    const click = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).click()
    await click('Examples')
    await click(/^A plane in 3D/)
    await click('View')
    await click('Plane only')
    await page.keyboard.press('c')
    await page.mouse.move(2, 2)
    const plot = page.locator('svg.plot')
    const panel = plot.locator('g.context[mask] polygon')
    const points = () => panel.getAttribute('points')
    const capture = () => plot.screenshot({ animations: 'disabled' })
    const live = await capture()
    assert.equal(await plot.locator('.arrow, .space-line, text').count(), 0)
    assert.equal(await page.locator('.legend').count(), 0)
    assert.equal(await plot.locator('path[clip-path]').count(), 3)
    const start = await points()
    await page.evaluate((frame) => window.playgroundRecorder.seek(frame), planeFrame('plane-full', 0))
    assert.equal(await points(), start)
    const recorded = await capture()
    assert.ok(live.equals(recorded), 'Camera and manual view should render the same pixels at ' + width)
    const box = await plot.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 45, box.y + box.height / 2 + 17, { steps: 5 })
    await page.mouse.up()
    assert.notEqual(await points(), start)
    await page.keyboard.press('c')
    await click('View')
    await click('Plane only')
    const tip = plot.locator('.grab-tip').first()
    await tip.hover()
    const before = await tip.boundingBox()
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
    await page.keyboard.down('Shift')
    await page.mouse.down()
    await page.mouse.move(before.x + before.width / 2 + 28, before.y + before.height / 2 - 23, {
      steps: 5,
    })
    await page.mouse.up()
    await page.keyboard.up('Shift')
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    const after = await tip.boundingBox()
    assert.ok(
      Math.abs(after.x - before.x - 28) < 1 && Math.abs(after.y - before.y + 23) < 1,
      'tip tracks pointer ' + JSON.stringify({ before, after }),
    )
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, -100)
    await page.waitForFunction(
      (x) => document.querySelector('.grab-tip').getBoundingClientRect().x !== x,
      after.x,
    )
    assert.deepEqual(errors, [])
    console.log(width + '×' + height + ' passed: live vs. recorder pixels, rotation, drag, zoom')
    await page.close()
  }
} finally {
  await browser.close()
}
