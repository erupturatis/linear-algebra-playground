// Run against the standalone demo, or set URL to the hosted playground.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { examples } from '../src/presets.ts'

const browser = await chromium.launch({ channel: 'chrome' })
const url = process.env.URL || 'http://127.0.0.1:5173/'
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 760 },
      isMobile: touch,
      hasTouch: touch,
      reducedMotion: 'reduce',
      extraHTTPHeaders: { DNT: '1' },
    })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }))
    page.setDefaultTimeout(5000)
    await page.goto(url)
    const plots = page.locator('svg.plot')
    const rows = plots.first(),
      columns = plots.last()
    const label = (plot, text) => plot.locator('text.vector-text').filter({ hasText: text }).first()
    const press = async (target) => (touch ? target.tap() : target.click())
    const click = (name) => press(page.getByRole('button', { name, exact: true }))
    async function example(name) {
      await click('Examples')
      await press(page.locator('.examples button').filter({ hasText: name }).first())
      if (!touch) await page.keyboard.press('Escape')
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    }
    const select = async (target) => {
      if (await target.locator('tspan').count()) target = target.locator('tspan').first()
      if (touch) await target.tap()
      else await target.hover()
    }
    for (const { name } of examples) {
      await example(name)
      await select(label(rows, 'r₁'))
      await columns.locator('.measurement').first().waitFor({ state: 'attached' })
      assert.equal(await label(columns, 'Ax').getAttribute('opacity'), '1', name)
      await select(label(columns, 'c₁'))
      assert.equal(await label(columns, 'c₁').getAttribute('opacity'), '1', name)
      assert.equal(await rows.locator('.coordinate').count(), 1, name)
    }
    if (touch) {
      const client = await page.context().newCDPSession(page)
      for (const [text, expected] of [
        ['c₁', '(3, −2), (2, 1)'],
        ['c₂', '(1, −2), (4, 1)'],
      ]) {
        await example('Orthogonal rows')
        await select(label(rows, 'r₁'))
        await columns.locator('.measurement').waitFor({ state: 'attached' })
        const box = await label(columns, text).boundingBox()
        const send = (type, dx = 0) =>
          client.send('Input.dispatchTouchEvent', {
            type,
            touchPoints:
              type === 'touchEnd' ? [] : [{ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 }],
          })
        await send('touchStart')
        await send('touchMove', 20)
        await send('touchMove', 50)
        // Model a precise drop. A zero-duration CDP swipe can start a fling
        // in Linux Chrome and consume the next tap as a stop gesture.
        await page.waitForTimeout(150)
        assert.ok((await columns.getAttribute('aria-label')).endsWith(expected), text + ' during drag')
        await send('touchEnd')
        // Wait for the drag to release its handles before starting the next tap.
        await columns.locator('.handle').first().waitFor({ state: 'detached' })
        assert.ok((await columns.getAttribute('aria-label')).endsWith(expected), text)
        await page.waitForTimeout(250)
      }
    }
    await example('120°')
    await click('Matrix')
    const cell = page.getByLabel('A 1, 1', { exact: true })
    await press(cell)
    if (!touch) await page.mouse.move(2, 2)
    await page.keyboard.press('ArrowUp')
    assert.equal(await label(rows, 'r₁').getAttribute('opacity'), '1')
    assert.equal(await label(columns, 'c₁').getAttribute('opacity'), '1')
    assert.equal(await columns.locator('.measurement').count(), 1)
    assert.deepEqual(errors, [])
    console.log(touch ? 'Touch' : 'Desktop', 'passed all presets and editor focus')
    await page.close()
  }

  const page = await browser.newPage({
    viewport: { width: 1280, height: 760 },
    reducedMotion: 'no-preference',
    extraHTTPHeaders: { DNT: '1' },
  })
  await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }))
  page.setDefaultTimeout(5000)
  await page.goto(url)
  const click = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).click()
  const plots = page.locator('svg.plot')
  const starts = () =>
    plots.evaluateAll((ps) =>
      ps.flatMap((p) =>
        p
          .querySelector('.resultant')
          .getAnimations()
          .filter((a) => a.animationName === 'matrix-sum')
          .map((a) => a.startTime),
      ),
    )
  await click('Examples')
  await click(/^Quarter turn/)
  await click('View')
  await click('Rows')
  await click('Both')
  const running = await starts()
  assert.equal(running.length, 2)
  assert.equal(running[0], running[1])
  await page.waitForFunction(
    () =>
      !document
        .querySelector('.resultant')
        .getAnimations()
        .some((a) => a.animationName === 'matrix-sum'),
  )
  await click('Columns')
  await click('Both')
  assert.deepEqual(await starts(), [])
  await click('More controls')
  await click('Replay addition')
  const replay = await starts()
  assert.equal(replay.length, 2)
  assert.equal(replay[0], replay[1])
  await page.keyboard.press('Escape')
  const input = plots.first().locator('[data-target="x"] .grab-tip')
  const box = await input.boundingBox()
  const x = Math.round(box.x + box.width / 2),
    y = Math.round(box.y + box.height / 2)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.keyboard.down('Shift')
  await page.mouse.move(x - 35, y, { steps: 5 })
  assert.deepEqual(await starts(), [])
  for (const plot of await plots.all()) {
    assert.deepEqual(
      await plot
        .locator('.addition')
        .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('opacity'))),
      ['1', '0.31'],
    )
  }
  await page.mouse.up()
  await page.keyboard.up('Shift')
  console.log('Passed mid-animation restore, completed restore, replay and input drag')
} finally {
  await browser.close()
}
