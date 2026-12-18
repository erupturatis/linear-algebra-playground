import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { shareHash } from '../src/share.ts'
import { rows, duration, rowSpanAt, rowRange } from '../src/rowSpan.ts'
import { homeView } from '../src/projection.ts'
const base = 'http://127.0.0.1:4397/work/linear-algebra/'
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
  followVectors: true,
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
    await page.goto(link)
    const svg = page.locator('svg.plot')
    const panel = svg.locator('g.context[mask] polygon')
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
    const toggle = page.getByRole('button', { name: 'Follow vectors', exact: true })
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
    await capture('view')
    await toggle.click()
    assert.notEqual(await points(), dragged)
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
    await toggle.click()
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
    assert.equal(await points(), dragged, 'comparing grid styles should preserve the framing')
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
    const edges = []
    for (const polygon of arrows) {
      const [[x, y]] = parse(await polygon.getAttribute('points'))
      const edge = corners.findIndex(([ax, ay], i) => {
        const [bx, by] = corners[(i + 1) % 4]
        const length = Math.hypot(bx - ax, by - ay)
        return Math.abs(Math.hypot(x - ax, y - ay) + Math.hypot(x - bx, y - by) - length) < 1e-6
      })
      assert.ok(edge >= 0, 'each completed row should touch the projected rectangle')
      edges.push(edge)
    }
    assert.equal(edges[1], edges[2])
    assert.notEqual(edges[0], edges[1])
    await click('Explore matrix')
    await page.locator('.editor').waitFor()
    await capture('editor')
    await click('View')
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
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
    await page.mouse.move(x, y)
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
    assert.ok(!(await hasSameBounds()), 'an outward drag must extend the rectangle before release')
    await move(0.1)
    assert.ok(await hasSameBounds())
    await page.mouse.up()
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
      if (!bypass) assert.match(await page.locator('.guide').innerText(), /Parallel/)
      await page.mouse.up()
      if (bypass) await page.keyboard.up('Shift')
    }
    await nearLine(true)
    assert.ok((await distanceToLine()) > 2)
    await page.mouse.move(...(await center(third)))
    await page.mouse.down()
    await page.mouse.move(x, y, { steps: 8 })
    await page.mouse.up()
    await nearLine(false)
    assert.ok((await distanceToLine()) < 0.01)
    await page.mouse.move(...(await center(third)))
    await page.mouse.down()
    await page.mouse.move(x, y, { steps: 8 })
    await page.mouse.up()
    await third.click()
    const handle = page.locator('.handle[data-axis="x"] path:last-child')
    await handle.waitFor()
    const bounds = await handle.boundingBox()
    const hx = bounds.x + bounds.width / 2,
      hy = bounds.y + bounds.height / 2
    await page.mouse.move(hx, hy)
    await page.mouse.down()
    await page.mouse.move(hx + 45, hy, { steps: 5 })
    await page.mouse.up()
    await click('Matrix')
    await page.locator('.editor').waitFor()
    assert.equal(await page.locator('.rank').textContent(), 'Rank 3')
    assert.deepEqual(errors, [])
    console.log(width, 'passed')
    await page.close()
  }
} finally {
  await browser.close()
}
