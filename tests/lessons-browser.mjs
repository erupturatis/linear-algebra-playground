import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { readShare } from '../src/share.ts'
import { lessonAt, titles } from '../src/lessons.ts'

const url = process.env.URL || 'http://127.0.0.1:4397/work/linear-algebra/'
const browser = await chromium.launch()
try {
  for (const width of [320, 720, 1280]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 320 ? 568 : width === 720 ? 720 : 800 },
      reducedMotion: 'no-preference',
      extraHTTPHeaders: { DNT: '1' },
    })
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'doNotTrack', { value: '1' })
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (link) => (window.copied = link) },
      })
      if (innerWidth === 320) Object.defineProperty(document, 'fullscreenEnabled', { value: false })
      window.addEventListener('error', (event) => {
        ;(window.errors ??= []).push(event.message)
      })
    })
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    const share = async () => {
      await page.evaluate(() => (window.copied = null))
      await click('Share')
      return page.evaluate(() => window.copied)
    }
    const checkLinks = async () => {
      const links = await page.locator('.lab-credit a').evaluateAll((nodes) =>
        nodes.map((el) => {
          const r = el.getBoundingClientRect()
          if (!el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
            return 'blocked'
          return el.href
        }),
      )
      assert.deepEqual(links, [
        'https://x.com/Erupturatis_',
        'https://www.youtube.com/@Erupturatis',
        'https://github.com/erupturatis/linear-algebra-playground',
      ])
    }
    const slider = page.locator('.lesson-ui input')
    const visit = async (id, time) => {
      await page.goto(url + '#' + id + '?t=' + time)
      await page.waitForFunction(
        ([title, t]) =>
          document.querySelector('.row-lesson')?.getAttribute('aria-label') === title &&
          document.querySelector('.lesson-ui input')?.valueAsNumber === t,
        [titles[id], time],
      )
      await page.locator('.row-lesson[data-playing=false]').waitFor()
      await checkLinks()
    }
    await visit('matrix-action', 11.5)
    const shared = await share()
    assert.equal(shared, url + '#matrix-action?t=11.5')
    await visit('matrix-action', 28.5)
    await page.goBack()
    await page.waitForFunction(() => document.querySelector('.lesson-ui input').valueAsNumber === 11.5)
    await page.reload()
    await slider.waitFor()
    await click('Play')
    await page.waitForFunction(() => document.querySelector('.lesson-ui input').valueAsNumber > 11.5)
    await click('Pause')
    await page.keyboard.press('c')
    assert.equal(await page.locator('.lab-credit').count(), 0)
    assert.equal(await slider.isVisible(), false)
    await page.keyboard.press('c')
    await checkLinks()
    const checkProjection = async (behind) => {
      if (behind) await page.locator('.arrow .behind-plane').first().waitFor({ state: 'attached' })
      assert.match(await page.locator('svg.plot').getAttribute('aria-label'), /^Row and column vectors/)
      assert.equal(await page.locator('g.projection').count(), 1)
      assert.equal(await page.locator('.arrow .behind-plane').count(), behind ? 1 : 0)
    }
    await visit('projection-motion', 2)
    await checkProjection(false)
    const sampleTimes = {
      'orbit-image': 6,
      'projection-motion': 6,
      'projection-line': 13.5,
      'matrix-action': 28.5,
      'row-span': 0.7,
    }
    for (const id of Object.keys(titles)) {
      const time = sampleTimes[id] ?? 3
      await visit(id, time)
      const expected = lessonAt(id, time).state
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      )
      assert.doesNotMatch(await page.locator('.lesson-plot').innerHTML(), /NaN|Infinity/)
      if (expected.trace) await page.locator('.circle-trace').first().waitFor({ state: 'attached' })
      if (process.env.PREVIEW_DIR && ['orbit-image', 'matrix-action', 'circle', 'kernel'].includes(id))
        await page.screenshot({ path: process.env.PREVIEW_DIR + '/' + id + '-' + width + '.png' })
      const projection = id === 'projection-motion' || id === 'projection-line'
      if (projection) await checkProjection(id === 'projection-motion')
      await click('Explore matrix')
      await page.locator('.editor').waitFor()
      if (projection) {
        await checkProjection(id === 'projection-motion')
        assert.equal(await page.locator('g[data-target="x"] .grab-tip').count(), 1)
      }
      const editor = await share()
      const state = readShare(new URL(editor).hash)
      assert.equal(JSON.stringify(state.a), JSON.stringify(expected.a))
      assert.equal(JSON.stringify(state.x), JSON.stringify(expected.x))
      assert.equal(state.plot, expected.plot)
      assert.equal(!!state.trace, !!expected.trace)
      assert.equal(
        await page
          .locator('.plot')
          .evaluateAll((plots) =>
            plots.some((p) =>
              p
                .getAnimations({ subtree: true })
                .some(
                  (a) =>
                    ['matrix-add', 'matrix-sum'].includes(a.animationName) && a.playState === 'running',
                ),
            ),
          ),
        false,
      )
      await checkLinks()
    }
    await click('Enter fullscreen')
    await page.locator('[data-fullscreen=true]').waitFor({ state: 'attached' })
    await page.keyboard.press('c')
    await checkLinks()
    await visit('matrix-action', 26)
    await slider.waitFor()
    await page.locator('[data-fullscreen=true]').waitFor({ state: 'attached' })
    await checkLinks()
    await click('Explore matrix')
    await click('Exit fullscreen')
    await checkLinks()
    assert.deepEqual(errors, [])
    assert.deepEqual(await page.evaluate(() => window.errors ?? []), [])
    await page.close()
    console.log(width, 'passed lesson sharing, browser history, Explore and fullscreen')
  }
} finally {
  await browser.close()
}
