import { duration as rowDuration, actionDuration } from '../src/rowSpan.ts'
import { columnDrag, dragDuration, startHash } from './column-drag.mjs'
import { cycle, orbitFrame } from './orbit-image.ts'
import { orbits, planeDuration, planeFrame } from './plane.ts'
import { shot, lengths } from './launch.mjs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import {
  basisDuration,
  basisRecording,
  duration as demoDuration,
  formats,
  fps,
  recording,
} from './timeline.ts'

const {
  values: { format, still, output, example, quality, take },
} = parseArgs({
  options: {
    format: { type: 'string', default: 'all' },
    take: { type: 'string', default: 'demo' },
    quality: { type: 'string', default: 'uhd' },
    example: { type: 'string', default: 'A plane in 3D' },
    still: { type: 'string' },
    output: { type: 'string', default: 'media/renders' },
  },
})
const plane = Object.hasOwn(orbits, take)
const basis = take === 'basis'
const liveDrag = take === 'column-drag'
const rowLesson = take === 'row-span' || take === 'matrix-action'
const useHook = !liveDrag && !rowLesson
const fullscreen = take !== 'demo' && !rowLesson
const frameRate = Number(process.env.FILM_FPS || fps)
const widthOverride = Number(process.env.FILM_WIDTH || 0)
function selectTake() {
  if (rowLesson) return { duration: take === 'matrix-action' ? actionDuration : rowDuration, slug: take }
  if (liveDrag) return { duration: dragDuration, slug: take }
  if (take === 'orbit-image') return { duration: cycle, timeline: orbitFrame, slug: take }
  if (plane) return { duration: planeDuration, timeline: (t) => planeFrame(take, t), slug: take }
  if (basis) {
    if (example !== 'A plane in 3D') throw Error('The basis take uses A plane in 3D')
    return { duration: basisDuration, timeline: basisRecording, slug: 'column-basis-3d' }
  }
  if (take === 'demo') {
    return {
      duration: demoDuration,
      timeline: (t) => recording(t, example),
      slug: example.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    }
  }
  if (!Object.hasOwn(lengths, take)) throw Error('Unknown shot')
  return { duration: lengths[take], timeline: (t) => shot(take, t), slug: take }
}
const { duration, timeline, slug } = selectTake()
if (!['hd', 'uhd'].includes(quality)) throw Error('Choose hd or uhd')
const targets = Object.entries(formats).filter(([key]) => format === 'all' || key === format)
if (!targets.length) throw Error('Choose phone, square, desktop or all')
const times = still?.split(',').map(Number)
if (times?.some((t) => !Number.isFinite(t) || t < 0 || t > duration)) throw Error('Invalid timestamp')
const dir = resolve(output)
await mkdir(dir, { recursive: true })
timeline?.(0, 720, 720)
const url = 'http://127.0.0.1:4397/work/linear-algebra/'
const browser = await chromium.launch()
const scratch = await mkdtemp(resolve(dir, '.render-'))
async function render([name, [width, height, baseScale]]) {
  if (liveDrag && name === 'square') {
    width = height = 960
    baseScale = 1.125
  }
  // Increase the SVG rasterization resolution while keeping the responsive layout.
  const scale = widthOverride ? widthOverride / width : baseScale * (quality === 'uhd' ? 2 : 1)
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
    reducedMotion: 'reduce',
  })
  let error
  page.on('pageerror', (e) => (error = e))
  if (useHook)
    await page.addInitScript(() => {
      window.playgroundRecorder = {}
    })
  if (fullscreen) {
    // Keep the emulated phone / square / desktop viewport. Native fullscreen
    // switches headless Chromium to its own display size (usually 800×600).
    await page.route(url, async (route) => {
      const response = await route.fetch()
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'permissions-policy': 'fullscreen=()' },
      })
    })
  }
  await page.goto(url + (liveDrag ? startHash : rowLesson ? '#' + take : ''))
  // Astro's local developer toolbar sits outside the website.
  await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important }' })
  if (useHook)
    await page.waitForFunction(() => typeof window.playgroundRecorder.seek === 'function', null, {
      timeout: 10000,
    })
  if (fullscreen && !liveDrag) {
    // Use the site's fullscreen control and its existing matrix-add keyframes.
    await page.evaluate(() => document.querySelector('[aria-label="Enter fullscreen"]').click())
    await page.waitForSelector('.controls-drawer[data-fullscreen="true"]', { state: 'attached' })
    // For the orbit study, hide the annotations but preserve the same
    // plane, masks, grid and axes that appear during an interactive drag.
    await page.addStyleTag({
      content:
        plane || take === 'orbit-image'
          ? `
        #matrix-playground .controls-drawer {
          visibility: hidden !important;
        }
      `
          : `
      #matrix-playground .plot .arrow {
        animation: matrix-add 1s linear var(--offset) both paused !important;
        opacity: var(--alpha) !important;
      }
    `,
    })
  }
  // The actual SVG can reserve space for a legend even in fullscreen.
  let plotWidth = width,
    plotHeight = height
  const seekScene = (t) =>
    page.evaluate(
      (frame) => {
        window.playgroundRecorder.seek(frame)
        if (frame.ink) {
          const plot = document.querySelector('svg.plot')
          plot.querySelector('.orbit-ink')?.remove()
          const { center, tip, strokes, weight, alpha } = frame.ink
          const mint = '#78ffdc'
          const svg = (parent, name, attrs) => {
            const node = document.createElementNS('http://www.w3.org/2000/svg', name)
            for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
            parent.append(node)
            return node
          }
          const ink = svg(plot, 'g', {
            class: 'orbit-ink',
            opacity: alpha,
            fill: 'none',
            'stroke-linejoin': 'round',
          })
          const line = (points, width, opacity, stroke) =>
            svg(ink, 'polyline', {
              points: points.map((p) => p.join(',')).join(' '),
              stroke,
              opacity,
              'stroke-width': width * weight,
            })
          const dot = (p, r, fill, opacity = 1) =>
            svg(ink, 'circle', { cx: p[0], cy: p[1], r: r * weight, fill, opacity })
          line(strokes[0].points, 9, 0.09, mint)
          for (const s of strokes) line(s.points, s.width, s.opacity, mint)
          line([center, tip], 5, 0.32, '#071021')
          line([center, tip], 2.3, 1, '#f5faff')
          dot(center, 3.8, '#f5faff')
          dot(tip, 14, mint, 0.15)
          dot(tip, 8, mint, 0.46)
          dot(tip, 5, mint)
          dot(tip, 3, 'white')
          return
        }
        if (frame.trace) {
          document.querySelectorAll('svg.plot').forEach((plot, i) => {
            const w = plot.clientWidth,
              h = plot.clientHeight
            const s = (0.395 * Math.min(w, h)) / frame.range
            plot.querySelectorAll('.film-orbit').forEach((el) => el.remove())
            for (const [length, opacity, weight] of [
              [151, 0.45, 1.4],
              [40, 0.29, 2],
              [22, 0.45, 2.1],
              [9, 0.8, 2.3],
            ]) {
              const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
              path.setAttribute('class', 'film-orbit')
              path.setAttribute(
                'd',
                'M' +
                  frame.trace[i]
                    .slice(0, length)
                    .map(([x, y]) => [w / 2 + s * x, h / 2 - s * y].join(','))
                    .join('L'),
              )
              path.setAttribute('stroke', i ? '#91efd0' : '#91b3ff')
              path.setAttribute('stroke-width', String(weight))
              path.setAttribute('opacity', String(opacity))
              path.setAttribute('fill', 'none')
              plot.append(path)
            }
          })
        }
        if (frame.draw) {
          const arrows = document.querySelectorAll('.plot .arrow')
          const labels = document.querySelectorAll('.plot .vector-text')
          if (arrows.length !== frame.draw.length || labels.length !== 3)
            throw Error('Expected two columns, two basis steps and the resultant')
          arrows.forEach((arrow, i) => {
            const progress = frame.draw[i]
            arrow.style.setProperty('--offset', -progress + 's')
            const rest = Number(arrow.getAttribute('opacity')) * (i < 4 ? frame.support : 1)
            const emphasis = i < 2 ? 1 - frame.draw[2] : 0
            arrow.style.setProperty(
              '--alpha',
              String((rest + (1 - rest) * emphasis) * Math.sqrt(progress)),
            )
          })
          labels.forEach((label, i) => {
            const progress = frame.draw[i === 2 ? 4 : i]
            const rest = Number(label.getAttribute('opacity')) * (i < 2 ? frame.support : 1)
            const emphasis = i < 2 ? 1 - frame.draw[2] : 0
            label.style.opacity = String((rest + (1 - rest) * emphasis) * Math.max(0, progress * 4 - 3))
          })
          return
        }
        // Scrub the actual drawer and grid. The playground's own ResizeObservers
        // resize both plots and the same divider remains between the panes.
        const drawer = document.querySelector('#drawer-content')
        const editor = drawer.querySelector('.editor')
        const progress = frame.editorProgress ?? 1
        drawer.style.height =
          progress > 0 && progress < 1
            ? drawer.querySelector('.dock').offsetHeight - (1 - progress) * editor.offsetHeight + 'px'
            : ''
        const split = document.querySelector('#matrix-playground .split')
        const reveal = frame.firstPaneProgress ?? 1
        split.style.margin = ''
        split.style.clipPath = ''
        if (reveal > 0 && reveal < 1) {
          const vertical = split.dataset.stacked === 'true'
          const size = vertical ? split.clientHeight : split.clientWidth
          const inset = (1 - reveal) * size + 'px'
          if (vertical) split.style.marginTop = '-' + inset
          else split.style.marginLeft = '-' + inset
          split.style.clipPath = vertical ? 'inset(' + inset + ' 0 0)' : 'inset(0 0 0 ' + inset + ')'
        }
      },
      timeline(t, plotWidth, plotHeight),
    )
  const gesture = liveDrag && (await columnDrag(page))
  if (rowLesson) {
    await page.waitForSelector('.lesson-ui input')
    await page.keyboard.press('c')
    await page.waitForSelector('.row-lesson[data-clean="true"]')
  }
  async function seek(t) {
    if (rowLesson) {
      // Scrub the same time slider available to viewers in the playground.
      return page.evaluate(async (seconds) => {
        const input = document.querySelector('.lesson-ui input')
        input.valueAsNumber = seconds
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await new Promise((resolve) => requestAnimationFrame(resolve))
      }, t)
    }
    if (gesture) return gesture(t)
    if (!plane) return seekScene(t)
    await page.evaluate((frame) => window.playgroundRecorder.seek(frame), timeline(t))
  }
  await seek(0)
  await page.evaluate(async () => {
    await document.fonts.ready
    if (window.playgroundRecorder)
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  if (take === 'orbit-image') {
    const plot = await page.locator('svg.plot').boundingBox()
    plotWidth = plot.width
    plotHeight = plot.height
  }
  const size = await page.locator('#matrix-playground').boundingBox()
  if (!size || size.width !== width || size.height !== height)
    throw Error('The playground is not filling the capture viewport for ' + name)
  const session = await page.context().newCDPSession(page)
  async function frame(t) {
    await seek(t)
    if (error) throw error
    const { data } = await session.send('Page.captureScreenshot', {
      format: 'png',
      optimizeForSpeed: true,
      clip: { x: 0, y: 0, width, height, scale },
    })
    const png = Buffer.from(data, 'base64')
    // Check IHDR before giving the encoder a frame at an unintended scale.
    if (png.readUInt32BE(16) !== width * scale || png.readUInt32BE(20) !== height * scale)
      throw Error('Unexpected capture size for ' + name)
    return png
  }
  const base =
    slug + '-' + name + (widthOverride ? '-' + widthOverride + 'w' : quality === 'uhd' ? '-2160p' : '')
  if (times) {
    for (const t of times) await writeFile(resolve(dir, base + '-' + t + '.png'), await frame(t))
  } else {
    const file = base + '.mp4'
    const encoder = spawn(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-f',
        'image2pipe',
        '-framerate',
        String(frameRate),
        '-vcodec',
        'png',
        '-i',
        'pipe:0',
        '-an',
        '-vf',
        'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        '-c:v',
        'libx264',
        '-preset',
        process.env.FILM_FAST ? 'veryfast' : 'fast',
        ...(process.env.FILM_FAST ? ['-tune', 'zerolatency'] : []),
        '-crf',
        quality === 'uhd' ? '10' : '13',
        '-threads',
        '4',
        '-movflags',
        '+faststart',
        resolve(scratch, file),
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    )
    const done = new Promise((resolve) => encoder.once('close', resolve))
    let failed
    encoder.on('error', (e) => (failed = e))
    encoder.stdin.on('error', (e) => (failed ??= e))
    try {
      for (let i = 0; i < duration * frameRate; i++) {
        const png = await frame(i / frameRate)
        if (failed) throw failed
        if (!encoder.stdin.write(png)) await once(encoder.stdin, 'drain')
        if (i % 120 === 0) console.log(name, i, '/', duration * frameRate)
      }
    } finally {
      encoder.stdin.end()
      const code = await done
      if (code !== 0) throw failed ?? Error('FFmpeg failed')
    }
    await rename(resolve(scratch, file), resolve(dir, file))
    console.log(resolve(dir, file))
  }
  await page.close()
}
try {
  const results = await Promise.allSettled(targets.map(render))
  for (const result of results) if (result.status === 'rejected') throw result.reason
} finally {
  await browser.close()
  await rm(scratch, { recursive: true, force: true })
}
