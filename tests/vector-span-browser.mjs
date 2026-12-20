import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { shareHash } from '../src/share.ts'
import { rows, duration, rowSpanAt, rowRange } from '../src/rowSpan.ts'
import { homeView } from '../src/projection.ts'
const base = process.env.URL || 'http://127.0.0.1:4397/work/linear-algebra/'
const state = {
  a: rows.slice(0, 2),
  x: [1, 1, 1],
  example: null,
  multiply: false,
  layers: { dots: true, basis: false, projection: false },
  fixedRange: rowRange,
  plot: 'Rows',
  swapped: false,
  ratio: 50,
  cams: [rowSpanAt(duration).camera, homeView],
}
const link = base + shareHash(state)
const allRows = base + shareHash({ ...state, a: rows })
console.log(allRows)
const browser = await chromium.launch()
try {
  for (const [width, height] of [
    [390, 844],
    [720, 720],
    [1280, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(4500)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    const capture = async (name) => {
      if (process.env.PREVIEW_DIR)
        await page.screenshot({ path: process.env.PREVIEW_DIR + '/' + name + '-' + width + '.png' })
    }
    await page.goto(base)
    await click('View')
    assert.equal(await page.locator('.space-styles').count(), 0)
    await page.keyboard.press('Escape')
    await page.goto(link)
    const svg = page.locator('svg.plot')
    const panel = svg.locator('g.context[mask] polygon:not(.vector-span-box polygon)')
    const points = () => panel.getAttribute('points')
    await page.locator('svg.plot .grab-tip').nth(1).waitFor()
    await page.evaluate(() => document.fonts.ready)
    await capture('drag')
    const start = await points()
    for (const index of [0, 1]) {
      const target = svg.locator('.grab-tip').nth(index)
      const box = await target.boundingBox()
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2
      const before = await points()
      await page.mouse.move(x, y)
      await page.keyboard.down('Shift')
      await page.mouse.down()
      await page.mouse.move(x - 18, y + 28, { steps: 5 })
      const after = await points()
      assert.notEqual(after, before, 'must update before release')
      await page.mouse.up()
      await page.keyboard.up('Shift')
      assert.equal(after, await points())
    }
    const dragged = await points()
    assert.notEqual(dragged, start)
    await click('View')
    await capture('view')
    assert.equal(await svg.locator('.plane-fade').count(), 0)
    assert.equal(await points(), dragged)
    await page.goto(base + shareHash({ ...state, plot: 'Columns' }))
    await page.waitForFunction(() =>
      document.querySelector('svg.plot')?.getAttribute('aria-label')?.startsWith('Column'),
    )
    assert.equal(await panel.count(), 1)
    await page.goto(
      base +
        shareHash({
          ...state,
          plot: 'Columns',
          a: [
            [1, 2],
            [2, 4],
          ],
          x: [1, 1],
        }),
    )
    await page.locator('.vector-span-line').waitFor()
    assert.equal(await panel.count(), 0)
    await page.goto(base + '#row-span')
    const slider = page.getByRole('slider')
    await slider.evaluate((el) => {
      el.valueAsNumber = 0.4
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await page.locator('.vector-span-line').waitFor()
    assert.equal(await panel.count(), 0)
    await slider.evaluate((el) => {
      el.valueAsNumber = 0.92
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await panel.waitFor()
    await page.getByRole('slider').press('End')
    assert.equal(await page.locator('.lesson-math').count(), 0)
    const parse = (s) => s.split(' ').map((pair) => pair.split(',').map(Number))
    const corners = parse(await points())
    assert.equal(corners.length, 4)
    const arrows = await svg.locator('.arrow polygon').all()
    assert.equal(arrows.length, 3)
    await click('Explore matrix')
    await page.locator('.editor').waitFor()
    await capture('editor')
    await click('View')
    // The editor and player have different viewport sizes. Compare shape up to scale and translation.
    const relative = (quad) => {
      const size = Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1])
      return quad.map(([x, y]) => [(x - quad[0][0]) / size, (y - quad[0][1]) / size])
    }
    const adjusted = relative(parse(await points()))
    relative(corners).forEach(([x, y], i) =>
      assert.ok(Math.hypot(adjusted[i][0] - x, adjusted[i][1] - y) < 1e-6),
    )
    await page.goto(allRows)
    await page.locator('.grab-tip').nth(2).waitFor()
    await page.mouse.move(2, 2)
    await page.waitForTimeout(250)
    await capture('rectangle')
    const third = svg.locator('.grab-tip').nth(2)
    const box = await third.boundingBox()
    const origin = await svg.locator('circle[fill="#e6ecff"]').last().boundingBox()
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    const dx = origin.x + origin.width / 2 - x,
      dy = origin.y + origin.height / 2 - y
    assert.equal((await points()).split(' ').length, 4)
    const undoTip = async () => {
      await page.keyboard.press('Control+z')
      await page.waitForFunction(() => {
        const panel = document.querySelector(
          'svg.plot g.context[mask] polygon:not(.vector-span-box polygon)',
        )
        return panel && panel.getBBox().width > 20
      })
    }
    for (const modifier of ['', 'Shift']) {
      await page.mouse.move(x, y)
      if (modifier) await page.keyboard.down(modifier)
      await page.mouse.down()
      await page.mouse.move(x - 65, y + 45, { steps: 6 })
      const volume = svg.locator('.vector-span-box')
      assert.equal(await volume.count(), 1, 'reduced motion shows the new rank during drag')
      await page.mouse.up()
      await volume.waitFor()
      if (modifier) await page.keyboard.up(modifier)
      assert.equal(await volume.count(), 1, 'a free tip drag can leave the plane')
      await undoTip()
    }
    await page.mouse.move(x, y)
    await page.keyboard.down('Alt')
    await page.mouse.down()
    const move = (fraction) => page.mouse.move(x + dx * fraction, y + dy * fraction, { steps: 6 })
    const outline = parse(await points())
    const hasSameBounds = async () => {
      const next = parse(await points())
      return outline.every(([x, y]) => next.some(([a, b]) => Math.hypot(a - x, b - y) < 1e-6))
    }
    await move(0.8)
    assert.ok(await hasSameBounds())
    await move(0.1)
    assert.ok(await hasSameBounds())
    await move(-0.2)
    assert.ok(await hasSameBounds(), 'moving a tip beyond the edge cannot expand the plane')
    await move(0.1)
    assert.ok(await hasSameBounds())
    await page.mouse.up()
    await page.keyboard.up('Alt')
    assert.equal(parse(await points()).length, 4)
    // Drag close to the first shaft, deliberately missing its centreline.
    const center = async (target) => {
      const b = await target.boundingBox()
      return [b.x + b.width / 2, b.y + b.height / 2]
    }
    const [ox, oy] = await center(svg)
    const [tx, ty] = await center(svg.locator('.grab-tip').first())
    const length = Math.hypot(tx - ox, ty - oy)
    const distanceToLine = async () => {
      const [x, y] = await center(third)
      return Math.abs((x - ox) * (ty - oy) - (y - oy) * (tx - ox)) / length
    }
    const nearLine = async (bypass) => {
      await page.mouse.move(...(await center(third)))
      if (bypass) await page.keyboard.down('Shift')
      await page.mouse.down()
      await page.mouse.move(ox + 0.65 * (tx - ox), oy + 0.65 * (ty - oy) + 4, { steps: 10 })
      if (!bypass) {
        assert.equal(await page.locator('.guide').innerText(), 'Parallel')
        assert.ok((await distanceToLine()) < 0.01, 'lock to the actual line before release')
      }
      await page.mouse.up()
      if (bypass) await page.keyboard.up('Shift')
    }
    await nearLine(true)
    assert.ok((await distanceToLine()) > 2)
    await undoTip()
    await nearLine(false)
    assert.ok((await distanceToLine()) < 0.01)
    // A free drag back to the same screen pixel can have a different depth.
    await undoTip()
    await third.click()
    const handle = page.locator('.handle[data-axis="x"] path:last-child')
    await handle.waitFor()
    const bounds = await handle.boundingBox()
    const hx = bounds.x + bounds.width / 2,
      hy = bounds.y + bounds.height / 2
    await page.mouse.move(hx, hy)
    await page.mouse.down()
    await page.mouse.move(hx + 45, hy, { steps: 5 })
    assert.equal(await panel.count(), 0)
    assert.equal(await svg.locator('.vector-span-box').count(), 1)
    await page.mouse.up()
    await svg.locator('.vector-span-box').waitFor()
    assert.equal(await panel.count(), 0)
    await click('Matrix')
    await page.locator('.editor').waitFor()
    assert.equal(await page.locator('.rank').textContent(), 'Rank 3')
    assert.equal(await svg.locator('.vector-span-box').count(), 1)
    await undoTip()
    assert.equal(await svg.locator('.vector-span-box').count(), 0)
    assert.deepEqual(errors, [])
    console.log(width, 'passed')
    await page.close()
  }
  // Keep the pointer down through a reversal and a full transition in both plots.
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'no-preference',
  })
  page.setDefaultTimeout(4500)
  const now = Date.now()
  await page.clock.install({ time: now })
  await page.goto(base + shareHash({ ...state, a: rows, plot: 'Both' }))
  const plots = page.locator('svg.plot')
  const target = plots.first().locator('.grab-tip').nth(2)
  await target.waitFor()
  await page.getByRole('button', { name: 'Matrix', exact: true }).click()
  await page.clock.pauseAt(now + 10000)
  const tip = await target.boundingBox()
  const x = tip.x + tip.width / 2,
    y = tip.y + tip.height / 2
  const boxes = page.locator('.vector-span-box'),
    motion = page.locator('.rank-motion')
  const rank = () => page.locator('.rank').textContent()
  const oldColumns = await plots.last().getAttribute('aria-label')
  await page.keyboard.down('Shift')
  await page.mouse.move(x, y)
  await page.mouse.down()
  const away = () => page.mouse.move(x + 55, y + 70, { steps: 4 })
  const movingBoxes = page.locator('.rank-motion .vector-span-box')
  await away()
  await page.clock.runFor(160)
  assert.equal(await rank(), 'Rank 3')
  assert.notEqual(await plots.last().getAttribute('aria-label'), oldColumns)
  assert.equal(await movingBoxes.count(), 2)
  await page.mouse.move(x, y)
  await page.clock.runFor(64)
  assert.equal(await rank(), 'Rank 2')
  assert.equal(await movingBoxes.count(), 2)
  await page.clock.runFor(140)
  assert.equal(await motion.count(), 0, 'a reversal only retraces the distance travelled')
  assert.equal(await boxes.count(), 0)
  await away()
  await page.clock.runFor(340)
  if (process.env.PREVIEW_DIR) await page.screenshot({ path: process.env.PREVIEW_DIR + '/mid-drag.png' })
  await page.mouse.move(x + 85, y + 90, { steps: 4 })
  await page.clock.runFor(400)
  assert.equal(await motion.count(), 0, 'moving within the same rank must not restart the transition')
  assert.equal(await boxes.count(), 2)
  await page.keyboard.up('Shift')
  await page.mouse.move(x, y)
  await page.clock.runFor(340)
  assert.equal(await rank(), 'Rank 2')
  assert.equal(await movingBoxes.count(), 2)
  await page.mouse.up()
  await page.clock.runFor(400)
  assert.equal(await motion.count(), 0, 'release must not restart the transition')
  assert.equal(await boxes.count(), 0)
  await page.close()
  console.log('Both plots animate and reverse during the drag, with no replay on release')
} finally {
  await browser.close()
}
