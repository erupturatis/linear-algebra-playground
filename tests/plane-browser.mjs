// Run with the Astro development server on port 4397.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { frameState, lessonAt } from '../src/lessons.ts'
import { shareHash } from '../src/share.ts'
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
    // The old plane-only link still opens the recorder's clean plane.
    await page.goto(
      'http://127.0.0.1:4397/work/linear-algebra/' + shareHash(frameState(planeFrame('plane-full', 0))),
    )
    await page.waitForFunction(() => window.playgroundRecorder.seek !== undefined)
    const click = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).click()
    await page.waitForFunction(() => document.querySelectorAll('svg.plot').length === 1)
    await page.keyboard.press('c')
    await page.mouse.move(2, 2)
    const plot = page.locator('svg.plot')
    const panel = plot.locator('g.context[mask] polygon')
    const points = () => panel.getAttribute('points')
    const capture = () => plot.screenshot({ animations: 'disabled' })
    const live = await capture()
    assert.notEqual(await panel.evaluate((el) => getComputedStyle(el).stroke), 'none')
    assert.equal(await plot.locator('.plane-fade').count(), 0)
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
    await click('Restore both panels')
    await click('Expand columns')
    await page.keyboard.press('Escape')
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
  // Drive the editor on a controlled clock so the rank and the drawing
  // can be checked independently, including mid-transition.
  const page = await browser.newPage({
    viewport: { width: 960, height: 720 },
    reducedMotion: 'no-preference',
  })
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  const now = Date.now()
  await page.clock.install({ time: now })
  const state = {
    ...lessonAt('row-collapse', 3.3).state,
    hideNull: false,
    a: [
      [2, 0, 0],
      [0, 2, 0],
      [0, 0, 2],
    ],
  }
  await page.goto('http://127.0.0.1:4397/work/linear-algebra/' + shareHash(state))
  await page.getByRole('button', { name: 'Matrix', exact: true }).click()
  await page.clock.pauseAt(now + 10000)
  const entry = async (i, value) => {
    const cell = page.getByLabel('A ' + i + ', ' + i, { exact: true })
    await cell.focus()
    await cell.selectText()
    await page.keyboard.insertText(String(value))
    await cell.blur()
  }
  const motion = page.locator('.rank-motion')
  for (const [i, value, rank] of [
    [3, 0, 2],
    [2, 0, 1],
    [1, 0, 0],
    [1, 2, 1],
    [2, 2, 2],
    [3, 2, 3],
  ]) {
    await entry(i, value)
    await page.clock.runFor(160)
    assert.equal(await page.locator('.rank').textContent(), 'Rank ' + rank)
    assert.ok((await motion.count()) > 0)
    if (i === 3) {
      assert.equal(await motion.locator('.vector-span-box').count(), 1)
      assert.equal(await motion.locator('polygon:not(.vector-span-box polygon)').count(), 0)
    }
    if (process.env.PREVIEW_DIR)
      await page.screenshot({ path: process.env.PREVIEW_DIR + '/mid-' + i + '-' + value + '.png' })
    await page.clock.runFor(580)
    assert.equal(await motion.count(), 0)
    assert.equal(await page.locator('.vector-span-box').count(), rank === 0 || rank === 3 ? 1 : 0)
    if (rank === 2) {
      // An equivalent orthonormal basis can reverse the polygon winding.
      const shape = async () =>
        (await page.locator('g.context[mask] polygon').getAttribute('points')).split(' ').sort()
      const before = await shape()
      await entry(1, 1)
      assert.deepEqual(await shape(), before)
      assert.equal(await motion.count(), 0)
    }
  }
  // A quick reversal should retrace the short distance already travelled.
  await entry(3, 0)
  await page.clock.runFor(96)
  await entry(3, 2)
  await page.clock.runFor(124)
  assert.equal(await motion.count(), 0)
  assert.equal(await page.locator('.vector-span-box').count(), 1)
  assert.deepEqual(errors, [])
  await page.close()
  console.log('Fixed span holds during rescaling and animates rank 3 → 0 → 3')
} finally {
  await browser.close()
}
