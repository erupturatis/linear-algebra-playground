import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { readShare } from '../src/share.ts'
const base = process.env.URL || 'http://127.0.0.1:5173/'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      hasTouch: touch,
      isMobile: touch,
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(4000)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (link) => (window.copied = link) },
      })
      window.errors = []
      window.addEventListener('error', (e) => window.errors.push(e.message))
    })
    await page.goto(base)
    const click = async (name) => page.getByRole('button', { name, exact: true }).click()
    const state = async () => {
      await page.locator('.share-view').dispatchEvent('click')
      return readShare(new URL(await page.evaluate(() => window.copied)).hash)
    }
    await click('Examples')
    await page.locator('.examples button').filter({ hasText: 'Quarter turn' }).click()
    await page.keyboard.press('Escape')
    const client = await page.context().newCDPSession(page)
    for (const [target, axis] of [
      ['c₁', 'x'],
      ['r₂', 'y'],
      ['x', 'x'],
    ]) {
      const tip = page.locator('[data-target="' + target + '"] .grab-tip')
      const plot = page.locator('svg.plot').filter({ has: tip })
      if (touch) await tip.tap()
      else await tip.hover()
      const handle = plot.locator('.handle[data-axis=' + axis + ']')
      await handle.waitFor()
      assert.equal(await plot.locator('.handle').count(), 2)
      const { x, y } = await handle
        .locator('path')
        .last()
        .evaluate((p) => {
          const point = p.getPointAtLength(p.getTotalLength() * 0.48).matrixTransform(p.getScreenCTM())
          return { x: point.x, y: point.y }
        })
      if (touch) {
        const send = (type, dx = 0, dy = 0) =>
          client.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y: y + dy }],
          })
        await send('touchStart')
        await send('touchMove', -12, 7)
        await send('touchMove', -39, 27)
        await send('touchEnd')
      } else {
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x - 39, y + 27, { steps: 5 })
        await page.keyboard.down('Shift')
        await page.mouse.up()
        await page.keyboard.up('Shift')
      }
      const result = await state()
      const initial = [
        [0, -1],
        [1, 0],
      ]
      if (target === 'x') {
        assert.notEqual(result.x[0], 2)
        assert.equal(result.x[1], 1)
        assert.deepEqual(result.a, initial)
      } else {
        const k = target === 'c₁' ? 0 : 1
        assert.notEqual(result.a[k][k], 0)
        result.a[k][k] = 0
        assert.deepEqual(result.a, initial)
      }
      await page.keyboard.press('Control+z')
      const undone = await state()
      assert.deepEqual(undone.a, initial)
      assert.deepEqual(undone.x, [2, 1])
    }
    assert.deepEqual(await page.evaluate(() => window.errors), [])
    console.log(touch ? 'Touch' : 'Mouse', 'passed X/Y handles, diagonal drag and undo')
    await page.close()
  }
} finally {
  await browser.close()
}
