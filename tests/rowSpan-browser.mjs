import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { collapseDuration, rowsReady, volumeDuration } from '../src/rowSpan.ts'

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
    assert.equal(await page.locator('.examples .lesson-button').count(), 0)
    await page.goto('http://127.0.0.1:4397/work/linear-algebra/#row-span?t=3')
    await scrub.waitFor()
    await page.keyboard.press('Escape')
    await page.locator('svg.plot .grab-tip').first().waitFor()
    await page.goto('http://127.0.0.1:4397/work/linear-algebra/#matrix-action?t=0')
    await scrub.waitFor()
    assert.equal(await scrub.getAttribute('max'), '32')
    const scrubTo = async (t) => {
      await scrub.evaluate((el, time) => {
        el.valueAsNumber = time
        el.dispatchEvent(new Event('input', { bubbles: true }))
      }, t)
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      )
    }
    const seek = async (t) => {
      await scrubTo(t)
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
    for (const t of [26.75, 30.55]) {
      await seek(t)
      assert.equal(await page.locator('.rank-motion .vector-span-box').count(), 2)
    }
    await seek(32)
    await click('Replay')
    await page.waitForFunction(() => document.querySelector('.lesson-ui input').valueAsNumber < 1)
    await seek(28.5)
    assert.equal(await page.locator('.vector-span-box:has(polygon)').count(), 2)
    assert.equal(await page.locator('.vector-span-box').count(), 2)
    assert.match(await plots.first().getAttribute('aria-label'), /−1, 3, 1/)
    assert.match(await plots.last().getAttribute('aria-label'), /2, −1, −1/)
    await click('Explore matrix')
    await page.locator('.editor').waitFor()
    assert.equal(await page.locator('.rank').textContent(), 'Rank 3')
    assert.equal(await page.locator('.vector-span-box').count(), 2)
    await page.goto('http://127.0.0.1:4397/work/linear-algebra/#matrix-action')
    await page.reload()
    await scrub.waitFor()
    await seek(31.5)
    assert.equal(await page.locator('.vector-span-box').count(), 0)
    await click('Explore matrix')
    await page.locator('.editor').waitFor()
    assert.equal(await page.locator('.rank').textContent(), 'Rank 2')
    // Repeat the lesson's edit by changing the shared entry in the matrix.
    const entry = page.getByLabel('A 3, 1', { exact: true })
    const setEntry = async (value) => {
      await entry.focus()
      await entry.selectText()
      await page.keyboard.insertText(value)
      await entry.blur()
    }
    await setEntry('-1')
    assert.equal(await page.locator('.vector-span-box').count(), 2)
    assert.match(await plots.first().getAttribute('aria-label'), /−1, 3, 1/)
    assert.match(await plots.last().getAttribute('aria-label'), /2, −1, −1/)
    await setEntry('1')
    assert.equal(await page.locator('.vector-span-box').count(), 0)
    assert.equal(await page.locator('.rank').textContent(), 'Rank 2')
    await page.goto('http://127.0.0.1:4397/work/linear-algebra/#row-collapse?t=0')
    await scrub.waitFor()
    await scrub.press('End')
    await page.locator('.vector-span-line').waitFor()
    assert.equal(await page.locator('.span-extensions').count(), 0)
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
    // At equal playback width, portrait and square should read the same.
    if (width === 720) {
      await page.keyboard.press('c')
      const weights = async () => {
        await page.locator('.row-lesson[data-clean="true"]').waitFor()
        await page.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        )
        return page.locator('svg.plot').evaluate((plot) => {
          const stroke = (selector) =>
            parseFloat(getComputedStyle(plot.querySelector(selector)).strokeWidth)
          const axis = stroke('.context:not([mask]) path[stroke="#080f21"] + path')
          const arrow = stroke('.arrow path')
          const [tip, a, b] = plot.querySelector('.arrow polygon').points
          const head = Math.hypot(tip.x - (a.x + b.x) / 2, tip.y - (a.y + b.y) / 2)
          return [axis, arrow, head].map((value) => value / plot.clientWidth)
        })
      }
      const square = await weights()
      assert.ok(square[0] > 0 && square[0] < square[1])
      await page.setViewportSize({ width: 432, height: 768 })
      const portrait = await weights()
      square.forEach((v, i) => assert.ok(Math.abs(v - portrait[i]) < 1e-6))
      await page.setViewportSize({ width, height })
      await page.keyboard.press('c')
      await scrubTo(rowsReady)
    }
    const panel = page.locator('svg.plot g.context[mask] polygon')
    const open = await panel.boundingBox()
    await scrubTo(collapseDuration - 1.6)
    assert.ok((await panel.boundingBox()).height < open.height / 2)
    await scrubTo(rowsReady)
    await click('Explore matrix')
    await page.locator('.editor').waitFor()
    assert.equal(await page.locator('.rank').textContent(), 'Rank 2')
    await page.goto('http://127.0.0.1:4397/work/linear-algebra/#row-volume?t=0')
    await scrub.waitFor()
    for (const [t, box, moving] of [
      [0, 0, 0],
      [2, 1, 1],
      [3.4, 1, 0],
      [5, 1, 1],
      [volumeDuration, 0, 0],
    ]) {
      await scrubTo(t)
      assert.equal(await page.locator('.lesson-math, .space-line').count(), 0)
      assert.equal(await page.locator('.vector-span-box').count(), box)
      assert.equal(await page.locator('.rank-motion').count(), moving)
      assert.equal(await tips.count(), 3)
    }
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
