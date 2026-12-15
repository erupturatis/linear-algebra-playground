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
if (!['demo', 'basis'].includes(take)) throw Error('Choose demo or basis')
const basis = take === 'basis'
if (basis && example !== 'A plane in 3D') throw Error('The basis take uses A plane in 3D')
const duration = basis ? basisDuration : demoDuration
const timeline = basis ? basisRecording : (t) => recording(t, example)
if (!['hd', 'uhd'].includes(quality)) throw Error('Choose hd or uhd')
const targets = Object.entries(formats).filter(([key]) => format === 'all' || key === format)
if (!targets.length) throw Error('Choose phone, square, desktop or all')
const times = still?.split(',').map(Number)
if (times?.some((t) => !Number.isFinite(t) || t < 0 || t > duration)) throw Error('Invalid timestamp')
const dir = resolve(output)
await mkdir(dir, { recursive: true })
timeline(0)
const url = 'http://127.0.0.1:4397/work/linear-algebra/'
const browser = await chromium.launch()
const scratch = await mkdtemp(resolve(dir, '.render-'))
async function render([name, [width, height, baseScale]]) {
  // Increase the SVG rasterization resolution while keeping the responsive layout.
  const scale = baseScale * (quality === 'uhd' ? 2 : 1)
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
    reducedMotion: 'reduce',
  })
  let error
  page.on('pageerror', (e) => (error = e))
  await page.addInitScript(() => {
    window.playgroundRecorder = {}
  })
  if (basis) {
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
  await page.goto(url)
  // Astro's local developer toolbar sits outside the website.
  await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important }' })
  await page.waitForFunction(() => typeof window.playgroundRecorder.seek === 'function', null, {
    timeout: 10000,
  })
  if (basis) {
    // Use the site's fullscreen control and its existing matrix-add keyframes.
    await page.evaluate(() => document.querySelector('[aria-label="Enter fullscreen"]').click())
    await page.waitForSelector('.controls-drawer[data-fullscreen="true"]', { state: 'attached' })
    await page.addStyleTag({
      content: `
      #matrix-playground { background: var(--deep); }
      #matrix-playground .plot .arrow {
        animation: matrix-add 1s linear var(--offset) both paused !important;
        opacity: var(--alpha) !important;
      }
    `,
    })
  }
  const seek = (t) =>
    page.evaluate((frame) => {
      window.playgroundRecorder.seek(frame)
      if (frame.draw) {
        const arrows = document.querySelectorAll('.plot .arrow')
        const labels = document.querySelectorAll('.plot .vector-text')
        if (arrows.length !== frame.draw.length || labels.length !== 3)
          throw Error('Expected two columns, two basis steps and the resultant')
        arrows.forEach((arrow, i) => {
          const progress = frame.draw[i]
          arrow.style.setProperty('--offset', -progress + 's')
          const rest = Number(arrow.getAttribute('opacity'))
          const emphasis = i < 2 ? 1 - frame.draw[2] : 0
          arrow.style.setProperty(
            '--alpha',
            String((rest + (1 - rest) * emphasis) * Math.sqrt(progress)),
          )
        })
        labels.forEach((label, i) => {
          const progress = frame.draw[i === 2 ? 4 : i]
          const rest = Number(label.getAttribute('opacity'))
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
    }, timeline(t))
  await seek(0)
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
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
    (basis ? 'column-basis-3d' : example.toLowerCase().replace(/[^a-z0-9]+/g, '-')) +
    '-' +
    name +
    (quality === 'uhd' ? '-2160p' : '')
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
        String(fps),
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
        'fast',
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
      for (let i = 0; i < duration * fps; i++) {
        const png = await frame(i / fps)
        if (failed) throw failed
        if (!encoder.stdin.write(png)) await once(encoder.stdin, 'drain')
        if (i % 120 === 0) console.log(name, i, '/', duration * fps)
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
