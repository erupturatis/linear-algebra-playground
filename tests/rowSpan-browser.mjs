import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { rowsReady } from '../src/rowSpan.ts'

const browser = await chromium.launch()
try {
  for (const [width, height] of [
    [390, 844],
    [720, 720],
    [1280, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(4000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const capture = async (name) => {
      if (process.env.PREVIEW_DIR)
        await page.screenshot({ path: process.env.PREVIEW_DIR + '/' + name + '-' + width + '.png' })
    }
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    await page.goto('http://127.0.0.1:4397/work/linear-algebra/#row-span')
    const scrub = page.getByRole('slider', { name: 'Animation time' })
    await scrub.waitFor()
    await click('Play')
    await page.waitForFunction(() => document.querySelector('.lesson-ui input').valueAsNumber > 0.1)
    await click('Pause')
    await scrub.press('End')
    await page.getByRole('button', { name: 'Replay' }).waitFor()
    assert.equal(await page.locator('.vector-text').count(), 3)
    await capture('end')
    await click('Replay')
    await page.waitForFunction(() => document.querySelector('.lesson-ui input').valueAsNumber < 1)
    await scrub.evaluate((el) => {
      el.valueAsNumber = 0.7
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const before = await page.locator('svg.plot').getAttribute('aria-label')
    await click('Explore matrix')
    await page.locator('.editor').waitFor()
    await capture('explore')
    assert.equal(await page.locator('.rank').textContent(), 'Rank 1')
    assert.equal(await page.locator('svg.plot').getAttribute('aria-label'), before)
    await click('Examples')
    await capture('examples')
    await click('Build the row space')
    await scrub.waitFor()
    await page.keyboard.press('Escape')
    await page.locator('svg.plot .grab-tip').first().waitFor()
    await click('Examples')
    await click('Rows to columns')
    await scrub.waitFor()
    assert.equal(await scrub.getAttribute('max'), '32')
    const seek = async (t) => {
      await scrub.evaluate((el, time) => {
        el.valueAsNumber = time
        el.dispatchEvent(new Event('input', { bubbles: true }))
      }, t)
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      )
      const caption = page.locator('.lesson-math')
      assert.equal(await caption.locator('.katex-error').count(), 0)
      const bounds = await caption.locator('.katex').first().boundingBox()
      assert.ok(
        bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1,
        JSON.stringify({ t, width, bounds }),
      )
      assert.ok(!/NaN|Infinity/.test(await page.locator('.lesson-plot').innerHTML()))
    }
    await seek(14.4)
    assert.equal(await page.locator('svg.plot').count(), 1)
    assert.equal(await page.locator('g.projection').count(), 1)
    await seek(23)
    const plots = page.locator('svg.plot')
    assert.equal(await plots.count(), 2)
    const a = await plots.first().boundingBox()
    const b = await plots.last().boundingBox()
    assert.ok(width > height ? b.x >= a.x + a.width - 1 : b.y >= a.y + a.height - 1)
    await seek(32)
    await click('Replay')
    await page.waitForFunction(() => document.querySelector('.lesson-ui input').valueAsNumber < 1)
    await seek(28.5)
    assert.match(await plots.first().getAttribute('aria-label'), /−1, 3, 1/)
    assert.match(await plots.last().getAttribute('aria-label'), /2, −1, −1/)
    await click('Explore matrix')
    await page.locator('.editor').waitFor()
    assert.equal(await page.locator('.rank').textContent(), 'Rank 3')
    await page.goto('http://127.0.0.1:4397/work/linear-algebra/#matrix-action')
    await page.reload()
    await scrub.waitFor()
    await seek(31.5)
    await click('Explore matrix')
    await page.locator('.editor').waitFor()
    assert.equal(await page.locator('.rank').textContent(), 'Rank 2')
    await click('Examples')
    await click('Three rows, one line')
    await scrub.waitFor()
    await scrub.press('End')
    await page.locator('.vector-span-line').waitFor()
    assert.equal(await page.locator('.vector-text').count(), 3)
    await click('Explore matrix')
    await page.locator('.editor').waitFor()
    assert.equal(await page.locator('.rank').textContent(), 'Rank 1')
    await page.goto('http://127.0.0.1:4397/work/linear-algebra/#row-collapse')
    await scrub.waitFor()
    await scrub.evaluate((el, ready) => {
      el.valueAsNumber = ready
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, rowsReady)
    await page.locator('.vector-text').nth(2).waitFor()
    // Labels can mount before the first measured layout produces the arrowheads.
    const tips = page.locator('.arrow polygon')
    await tips.nth(2).waitFor()
    const colors = await tips.evaluateAll((nodes) => nodes.map((tip) => getComputedStyle(tip).fill))
    assert.equal(colors.length, 3)
    assert.equal(new Set(colors).size, 1)
    await click('Explore matrix')
    await page.locator('.editor').waitFor()
    assert.equal(await page.locator('.rank').textContent(), 'Rank 2')
    assert.deepEqual(errors, [])
    console.log(width, 'passed')
    await page.close()
  }
} finally {
  await browser.close()
}
