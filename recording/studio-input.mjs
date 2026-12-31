import { frameState } from '../src/lessons.ts'
import { shareHash, readShare } from '../src/share.ts'
import { projection3D, radiansPerPixel } from '../src/projection.ts'
import { add, sub, scale, norm, foot, cellStep, cellStepPixels } from '../src/math.ts'
import { installClock, frameClock } from './studio-clock.mjs'

const ease = (t) => t * t * t * (10 + t * (6 * t - 15))
const mix = (a, b, u) => add(a, scale(sub(b, a), u))

// Only curve the free flight. Keep a held pointer on its actual constraint.
function approachPoint(start, end, t) {
  const [dx, dy] = sub(end, start)
  const d = Math.hypot(dx, dy)
  const u = t * t * (3 - 2 * t)
  const bend = Math.min(42, d * 0.075, Math.max(0, Math.min(start[1], end[1]) - 6)) * 4 * u * (1 - u)
  return d < 60 ? mix(start, end, u) : add(mix(start, end, u), [(bend * dy) / d, (-bend * dx) / d])
}

async function locate(page, name, axis) {
  return page.evaluate(
    ({ name, axis }) => {
      const button = [...document.querySelectorAll('#matrix-playground button')].find(
        (el) =>
          (el.getAttribute('aria-label') === name ||
            el.textContent.trim() === name ||
            (el.closest('.examples') && el.firstElementChild?.textContent === name)) &&
          el.getClientRects().length,
      )
      const el =
        document.querySelector('[data-target="' + name + '"] .grab-tip') ??
        button ??
        [...document.querySelectorAll('.editor input')].find((el) => el.ariaLabel === name) ??
        (/^Output [1-3]$/.test(name) && document.querySelector('[aria-label^="' + name + ',"]'))
      if (!el || el.disabled || !el.getClientRects().length)
        throw Error(
          'Unavailable control ' +
            name +
            ' ' +
            document.querySelector('#matrix-playground').innerText.slice(0, 250),
        )
      const box = el.getBoundingClientRect()
      let point = [box.x + box.width / 2, box.y + box.height / 2]
      const svg = el.closest('svg.plot')
      if (axis) {
        const path = svg.querySelector('.handle[data-axis="' + axis + '"] path:last-child')
        if (!path) throw Error('Missing ' + axis + ' handle on ' + name)
        const p = path
          .getPointAtLength(path.getTotalLength() * 0.48)
          .matrixTransform(path.getScreenCTM())
        point = [p.x, p.y]
      }
      const value = el.closest('[data-vector]')?.dataset.vector.split(',').map(Number)
      const data = svg?.dataset
      return {
        point,
        value,
        s: Number(data?.scale),
        size: Number(data?.size),
        camera: data?.camera && JSON.parse(data.camera),
        cell: el.value?.replace('−', '-'),
      }
    },
    { name, axis },
  )
}

async function cameraDrag(page, side, angle, tilt) {
  return page.evaluate(
    ({ side, angle, tilt, speed }) => {
      const svg = document.querySelector('svg.plot[data-side="' + side + '"]')
      const box = svg.getBoundingClientRect()
      const cam = JSON.parse(svg.dataset.camera)
      const delta = [(cam.angle - angle) / speed, (tilt - cam.tilt) / speed]
      for (const rx of [0.6, 0.4, 0.75, 0.25, 0.85, 0.15])
        for (const ry of [0.75, 0.3, 0.5]) {
          const p = [box.x + box.width * rx, box.y + box.height * ry]
          const node = document.elementFromPoint(...p)
          if (
            node?.closest('svg.plot') === svg &&
            !node.closest('[data-target],.handle,.vector-text') &&
            p[0] + delta[0] > 0 &&
            p[0] + delta[0] < innerWidth &&
            p[1] + delta[1] > 0 &&
            p[1] + delta[1] < innerHeight
          )
            return { point: p, delta }
        }
      throw Error('No clear background for camera move')
    },
    { side, angle, tilt, speed: radiansPerPixel },
  )
}

function destinations(info, op, args) {
  const [, dest, axis] = args
  if (op === 'camera') return [add(info.point, info.delta)]
  if (op === 'scrub') {
    const from = Number(info.cell)
    if (!Number.isFinite(from)) throw Error('Scrub requires decimal input')
    return [add(info.point, [(cellStepPixels * (dest - from)) / cellStep(false), 0])]
  }
  const { value, camera, s, size, point } = info
  const lens = camera && projection3D(camera, s, size)
  const project = lens?.project ?? ((v) => [v[0] * s, -v[1] * s])
  const shift = (v) => add(point, sub(project(v), project(value)))
  if (op === 'axis') {
    const v = value.slice()
    v['xyz'.indexOf(axis)] = dest
    return [shift(v)]
  }
  if (op === 'normal') {
    return [shift(add(value, dest)), shift(sub(value, dest))]
  }
  if (op === 'plane') return [shift(sub(value, foot(value, dest)))]
  if (op === 'arc') {
    const start = Math.atan2(value[1], value[0]),
      radius = norm(value)
    return (u) => shift([radius * Math.cos(start + dest * u), radius * Math.sin(start + dest * u)])
  }
  return dest.map(shift)
}

export async function makeStage(browser, url, scaleFactor = 1) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 810 },
    deviceScaleFactor: scaleFactor,
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  await installClock(page)
  // Register the existing development-only seek hook for continuous takes.
  await page.addInitScript(() => {
    window.playgroundRecorder = {}
  })
  await page.routeWebSocket('**/*', () => {})
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForSelector('svg.plot', { state: 'attached' })
  await page.evaluate(() => document.fonts.ready)
  // Playwright can advance performance.now() by a millisecond between
  // installing and pausing its clock. Start both captures on the same
  // phase of its 16 ms animation frame grid, even after a slow launch.
  const phase = await page.evaluate(() => performance.now() % 16)
  await page.clock.runFor(500 - phase)
  const clock = await frameClock(page)
  const pointer = { xy: [550, 660], visible: false, down: false }
  async function move(p) {
    if (!(p[0] >= 0 && p[1] >= 0 && p[0] < 1440 && p[1] < 810))
      throw Error('Pointer leaves viewport ' + p)
    pointer.xy = p
    await page.mouse.move(...p)
  }
  async function cut(frame) {
    const hash = shareHash(frameState({ example: 'Identity', ...frame }))
    if (!readShare(hash)) throw Error('Invalid editor snapshot')
    await move([2, 2])
    await page.evaluate(async (hash) => {
      if (location.hash === hash) {
        window.dispatchEvent(new HashChangeEvent('hashchange'))
        return
      }
      await new Promise((resolve) => {
        window.addEventListener('hashchange', () => resolve(), { once: true })
        location.hash = hash
      })
    }, hash)
    pointer.visible = false
  }

  let state
  async function perform(event, tick) {
    const { first, last, op, args } = event
    const [name, , axis] = args
    const span = last - first
    if (op === 'cut') return cut(name)
    if (op === 'keyframes') {
      const [base, keys, cameraEnd] = args
      const u = (tick - first) / span
      const i = keys.findIndex(([at], i) => i > 0 && at >= u)
      if (i < 1) throw Error('Matrix keyframes must cover the whole shot')
      const [t0, a0] = keys[i - 1],
        [t1, a1] = keys[i]
      const fraction = (u - t0) / (t1 - t0)
      // Land decisively on the coplanar key. Rank stays exact until contact.
      const progress = keys[i][2] === 'land' ? fraction * fraction * (2 - fraction) : ease(fraction)
      const a = a0.map((v, j) => mix(v, a1[j], progress))
      const cameras = base.cameras.map((cam, j) => ({
        ...cam,
        ...Object.fromEntries(
          Object.entries(cameraEnd[j] ?? {}).map(([k, end]) => [k, cam[k] + u * (end - cam[k])]),
        ),
      }))
      await page.evaluate((frame) => window.playgroundRecorder.seek(frame), {
        example: 'Identity',
        ...base,
        continuous: true,
        a,
        cameras,
      })
      return
    }
    if (op === 'move') {
      if (tick === first) state = { start: pointer.xy }
      return move(approachPoint(state.start, name, (tick - first) / span))
    }
    if (op === 'key') {
      if (!['c', 'Escape', 'Shift', 'Enter'].includes(name))
        throw Error('Unsupported playground shortcut')
      return page.keyboard.press(name)
    }
    if (op === 'cursor') {
      pointer.visible = !!name
      return
    }
    if (op === 'expect') {
      const rank = await page.locator('svg.plot').first().getAttribute('data-rank')
      if (Number(rank) !== name) throw Error('Expected rank ' + name + ', got ' + rank)
      return
    }
    if (!['click', 'hover', 'scrub', 'drag', 'axis', 'arc', 'normal', 'plane', 'camera'].includes(op))
      throw Error('Unknown action ' + op)
    const click = op === 'click',
      hover = op === 'hover'
    const handle = op === 'axis'
    const k = tick - first
    if (!k) {
      state = {
        start: pointer.xy,
        info: op === 'camera' ? await cameraDrag(page, ...args) : await locate(page, name),
      }
      const travel = norm(sub(state.info.point, state.start))
      const flight = Math.round(14 + 0.047 * travel)
      state.approach = hover
        ? span
        : click
          ? span - Math.min(10, Math.floor(span * 0.3))
          : Math.max(2, Math.min(Math.floor(span * 0.45), handle ? Math.max(37, flight) : flight))
    }
    const approach = state.approach
    if (k <= approach) {
      if (k === approach || (name === 'x' && !state.info.camera)) {
        if (op !== 'camera') state.info = await locate(page, name, handle ? axis : null)
      }
      if (handle && k === Math.floor(approach * 0.65)) {
        await move(state.info.point)
        state.start = pointer.xy
        state.info = await locate(page, name, axis)
      }
      const u = handle
        ? k < Math.floor(approach * 0.65)
          ? k / Math.floor(approach * 0.65)
          : (k - Math.floor(approach * 0.65)) / (approach - Math.floor(approach * 0.65))
        : k / approach
      await move(approachPoint(state.start, state.info.point, u))
      if (k < approach || hover) return
      if (!click) state.path = destinations(state.info, op, args)
      if ((op === 'drag' && axis === 'shift') || op === 'normal' || op === 'plane')
        await page.keyboard.down('Shift')
      await page.mouse.down()
      pointer.down = true
      return
    }
    if (!click) {
      const u = (k - approach) / (span - approach)
      if (typeof state.path === 'function') await move(state.path(ease(u)))
      else {
        const f = u * state.path.length,
          i = Math.min(Math.floor(f), state.path.length - 1)
        await move(mix(i ? state.path[i - 1] : state.info.point, state.path[i], ease(f - i)))
      }
    }
    if (tick === last) {
      await page.mouse.up()
      pointer.down = false
      if ((op === 'drag' && axis === 'shift') || op === 'normal' || op === 'plane')
        await page.keyboard.up('Shift')
      if (op === 'scrub' && Number((await locate(page, name)).cell) !== args[1])
        throw Error('Missed scrub ' + name)
      if (op === 'normal' || op === 'plane') {
        const after = (await locate(page, name)).value
        const before = state.info.value
        const delta = op === 'normal' ? args[1] : foot(before, args[1])
        if (norm(sub(after, sub(before, delta))) > 0.003)
          throw Error('Camera does not allow this projected drag')
      }
      if (handle) {
        const actual = (await locate(page, name)).value['xyz'.indexOf(axis)]
        if (Math.abs(actual - args[1]) > 0.03)
          throw Error('Missed handle on ' + name + ' reached ' + actual + ' expected ' + args[1])
      }
    }
  }

  let index = 0
  async function sample(tick, events) {
    await clock(tick, async () => {
      while (index < events.length && events[index].first <= tick) {
        const e = events[index]
        try {
          await perform(e, tick)
        } catch (err) {
          throw Error(
            e.id + ' at ' + (tick / 60).toFixed(3) + 's ' + e.op + ' ' + e.args[0] + ' ' + err.message,
            { cause: err },
          )
        }
        if (e.last > tick) break
        index++
      }
    })
    if (errors.length) throw errors[0]
  }
  return { page, sample, pointer }
}
