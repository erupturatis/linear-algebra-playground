import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { rename, rm } from 'node:fs/promises'
import { makeStage } from './studio-input.mjs'
import { overlay } from './studio-overlay.mjs'
import { hz } from './studio-clock.mjs'

// A private dev server keeps the capture independent of the open editor.
// The same runner also works with a built app served on localhost.
export async function renderTimeline(
  plan,
  { output, audio, uhd = false, verify = false, url, unchanged = () => true },
) {
  const fps = uhd ? 60 : 30
  const tmp = output + '.' + process.pid + '.part'
  let server, browser, encoder
  try {
    if (!url) {
      server = await createServer({
        root: fileURLToPath(new URL('../', import.meta.url)),
        logLevel: 'error',
        server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, open: false },
      })
      await server.listen()
      url = server.resolvedUrls.local[0]
    }
    browser = await chromium.launch()
    const { page, sample, pointer } = await makeStage(browser, url, uhd ? 3840 / 1440 : 1)
    const decorate = await overlay(page, plan)
    const cdp = await page.context().newCDPSession(page)
    let done,
      stderr = '',
      failure
    if (!verify) {
      encoder = spawn(
        'ffmpeg',
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-f',
          'image2pipe',
          '-framerate',
          String(fps),
          '-vcodec',
          'png',
          '-i',
          '-',
          ...(audio
            ? [
                '-i',
                audio,
                '-af',
                'apad,atrim=duration=' + plan.ticks / hz,
                '-c:a',
                'aac',
                '-b:a',
                '192k',
              ]
            : []),
          '-vf',
          'scale=' + (uhd ? '3840:2160' : '960:540') + ':flags=lanczos',
          '-c:v',
          'libx264',
          '-preset',
          uhd ? 'slow' : 'fast',
          '-crf',
          uhd ? '14' : '20',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          '-f',
          'mp4',
          tmp,
        ],
        { stdio: ['pipe', 'ignore', 'pipe'] },
      )
      encoder.stderr.on('data', (d) => (stderr += d))
      encoder.stdin.on('error', (e) => (failure = e))
      done = once(encoder, 'close').catch((e) => {
        failure = e
        return [-1]
      })
    }
    for (let i = 0; i < plan.ticks; i++) {
      await sample(i, plan.events)
      if (i % 600 === 0) console.log('Replay', i / hz, 'of', plan.ticks / hz, 'seconds')
      if (i % (hz / fps)) continue
      await decorate(i, pointer)
      if (!verify) {
        if (failure || encoder.exitCode !== null) throw failure ?? Error(stderr)
        const bytes = await capture(cdp, uhd)
        if (!encoder.stdin.write(bytes)) await once(encoder.stdin, 'drain')
      }
    }
    await sample(plan.ticks, plan.events)
    if (pointer.down) throw Error('Gesture never released')
    if (!verify) {
      encoder.stdin.end()
      const [code] = await done
      if (code !== 0 || failure) throw failure ?? Error(stderr)
      if (!unchanged()) throw Error('Timeline changed during recording. Existing preview preserved.')
      await rename(tmp, output)
    }
    console.log(
      verify ? 'Checked all gestures' : output,
      (plan.ticks * fps) / hz,
      'frames at',
      fps,
      'fps',
    )
  } finally {
    if (encoder?.exitCode === null) encoder.kill()
    if (!verify) await rm(tmp, { force: true })
    await browser?.close()
    await server?.close()
  }
}

export async function capture(cdp, uhd) {
  const { data } = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    optimizeForSpeed: true,
    clip: { x: 0, y: 0, width: 1440, height: 810, scale: uhd ? 3840 / 1440 : 1 },
  })
  const bytes = Buffer.from(data, 'base64')
  if (bytes.readUInt32BE(16) !== (uhd ? 3840 : 1440) || bytes.readUInt32BE(20) !== (uhd ? 2160 : 810))
    throw Error('Capture viewport changed')
  return bytes
}
