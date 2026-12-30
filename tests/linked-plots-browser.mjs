// Run against the standalone demo, or set URL to the hosted playground.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { defaultPlot, subjects } from '../src/views.ts'
import { exampleGroups, examples } from '../src/presets.ts'
import { frameState } from '../src/lessons.ts'
import { readShare, shareHash } from '../src/share.ts'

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
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'doNotTrack', { value: '1' })
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (link) => (window.copied = link) },
      })
    })
    page.setDefaultTimeout(5000)
    await page.goto(url)
    const plots = page.locator('svg.plot')
    const rows = plots.first(),
      columns = plots.last()
    const label = (plot, text) => plot.locator('text.vector-text').filter({ hasText: text }).first()
    const press = async (target) => (touch ? target.tap() : target.click())
    const click = (name) => press(page.getByRole('button', { name, exact: true }))
    const share = async () => {
      await page.evaluate(() => (window.copied = null))
      await click('Share')
      await page.waitForFunction(() => !!window.copied)
      return new URL(await page.evaluate(() => window.copied)).hash
    }
    async function example(name) {
      await click('Examples')
      await press(page.locator('.examples button').filter({ hasText: name }).first())
      if (!touch) await page.keyboard.press('Escape')
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    }
    async function saved(name) {
      const { subject, a } = examples.find((e) => e.name === name)
      const state = frameState({ example: name, mode: subject, plot: defaultPlot(subject, a) })
      // Edits keep the last hash in the address bar. Reopening the exact
      // same link needs a reload since it doesn't fire hashchange.
      const target = url + shareHash(state)
      if (page.url() === target) await page.reload()
      else await page.goto(target)
      await rows.waitFor()
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      )
      assert.equal(readShare(await share()).example?.name, name)
    }
    const select = async (target) => {
      if (await target.locator('tspan').count()) target = target.locator('tspan').first()
      if (touch) await target.tap()
      else await target.hover()
    }
    await click('Examples')
    const visible = exampleGroups.flatMap((group) => group.entries)
    assert.equal(await page.locator('.examples button').count(), 12)
    await click('Examples')
    for (const { name, subject, a } of examples) {
      const entry = visible.find((e) => e.item.name === name)
      if (entry) await example(entry.label)
      else await saved(name)
      const joint = defaultPlot(subject, a) === 'Joint'
      assert.equal(await plots.count(), joint ? 1 : 2, name)
      await click('View')
      assert.equal(
        await page.locator('.focus-list [aria-current]').getAttribute('aria-label'),
        subjects[subject === 'circle' ? 'transform' : subject],
      )
      assert.equal(
        await page.locator('.plot-switch [aria-current]').innerText(),
        joint ? 'Overlay' : 'Separate',
      )
      assert.equal(
        await page.getByRole('button', { name: 'Overlay', exact: true }).isDisabled(),
        a.length !== a[0].length,
      )
      assert.equal(
        await page.getByRole('button', { name: 'Circle', exact: true }).isDisabled(),
        a[0].length !== 2,
      )
      if (subject === 'circle' || subject === 'transform') {
        assert.equal(
          await page.locator('.probe-switch [aria-pressed=true]').innerText(),
          subject === 'circle' ? 'Circle' : 'Vector',
        )
      }
      if (joint) {
        await click('Separate')
        await click('View')
      }
      await click('Dot products')
      await select(label(rows, 'r₁'))
      await columns.locator('.measurement').first().waitFor({ state: 'attached' })
      assert.equal(await label(columns, 'Ax').getAttribute('opacity'), '1', name)
      assert.equal(await columns.locator('.grab-tip').count(), 0)
      await click('Matrix')
      await select(page.getByRole('button', { name: 'Column 1', exact: true }))
      assert.equal(await label(columns, 'c₁').getAttribute('opacity'), '1', name)
      assert.equal(await rows.locator('.coordinate').count(), 0, name)
      await click('Matrix')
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
        await click('Matrix')
        await click(text === 'c₁' ? 'Column 1' : 'Column 2')
        await click('Matrix')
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
    // A mirror has two real eigenlines. Drag close to the negative one,
    // then verify the exact vector in the saved state, not just its pixels.
    await example('Reflection')
    assert.equal(await rows.locator('.eigen-line').count(), 2)
    const input = rows.locator('[data-target="x"] .grab-tip')
    const moveTip = async (target, dx, dy, shift = false) => {
      const box = await target.boundingBox()
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2
      if (touch) {
        const session = await page.context().newCDPSession(page)
        // Give Chrome a drag trajectory and a stationary release. An instant
        // swipe can consume the following Share tap while stopping a fling.
        const send = (type, fraction) =>
          session.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx * fraction, y: y + dy * fraction }],
          })
        await send('touchStart', 0)
        await send('touchMove', 0.5)
        await send('touchMove', 1)
        await page.waitForTimeout(150)
        await send('touchEnd')
        await page.locator('.handle').first().waitFor({ state: 'detached' })
        await session.detach()
      } else {
        if (shift) await page.keyboard.down('Shift')
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + dx, y + dy, { steps: 5 })
        await page.mouse.up()
        if (shift) await page.keyboard.up('Shift')
      }
    }
    // A nearby tip or a longer shaft must not steal a shorter vector's drag.
    for (const [name, id] of [
      ['Collapse to a line', 'r₁'],
      ['Collapse to a line', 'c₁'],
      ['Nearly singular', 'r₁'],
      ['Nearly singular', 'c₁'],
    ]) {
      await example(name)
      await click('View')
      await click('Separate')
      await click('View')
      await click('Subspaces')
      const original = readShare(await share())
      await moveTip(page.locator('[data-target="' + id + '"] .grab-tip'), 48, 24)
      const changed = readShare(await share())
      assert.notDeepEqual(changed.a, original.a, name + ' ' + id)
      changed.a.forEach((row, i) =>
        row.forEach((v, j) => {
          if (id.startsWith('r') ? i !== 0 : j !== 0) assert.equal(v, original.a[i][j], name + ' ' + id)
        }),
      )
    }
    await click('More controls')
    await click('Restore example')
    await page.locator('.drag-hint').waitFor()
    assert.equal(await rows.locator('.circle-image').count(), 1)
    assert.equal(await page.locator('.trace-end').count(), 0)
    await click('Matrix')
    const coefficient = page.getByLabel('A 2, 2', { exact: true })
    await coefficient.fill('1')
    await coefficient.blur()
    assert.equal(await page.locator('.notice').textContent(), 'Rank 2 → 1')
    assert.equal(await rows.locator('.trace-end').count(), 2)
    await click('More controls')
    await click('Undo')
    assert.equal(await page.locator('.trace-end').count(), 0)
    await click('Redo')
    assert.equal(await page.locator('.trace-end').count(), 2)
    await click('Restore example')
    assert.equal(await page.locator('.trace-end').count(), 0)
    await click('More controls')
    await click('Reset playground')
    assert.equal(readShare(await share()).example.name, 'Three dependent vectors')
    await example('Reflection')
    await page.waitForFunction(
      () => Number(document.querySelector('[data-target="x"] .grab-tip')?.getAttribute('cx')) > 50,
    )
    await input.waitFor()
    const plotBox = await rows.boundingBox(),
      tipBox = await input.boundingBox()
    const px = (tipBox.x + tipBox.width / 2 - plotBox.x - plotBox.width / 2) / 2
    await moveTip(input, -0.6 * px, 0.4 * px + 4)
    assert.equal(await page.locator('.eigen-readout').textContent(), 'Ax = −x')
    const mirror = readShare(await share())
    assert.ok(Math.abs(mirror.x[0] + mirror.x[1]) < 1e-10)
    if (!touch) {
      await moveTip(input, 16, 20, true)
      assert.equal(await page.locator('.eigen-readout').count(), 0)
    }
    const before = readShare(await share())
    await click('View')
    await click('Circle')
    const after = readShare(await share())
    assert.deepEqual(after.a, before.a)
    assert.deepEqual(after.x, before.x)
    assert.deepEqual(after.cams, before.cams)
    assert.equal(after.plot, 'Joint')
    assert.equal(await plots.count(), 1)
    assert.equal(await page.locator('.circle-image').count(), 0)
    assert.equal(await page.locator('.circle-trace').count(), 1)
    assert.equal(await page.locator('.legend').innerText(), 'Coincident circles')
    assert.equal(await page.locator('.eigen-line,.projection,.addition').count(), 0)
    await moveTip(input, -44, -57)
    const dragCircle = readShare(await share())
    assert.notDeepEqual(dragCircle.x, before.x)
    assert.ok(Math.abs(Math.hypot(...dragCircle.x) - Math.hypot(...before.x)) < 1e-9)
    await click('View')
    await click('Separate')
    assert.equal(await plots.count(), 2)
    await click('View')
    await click('Overlay')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.circle-image').count(), 0)
    assert.equal(await page.locator('.circle-trace').count(), 1)
    assert.equal(await page.locator('.legend').innerText(), 'Coincident circles')
    await click('View')
    const menuHeight = (await page.locator('.views').boundingBox()).height
    await click('Dot products')
    await click('View')
    assert.equal((await page.locator('.views').boundingBox()).height, menuHeight)
    await click('Transformation')
    assert.equal(await page.locator('.views').count(), 0)
    assert.equal(await page.locator('.circle-trace').count(), 1)
    await click('View')
    await click('Vector')
    assert.equal(await page.locator('.circle-image,.circle-trace').count(), 0)
    await example('Rotation')
    assert.equal(await rows.locator('.eigen-line').count(), 0)
    // Move a column on a shared canvas. Only the corresponding matrix column changes.
    assert.equal(await rows.locator('.grab-tip').count(), 1)
    await click('Matrix')
    await click('Column 1')
    await click('Matrix')
    await moveTip(rows.locator('[data-target="c₁"] .grab-tip'), 48, 18)
    const edited = readShare(await share())
    assert.deepEqual(
      edited.a.map((row) => row[1]),
      [-1, 0],
    )
    assert.notEqual(edited.a[0][0], 0)

    // A perspective never replaces the diagram, including expanded panels.
    await example('Reflection')
    await click('View')
    await click('Separate')
    await click('Expand columns')
    await click('View')
    await click('Dot products')
    assert.equal(readShare(await share()).plot, 'Columns')
    await click('Restore both panels')
    await click('View')
    await click('Transformation')
    assert.equal(readShare(await share()).plot, 'Both')
    await click('Expand rows')
    await click('View')
    await click('Linear combination')
    assert.equal(readShare(await share()).plot, 'Rows')
    await click('Restore both panels')
    assert.equal(await plots.count(), 2)
    await example('Reflection')
    const initial = readShare(await share())
    for (const name of ['Dot products', 'Linear combination', 'Subspaces', 'Transformation']) {
      await click('View')
      await click(name)
      const current = readShare(await share())
      assert.equal(current.plot, 'Joint', name)
      assert.deepEqual(current.a, initial.a)
      assert.deepEqual(current.x, initial.x)
      assert.deepEqual(current.cams, initial.cams)
    }
    await click('Matrix')
    await click('Add row')
    assert.equal(await plots.count(), 2)
    await click('View')
    assert.match(await page.locator('.layout-help').innerText(), /square matrix/)
    await click('Transformation')
    assert.equal(readShare(await share()).plot, 'Both')

    await saved('120° about the diagonal')
    await click('View')
    await click('Separate')
    await click('View')
    await click('Dot products')
    await click('Matrix')
    const cell = page.getByLabel('A 1, 1', { exact: true })
    await press(cell)
    if (!touch) await page.mouse.move(2, 2)
    await page.keyboard.press('ArrowUp')
    assert.equal(await label(rows, 'r₁').getAttribute('opacity'), '1')
    assert.equal(await label(columns, 'c₁').getAttribute('opacity'), '1')
    assert.equal(await columns.locator('.measurement').count(), 1)
    await cell.fill('1e9')
    await cell.press('ArrowUp')
    await cell.blur()
    assert.equal(readShare(await share()).a[0][0], 1e9)

    await example('Stretch and squeeze')
    assert.equal(await plots.count(), 1)
    await click('View')
    await click('Separate')
    assert.equal(await plots.count(), 2)
    const checkTrace = async () => {
      const traces = page.locator('.circle-trace')
      assert.equal(await traces.count(), 2)
      for (const trace of await traces.all()) {
        assert.ok(
          await trace.evaluate((node) => {
            const { x, y, width, height } = node.getBBox()
            const svg = node.ownerSVGElement
            return x >= 0 && y >= 0 && x + width <= svg.clientWidth && y + height <= svg.clientHeight
          }),
          'entire traced curve fits inside its plot',
        )
      }
    }
    await checkTrace()
    await click('Matrix')
    await page.getByLabel('x 2', { exact: true }).fill('4')
    await click('Matrix')
    await click('Fit plots')
    await checkTrace()
    await example('Rotation')
    await click('View')
    await click('Separate')
    await click('View')
    await click('Circle')
    await checkTrace()
    await click('Matrix')
    await click('Add row')
    await checkTrace()
    await click('Remove row')
    await checkTrace()
    await click('Add column')
    assert.equal(await page.locator('.circle-trace').count(), 0)

    await example('Dependent vectors')
    assert.equal(await plots.count(), 2)
    await click('Matrix')
    const entry = page.getByLabel('A 3, 1', { exact: true })
    assert.ok((await rows.locator('.grab-tip').count()) > 0)
    await entry.press('ArrowUp')
    assert.equal(await rows.locator('.vector-span-box').count(), 1)
    await entry.press('ArrowDown')
    assert.ok(await rows.locator('.grab-tip').count(), 'returning to rank two keeps vectors editable')

    // Shear has a shared generator r₁ = c₂ and a shared first step.
    await example('Shear')
    assert.equal(await rows.locator('.circle-image,.circle-trace').count(), 2)
    await click('View')
    await click('Linear combination')
    assert.equal(await page.locator('.legend').count(), 0)
    assert.equal(await rows.locator('.addition').count(), 4)
    assert.equal(await rows.locator('.resultant').count(), 2)
    assert.ok((await rows.locator('.vector-text').allTextContents()).includes('c₂'))
    await click('Matrix')
    await select(page.getByRole('button', { name: 'Column 1', exact: true }))
    assert.equal(await rows.locator('.addition[data-term="0"][opacity="1"]').count(), 2)
    assert.equal(await page.locator('.editor .x input.active').inputValue(), '−1')
    assert.deepEqual(await page.locator('.editor .b .result').allTextContents(), ['1', '2'])
    await click('Matrix')
    await click('View')
    await click('Dot products')
    assert.ok((await rows.locator('.vector-text').allTextContents()).includes('r₁'))
    await click('Matrix')
    await select(page.getByRole('button', { name: 'Row 2', exact: true }))
    assert.equal(await rows.locator('.axis-label.matched').textContent(), 'y')
    assert.equal(await rows.locator('.measurement').count(), 1)
    assert.equal(await page.locator('.editor .b .result.active').textContent(), '2')
    assert.equal(await page.locator('.legend').count(), 0)
    await click('Matrix')

    // On shared axes the input and result have priority. The editor still
    // exposes each generator and its space with a mouse or a tap.
    await example('Dependent vectors')
    await click('View')
    await click('Overlay')
    const names = async () => rows.locator('.vector-text').allTextContents()
    assert.equal((await names()).length, 6)
    assert.equal(await rows.locator('.null-layer').count(), 2)
    assert.match(await page.locator('.legend').innerText(), /Left null space/)
    for (const [view, visible, hidden] of [
      ['Dot products', 'r₁', 'c₁'],
      ['Linear combination', 'c₁', 'r₁'],
    ]) {
      await click('View')
      await click(view)
      assert.ok((await names()).includes(visible), view)
      assert.ok(!(await names()).includes(hidden), view)
    }
    await click('View')
    await click('Transformation')
    assert.deepEqual((await names()).sort(), ['Ax', 'x'])
    const surfaces = rows.locator('.space-layer:has(polygon)')
    const contrast = () =>
      surfaces.evaluateAll((nodes) => nodes.map((n) => Number(n.getAttribute('opacity'))))
    const resting = await contrast()
    assert.equal(resting.length, 1)
    assert.ok(resting[0] > 0.65)
    assert.equal(await rows.locator('.grab-tip').count(), 1)
    assert.equal(await rows.locator('.null-layer').count(), 1)
    assert.doesNotMatch(await page.locator('.legend').innerText(), /Left null|Row space/)
    await click('Matrix')
    await select(page.getByRole('button', { name: 'Row 1', exact: true }))
    assert.equal(await label(rows, 'r₁').getAttribute('opacity'), '1')
    assert.deepEqual(await contrast(), resting)
    await select(page.getByRole('button', { name: 'Column 1', exact: true }))
    assert.equal(await label(rows, 'c₁').getAttribute('opacity'), '1')
    assert.deepEqual(await contrast(), resting)
    await click('Matrix')
    await example('Project onto a plane')
    const hash = await share()
    assert.equal(readShare(hash).plot, 'Joint')
    await saved('Identity')
    await page.goto(url + hash)
    await columns.locator('g.projection').waitFor({ state: 'attached' })
    assert.equal(await plots.count(), 1)
    assert.equal(await columns.locator('[data-target="x"] .grab-tip').count(), 1)
    await click('Matrix')
    await cell.press('ArrowUp')
    assert.equal(await columns.locator('g.projection').count(), 0)
    assert.equal(await columns.locator('[data-target="x"] .grab-tip').count(), 1)
    assert.equal(await rows.locator('.space-layer polygon').count(), 0)
    await cell.fill('5/6')
    await cell.blur()
    assert.equal(await cell.inputValue(), '5/6')
    assert.equal(await rows.locator('.space-layer polygon').count(), 1)
    assert.equal(await rows.locator('g.projection').count(), 1)
    const manual = readShare(await share())
    assert.equal(manual.example, null)
    assert.deepEqual(manual.a, readShare(hash).a)
    await click('View')
    await click('Separate')
    assert.equal(await rows.locator('.space-line').count(), 1)
    assert.equal(await rows.locator('.space-layer polygon').count(), 0)
    assert.equal(await columns.locator('.space-layer polygon').count(), 1)
    assert.equal(await columns.locator('.space-line').count(), 0)
    assert.equal(await page.locator('g.projection').count(), 0)
    assert.deepEqual(errors, [])
    console.log(touch ? 'Touch' : 'Desktop', 'passed presets, editor, trace, rank and shared projection')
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
  await click(/^Rotation/)
  await click('View')
  await click('Separate')
  await click('View')
  await click('Linear combination')
  await click('Expand rows')
  await click('Restore both panels')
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
  await click('Expand columns')
  await click('Restore both panels')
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
