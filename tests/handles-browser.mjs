import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { readShare, shareHash } from '../src/share.ts'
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
    const client = await page.context().newCDPSession(page)
    if (touch) {
      // The first finger can already have moved a tip before the pinch starts.
      const before = await state()
      const box = await page.locator('[data-target="r₃"] .grab-tip').boundingBox()
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      const first = (dx) => ({ id: 1, x: x + dx, y })
      const second = { id: 2, x: x - 60, y }
      const send = async (type, ...touchPoints) => {
        await client.send('Input.dispatchTouchEvent', { type, touchPoints })
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
        )
      }
      await send('touchStart', first(0))
      await send('touchMove', first(20))
      assert.notDeepEqual((await state()).a, before.a)
      await send('touchStart', first(20), second)
      await send('touchMove', first(60), second)
      const held = await state()
      assert.deepEqual(held.a, before.a)
      assert.ok(Math.abs(held.cams[0].zoom - 1.5) < 0.01)
      assert.deepEqual(held.cams[1], before.cams[1])
      await send('touchMove', first(-20), second)
      await send('touchEnd')
      const after = await state()
      assert.ok(Math.abs(after.cams[0].zoom - 0.5) < 0.01)
      assert.deepEqual(after.a, before.a)
      assert.deepEqual(after.x, before.x)
      assert.equal(await page.locator('.notice').textContent(), '')
      await click('More controls')
      assert.ok(await page.getByRole('button', { name: 'Undo', exact: true }).isDisabled())
      await click('More controls')
    }
    await click('Examples')
    await page.locator('.examples button').filter({ hasText: 'Rotation' }).click()
    await page.keyboard.press('Escape')
    await click('View')
    await click('Separate')
    await click('View')
    await click('Linear combination')
    for (const [target, axis] of [
      ['c₁', 'x'],
      ['r₂', 'y'],
      ['x', 'x'],
    ]) {
      if (target === 'r₂') {
        await click('View')
        await click('Dot products')
      }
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
    // Move only X until the second row is exactly 3/4 of the first.
    // Aim a few pixels off the line, between grid ticks.
    const setup = {
      ...(await state()),
      plot: 'Rows',
      a: [
        [1, 2],
        [-1, 1.5],
      ],
      multiply: false,
      example: null,
      fixedRange: 3,
    }
    await page.goto(base + shareHash(setup))
    const row = page.locator('[data-target="r₂"] .grab-tip')
    const plot = page.locator('svg.plot')
    await page.waitForFunction(() => document.querySelectorAll('svg.plot').length === 1)
    if (touch) await row.tap()
    else await row.hover()
    const { x, y } = await plot.locator('.handle[data-axis=x] path:last-child').evaluate((el) => {
      const p = el.getPointAtLength(el.getTotalLength() * 0.48).matrixTransform(el.getScreenCTM())
      return { x: p.x, y: p.y }
    })
    const bounds = await plot.boundingBox()
    const tipBounds = await row.boundingBox()
    const unit = bounds.x + bounds.width / 2 - tipBounds.x - tipBounds.width / 2
    const end = x + unit * 1.75 + 3
    async function checkHeld() {
      await page.waitForFunction(() =>
        document.querySelector('svg.plot')?.getAttribute('aria-label')?.includes('0.75, 1.5'),
      )
      assert.equal(await plot.locator('.vector-span-line').count(), 1)
      assert.equal(await plot.locator('g.context polygon').count(), 0)
    }
    if (touch) {
      for (const [type, px] of [
        ['touchStart', x],
        ['touchMove', end],
        ['touchEnd', end],
      ]) {
        if (type === 'touchEnd') await checkHeld()
        await client.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x: px, y }],
        })
      }
    } else {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(end, y, { steps: 6 })
      await checkHeld()
      await page.mouse.up()
    }
    await plot.locator('.vector-span-line').waitFor()
    assert.deepEqual((await state()).a, [
      [1, 2],
      [0.75, 1.5],
    ])
    await page.keyboard.press('Control+z')
    assert.deepEqual((await state()).a, setup.a)
    assert.deepEqual(await page.evaluate(() => window.errors), [])
    console.log(touch ? 'Touch' : 'Mouse', 'passed X/Y handles, diagonal drag and undo')
    await page.close()
  }
} finally {
  await browser.close()
}
