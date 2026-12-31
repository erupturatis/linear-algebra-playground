import { capture } from '../recording/studio-render.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { makeStage } from '../recording/studio-input.mjs'
import { planTimeline } from '../recording/studio-plan.mjs'
import { msAt } from '../recording/studio-clock.mjs'
import { frameState } from '../src/lessons.ts'
import { shareHash } from '../src/share.ts'

const url = process.env.URL || 'http://127.0.0.1:5173/'
const frame = {
  example: 'Identity',
  a: [
    [2, -1],
    [2, -1],
  ],
  x: [1, 2],
  range: 4,
  mode: 'matrix',
}
const actions = [
  [0, 'cut', 0, frame],
  [0.15, 'click', 0.3, 'Matrix'],
  [0.6, 'click', 0.3, 'Add row'],
  [2.5, 'scrub', 0.65, 'A 3, 2', 1],
  [4, 'click', 0.4, 'Add column'],
  [6, 'click', 0.3, 'Matrix'],
  [6.6, 'axis', 0.95, 'c₃', 1, 'y'],
  [8.3, 'expect', 0, 3],
  [8.4, 'axis', 1, 'c₃', 0, 'y'],
  [10.5, 'expect', 0, 2],
]
const plan = planTimeline({
  tracks: [
    {
      id: 'v1',
      kind: 'video',
      clips: [{ id: 'test', start: 0, dur: 11, performance: { span: 11, actions } }],
    },
  ],
})
const browser = await chromium.launch({ channel: 'chrome' })
const read = (page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('svg.plot'), (el) => ({
      rank: +el.dataset.rank,
      progress: Number(el.dataset.progress ?? 1),
      lift: +el.dataset.lift,
      context: Number(getComputedStyle(el.querySelector('g.context[mask]')).opacity),
      cam: JSON.parse(el.dataset.camera ?? 'null'),
      tips: Array.from(el.querySelectorAll('.grab-tip'), (p) => [
        p.cx.baseVal.value,
        p.cy.baseVal.value,
      ]),
      size: el.getBoundingClientRect().width,
      boxes: el.querySelectorAll('.vector-span-box polygon').length,
    })),
  )
try {
  // Independent reference: open the public URL and press the controls without
  // installing a recorder, reading an action sheet or using a development hook.
  const ref = await browser.newPage({
    viewport: { width: 1440, height: 810 },
    reducedMotion: 'no-preference',
  })
  const start = Date.UTC(2026, 0, 1)
  await ref.clock.install({ time: start })
  await ref.clock.pauseAt(start + 60000)
  await ref.goto(url + shareHash(frameState(frame)))
  await ref.waitForSelector('svg.plot', { state: 'attached' })
  await ref.evaluate(() => document.fonts.ready)
  await ref.clock.runFor(500 + 450)
  await ref.locator('.editor-toggle').dispatchEvent('click')
  await ref.clock.runFor(450)
  await ref.getByRole('button', { name: 'Add row' }).dispatchEvent('click')
  const reference = new Map()
  let prev = 900
  for (const dt of [0, 22, 44, 66, 88]) {
    const target = msAt(54 + dt)
    await ref.clock.runFor(target - prev)
    prev = target
    reference.set(54 + dt, (await read(ref))[1])
  }
  assert.ok(reference.get(98).cam.angle > 0.22 && reference.get(98).cam.angle < 0.27)
  assert.equal(reference.get(142).cam.angle, 0.48)
  const results = []
  for (const dpr of [1, 3840 / 1440]) {
    const { page, sample, pointer } = await makeStage(browser, url, dpr)
    assert.equal(await page.evaluate(() => performance.now() % 16), 500 % 16)
    const trace = []
    const cdp = await page.context().newCDPSession(page)
    for (let i = 0; i < plan.ticks; i++) {
      await sample(i, plan.events)
      if (i % 2) continue
      const geometry = await read(page)
      if (reference.has(i)) {
        const live = reference.get(i)
        assert.ok(Math.abs(geometry[1].cam.angle - live.cam.angle) < 0.012, 'live camera at ' + i)
        assert.ok(Math.abs(geometry[1].lift - live.lift) < 0.04, 'live grid fade at ' + i)
        if (i === 76 || i === 98) {
          assert.ok(
            Math.abs(geometry[1].context - geometry[1].lift) < 0.02,
            'rendered grid must follow the fade throughout the lift: ' + JSON.stringify(geometry[1]),
          )
        }
        // Real screenshot overhead must not advance any animation.
        await capture(cdp, dpr > 1)
        assert.deepEqual(await read(page), geometry)
      }
      trace.push(geometry)
    }
    assert.equal(pointer.down, false)
    assert.equal(trace.at(-1)[1].rank, 2)
    assert.ok(trace.some((g) => g[1].rank === 3 && g[1].progress > 0.25 && g[1].progress < 0.75))
    results.push(trace)
    await page.close()
  }
  for (const [i, plots] of results[0].entries()) {
    for (const [j, g] of plots.entries()) {
      const other = results[1][i][j]
      assert.equal(other.rank, g.rank, 'rank at ' + i)
      assert.ok(Math.abs(other.progress - g.progress) < 0.04, 'motion at ' + i)
      assert.equal(other.tips.length, g.tips.length)
      for (const [k, p] of g.tips.entries())
        assert.ok(
          Math.hypot(p[0] - other.tips[k][0], p[1] - other.tips[k][1]) < 1,
          'tip at ' + i + ': ' + JSON.stringify({ g, other }),
        )
    }
  }
  console.log(
    'Passed live camera checkpoints, rank changes, 330 paired frames and release at both capture scales',
  )

  const circle = await makeStage(browser, url)
  const spin = planTimeline({
    tracks: [
      {
        id: 'v1',
        kind: 'video',
        clips: [
          {
            id: 'circle',
            start: 0,
            dur: 5,
            performance: {
              span: 5,
              actions: [
                [
                  0,
                  'cut',
                  0,
                  {
                    ...frame,
                    a: [
                      [2, -1],
                      [2, 1],
                    ],
                    mode: 'transform',
                    trace: true,
                    plot: 'Columns',
                  },
                ],
                [0.1, 'click', 0.2, 'More controls'],
                [0.4, 'click', 0.2, 'Animate circle'],
                [0.7, 'click', 0.2, 'Restore both panels'],
                [2, 'arc', 0.85, 'x', -1],
                [3.3, 'click', 0.2, 'View'],
                [3.55, 'click', 0.3, 'Linear combination'],
              ],
            },
          },
        ],
      },
    ],
  })
  let last, initialScale
  const x = () => circle.page.locator('[data-target="x"]').first().getAttribute('data-vector')
  for (let i = 0; i < spin.ticks; i++) {
    await circle.sample(i, spin.events)
    const ellipse = circle.page.locator('svg.plot[data-side="1"]')
    if (i === 53) initialScale = Number(await ellipse.getAttribute('data-scale'))
    if (i === 54) {
      const scale = Number(await ellipse.getAttribute('data-scale'))
      assert.ok(Math.abs(scale - initialScale) < 0.01, 'keep the ellipse scale on the split frame')
    }
    if (i >= 54 && i < 61) {
      // The first split frame used to crop the still full-width ellipse.
      const offset = await circle.page.locator('svg.plot[data-side="1"]').evaluate((svg) => {
        const pts = svg.querySelector('.circle-trace polyline').points
        return Math.abs(pts[0].x + pts[(pts.length - 1) / 2].x - svg.getBoundingClientRect().width)
      })
      assert.ok(offset < 1, 'center the ellipse on the first frame of the reveal: ' + offset)
    }
    if (i === 80) {
      const offset = await circle.page
        .locator('.pane')
        .first()
        .evaluate((el) => el.getBoundingClientRect().left)
      assert.ok(offset < -200 && offset > -520, 'pane in mid-slide')
    }
    if (i === 110 || i === 171) last = await x()
    if (i === 120) assert.notEqual(await x(), last)
    if (i === 194) assert.equal(await x(), last, 'input should stay where released')
    if (i === 243) {
      const effect = () =>
        circle.page.evaluate(
          () => document.getAnimations().find((a) => a.animationName === 'matrix-add')?.currentTime,
        )
      const before = await effect()
      assert.ok(before > 150 && before < 240, 'weighted arrow time ' + before)
      await circle.page.waitForTimeout(100)
      assert.equal(await effect(), before, 'CSS advanced while paused')
    }
  }
  console.log('Passed pane reveal, circle catch, release and CSS timing')
} finally {
  await browser.close()
}
