// Run against the local Astro development site. Set PREVIEW_DIR to keep screenshots.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { exampleGroups } from '../src/presets.ts'
import { chromium } from 'playwright-core'

const dir = process.env.PREVIEW_DIR
if (dir) await mkdir(dir, { recursive: true })
const url = 'http://127.0.0.1:4397/work/linear-algebra/'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(4500)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  // Don't replace the developer's clipboard or send test data to analytics.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (link) => {
          window.copied = link
        },
      },
    })
    window.layoutErrors = []
    window.addEventListener('error', (e) => window.layoutErrors.push(e.message))
    window.metrics = []
    for (const event of ['playground:interact', 'playground:copy'])
      document.addEventListener(event, () => window.metrics.push(event))
  })
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' })
  const snap = async (name) => {
    if (dir) await page.screenshot({ path: dir + '/' + name + '.png', animations: 'disabled' })
  }
  const plotBounds = () =>
    page
      .locator('svg.plot')
      .evaluateAll((plots) => plots.map((plot) => plot.getBoundingClientRect().toJSON()))
  const sizes = [
    [320, 568],
    [360, 740],
    [375, 667],
    [390, 844],
    [408, 990],
    [417, 900],
    [430, 932],
    [459, 932],
    [460, 932],
    [618, 990],
    [820, 1180],
    [720, 720],
    [768, 1024],
    [500, 320],
    [568, 320],
    [667, 375],
    [844, 390],
    [940, 420],
    [940, 620],
    [1040, 640],
    [1080, 640],
    [1081, 640],
    [1090, 710],
    [1140, 990],
    [1161, 830],
    [1221, 830],
    [1440, 900],
  ]
  await page.goto(url + '?utm_source=hn')
  await button('Share').waitFor()
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const problems = await page.evaluate(() => {
      const all = [
        ...document.querySelectorAll('.drawer-bar a,.drawer-actions button,.toolbar > button'),
      ].filter((el) => el.offsetWidth)
      const problems = []
      const panes = [...document.querySelectorAll('.pane')].map((el) => el.getBoundingClientRect())
      if (
        panes.length !== 2 ||
        Math.abs(panes[0].height - panes[1].height) > 1 ||
        Math.abs(panes[0].width - panes[1].width) > 1
      )
        problems.push('divider is off center')
      const work = document.querySelector('.lab-back .work-label')
      if (!work?.offsetWidth || work.textContent !== 'Work') problems.push('missing Work label')
      const byline = document.querySelector('.lab-credit a[href*="x.com/"] .credit-name')
      if (byline?.textContent !== '@Erupturatis_') problems.push('wrong X handle')
      if (innerWidth >= 1040 && (!byline?.offsetWidth || byline.scrollWidth > byline.clientWidth))
        problems.push('missing or clipped author name')
      if (innerWidth >= 940) {
        const nav = document.querySelector('.lab-navigation').getBoundingClientRect()
        const tools = document.querySelector('.toolbar').getBoundingClientRect()
        const actions = document.querySelector('.drawer-actions').getBoundingClientRect()
        if (document.querySelector('.credit-home')) problems.push('unexpected home icon')
        if (tools.left - nav.right < 8 || actions.left - tools.right < 8)
          problems.push('insufficient spacing between controls')
        if (Math.abs(tools.left + tools.width / 2 - innerWidth / 2) > 1)
          problems.push('toolbar off center')
        if (
          [...document.querySelectorAll('.pane:last-child .axis-label')].some(
            (el) => el.getBoundingClientRect().top < tools.bottom + 5,
          )
        )
          problems.push('axis label too high')
      }
      for (const el of all) {
        const { x, y, width, height } = el.getBoundingClientRect()
        const onTop = document.elementFromPoint(x + width / 2, y + height / 2)
        if (
          x < 0 ||
          y < 0 ||
          x + width > innerWidth + 0.5 ||
          y + height > innerHeight + 0.5 ||
          !el.contains(onTop)
        )
          problems.push(el.outerHTML.slice(0, 90))
      }
      if (document.querySelectorAll('.lab-credit a[target="_blank"]').length !== 3)
        problems.push('missing social links')
      if (innerWidth < 940) {
        const tools = document.querySelector('.toolbar').getBoundingClientRect()
        const nav = document.querySelector('.lab-navigation').getBoundingClientRect()
        const actions = document.querySelector('.drawer-actions').getBoundingClientRect()
        const legend = document.querySelector('.pane:last-child .legend').getBoundingClientRect()
        if (
          innerHeight - tools.bottom < 5 ||
          innerHeight - tools.bottom > 46 ||
          Math.abs(tools.left + tools.width / 2 - innerWidth / 2) > 1
        )
          problems.push('dock misplaced')
        const bar = document.querySelector('.drawer-bar')
        const unified = innerWidth < 460
        if ((getComputedStyle(bar).borderTopWidth !== '0px') !== unified)
          problems.push('wrong navigation layout')
        if (unified) {
          const top = bar.getBoundingClientRect()
          if (Math.abs(top.left - tools.left) > 1 || Math.abs(top.right - tools.right) > 1)
            problems.push('top and bottom docks misaligned')
        }
        if (nav.right + (unified ? 0 : 4) > actions.left || nav.top < 5)
          problems.push('mobile navigation crowded')
        if (legend.bottom > tools.top) problems.push('legend under dock')
        if (
          [...document.querySelectorAll('.toolbar .tool-icon')].some(
            (el) => !el.getBoundingClientRect().width,
          )
        )
          problems.push('missing mobile tool icon')
      }
      return problems
    })
    assert.deepEqual(problems, [], width + '×' + height + ' ' + problems)
    if ([320, 390, 408, 417, 459, 460, 618, 940, 1140, 1440, 667].includes(width))
      await snap('layout-' + width)
    if (width < 940) {
      const initial = await plotBounds()
      for (const name of ['Matrix', 'Examples', 'View', 'More controls']) {
        await button(name).click()
        const menu = page.locator('.editor:not([hidden]), .toolbar .popup')
        const panel = await menu.boundingBox()
        const dock = await page.locator('.toolbar').boundingBox()
        assert.ok(
          panel.y + panel.height < dock.y && panel.x >= 0 && panel.x + panel.width <= width,
          width + ' ' + name + ' should fit above the dock',
        )
        assert.deepEqual(await plotBounds(), initial, width + ' ' + name + ' shifted plots')
        if (width === 390) await snap('mobile-' + name.split(' ')[0])
        if (name === 'Matrix') {
          assert.deepEqual(await menu.locator('.stepper > span').allInnerTexts(), ['Rows', 'Columns'])
          assert.ok(
            await menu.evaluate((el) => el.scrollWidth <= el.clientWidth),
            'Matrix overflow at ' + width,
          )
          await button(name).click()
        } else await page.mouse.click(Math.max(1, panel.x - 4), 87)
        assert.equal(await button(name).getAttribute('aria-expanded'), 'false')
      }
    }
  }
  const divider = page.getByRole('separator', { name: 'Resize panels' })
  async function dragDivider(dx, dy) {
    await divider.hover()
    const { x, y, width, height } = await divider.boundingBox()
    await page.mouse.down()
    await page.mouse.move(x + width / 2 + dx, y + height / 2 + dy, { steps: 5 })
    await page.mouse.up()
    await page.waitForFunction(() =>
      [...document.querySelectorAll('svg.plot')].every((plot) => {
        const origin = plot.querySelector('circle[fill="#e6ecff"][r="3"]')
        const box = plot.getBoundingClientRect()
        return (
          origin &&
          Math.abs(2 * origin.cx.baseVal.value - box.width) < 1 &&
          Math.abs(2 * origin.cy.baseVal.value - box.height) < 1
        )
      }),
    )
    assert.deepEqual(await page.evaluate(() => window.layoutErrors), [])
  }
  await dragDivider(540, 0)
  assert.ok((await divider.getAttribute('aria-valuenow')) > 70)
  await snap('narrow')
  await divider.dblclick()
  assert.equal(await divider.getAttribute('aria-valuenow'), '50')
  await page.setViewportSize({ width: 1140, height: 990 })
  const youtube = page.getByRole('link', { name: 'Watch more visualizations on YouTube' }).first()
  const tooltip = youtube.locator('.credit-tip')
  await youtube.hover()
  await tooltip.waitFor({ state: 'visible' })
  assert.equal(await tooltip.innerText(), 'Watch more visualizations on YouTube')
  await page.mouse.move(10, 400)
  await tooltip.waitFor({ state: 'hidden' })
  const sceneUrl = page.url()
  await button('More controls').click()
  await button('About this playground').click()
  assert.equal(await page.evaluate(() => document.activeElement.id), 'matrix-guide')
  assert.ok(await page.evaluate(() => scrollY > 0))
  await button('↑ Back to playground').click()
  assert.equal(await page.evaluate(() => scrollY), 0)
  assert.equal(page.url(), sceneUrl)
  const initialBounds = await plotBounds()
  assert.equal(initialBounds.length, 2)
  for (const name of ['Matrix', 'Examples', 'View', 'More controls']) {
    await button(name).click()
    await page.locator('.editor:not([hidden]), .toolbar .popup').waitFor()
    assert.deepEqual(await plotBounds(), initialBounds, name + ' moved the plots')
    if (name === 'Examples') {
      assert.equal(await page.locator('.examples section').count(), 2)
      assert.equal(await page.locator('.examples button').count(), 12)
      assert.equal(await page.locator('.examples button svg').count(), 0)
      assert.equal(await page.locator('.examples button[title][aria-description]').count(), 12)
      assert.equal(await page.locator('.examples').getByText('Animations').count(), 0)
      const space = (n) => 'ℝ' + '¹²³'[n - 1]
      assert.deepEqual(
        await page.locator('.examples button').allTextContents(),
        exampleGroups.flatMap((group) =>
          group.entries.map(
            ({ label, item }) => label + space(item.a[0].length) + ' → ' + space(item.a.length),
          ),
        ),
      )
    }
    if (name === 'View') {
      assert.equal(await page.locator('.views button[aria-current]').count(), 2)
      assert.deepEqual(await page.locator('.plot-switch button').allInnerTexts(), [
        'Separate',
        'Overlay',
      ])
      assert.equal(await page.locator('.focus-list button small').count(), 4)
      assert.equal(await page.locator('.views .focus-list .perspective').count(), 4)
      assert.equal(await page.locator('.views button[aria-pressed]').count(), 2)
      assert.equal(await page.locator('.space-styles').count(), 0)
    }
    await snap('desktop-' + name.split(' ')[0])
    if (name === 'Matrix') await page.keyboard.press('Escape')
    else await page.mouse.click(100, 440)
    assert.equal(await button(name).getAttribute('aria-expanded'), 'false')
    assert.deepEqual(await plotBounds(), initialBounds)
  }
  await button('Matrix').click()
  const tip = page.locator('.pane:last-child .grab-tip').first()
  const handle = await tip.boundingBox()
  const entries = () =>
    page.locator('.editor input').evaluateAll((inputs) => inputs.map((el) => el.value))
  const beforeDrag = await entries()
  await tip.hover()
  await page.mouse.down()
  await page.mouse.move(handle.x + handle.width / 2 + 38, handle.y + handle.height / 2 - 25, {
    steps: 6,
  })
  await page.mouse.up()
  assert.notDeepEqual(await entries(), beforeDrag, 'drag updates the floating editor')
  assert.equal(await button('Matrix').getAttribute('aria-expanded'), 'true')
  assert.deepEqual(await plotBounds(), initialBounds)
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await dragDivider(0, (await page.locator('.split').boundingBox()).height / 10)
  const movedRatio = await divider.getAttribute('aria-valuenow')
  assert.equal(movedRatio, '60')
  await button('Share').click()
  await page.getByText('Link copied', { exact: true }).waitFor()
  const sharedSplit = await page.evaluate(() => window.copied)
  await page.goto(sharedSplit)
  await page.locator('.divider[aria-valuenow="60"]').waitFor()
  await divider.dblclick()
  assert.equal(await divider.getAttribute('aria-valuenow'), '50')
  await page.goto(url + '?utm_source=hn')
  await page.setViewportSize({ width: 390, height: 844 })
  await button('Matrix').click()
  await page.locator('.editor').waitFor()
  await snap('matrix')
  await button('Examples').click()
  await button(/^A plane in 3D/).click()
  await button('Expand columns').click()
  await page.keyboard.press('Escape')
  const poly = page.locator('svg.plot g.context[mask] polygon')
  await poly.waitFor()
  await page.mouse.move(110, 280)
  await page.mouse.down()
  await page.mouse.move(172, 318, { steps: 5 })
  await page.mouse.up()
  await button('Share').click()
  await page.getByText('Link copied', { exact: true }).waitFor()
  const hashURL = await page.evaluate(() => window.copied)
  assert.ok(hashURL.startsWith(url + '#v1='))
  assert.deepEqual(await page.evaluate(() => window.metrics), ['playground:interact', 'playground:copy'])
  const expected = await poly.getAttribute('points')
  await page.goto(url + '?reload=1' + new URL(hashURL).hash)
  // The initial two plots both have grids until the shared view is restored.
  await page.waitForFunction(
    (points) =>
      document.querySelectorAll('svg.plot').length === 1 &&
      document.querySelector('svg.plot g.context[mask] polygon')?.getAttribute('points') === points,
    expected,
  )
  assert.equal(await page.locator('svg.plot').count(), 1)
  assert.ok((await page.locator('.arrow').count()) > 0)
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('Permission denied'))
  })
  await button('Share').click()
  assert.equal(await page.locator('.share-manual input').inputValue(), hashURL)
  await page.keyboard.press('Escape')
  await button('Enter fullscreen').click()
  await page.locator('[data-fullscreen=true] .drawer-bar').waitFor()
  assert.equal(await page.locator('.lab-credit').count(), 0)
  await page.keyboard.press('c')
  assert.equal(await page.locator('.lab-credit a').count(), 3)
  await button('Share').waitFor()
  await button('Exit fullscreen').click()
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  phone.setDefaultTimeout(5000)
  phone.on('pageerror', (e) => errors.push(e.message))
  await phone.goto(url)
  const tap = (name) => phone.getByRole('button', { name, exact: true }).tap()
  await phone.locator('.drag-hint').waitFor()
  assert.equal(await phone.locator('.drag-hint i').textContent(), 'r₃')
  await phone.evaluate(() => document.fonts.ready)
  await phone.waitForFunction(() => {
    const hint = document.querySelector('.drag-hint')?.getBoundingClientRect()
    const labels = [...document.querySelectorAll('.axis-label')]
    return hint && labels.length && labels.every((e) => e.getBoundingClientRect().top >= hint.bottom)
  })
  if (dir) await phone.screenshot({ path: dir + '/phone.png', animations: 'disabled' })
  await tap('Matrix')
  await phone.locator('.editor input').first().waitFor()
  assert.equal(await phone.locator('.drag-hint').count(), 0)
  assert.equal(await phone.locator('.mapping-size').innerText(), 'ℝ³ → ℝ³')
  assert.equal(await phone.locator('.rank').innerText(), 'Rank 2')
  await tap('Remove row')
  assert.equal(await phone.locator('.mapping-size').innerText(), 'ℝ³ → ℝ²')
  await tap('Add row')
  assert.equal(await phone.locator('.mapping-size').innerText(), 'ℝ³ → ℝ³')
  assert.equal(await phone.locator('.rank').innerText(), 'Rank 2')
  assert.equal(await phone.locator('.editor .A input').count(), 9)
  await tap('View')
  await tap('Dot products')
  await tap('Matrix')
  assert.equal(await phone.locator('.editor .x input').count(), 3)
  assert.ok(await phone.locator('.editor').evaluate((el) => el.scrollWidth <= el.clientWidth))
  for (const input of await phone.locator('.equation input').all()) {
    await input.fill('-0.93671')
    await input.blur()
  }
  assert.equal(await phone.locator('.rank').innerText(), 'Rank 1')
  assert.ok(await phone.locator('.editor').evaluate((el) => el.scrollWidth <= el.clientWidth))
  for (const [width, height] of [
    [568, 320],
    [844, 390],
    [390, 844],
  ]) {
    await phone.setViewportSize({ width, height })
    const editor = phone.locator('.editor')
    await phone.waitForFunction(() => {
      const el = document.querySelector('.editor')
      return el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight
    })
    // Wait for ResizeObserver to update the divider after orientation changes.
    await phone.locator(width === 568 ? '.divider.fixed' : '.divider[role="separator"]').waitFor()
    await tap('Matrix')
    assert.equal(await phone.locator('.legend').count(), 0, 'Dot products stay in Matrix')
    await tap('Matrix')
    await editor.waitFor()
  }
  await tap('Matrix')
  await tap('Enter fullscreen')
  await phone.locator('[data-sleep=true]').waitFor({ state: 'attached' })
  await phone.touchscreen.tap(22, 140)
  await tap('Exit fullscreen')
  await phone.getByRole('button', { name: 'Share' }).waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Verified',
    sizes.length,
    'layouts, share and restore, manual copy, counters and fullscreen.',
  )
} finally {
  await browser.close()
}
