// Inputs are always sampled at 60 Hz. A 30 Hz encode only skips captures.
// Never round durations independently or let screenshot time enter the simulation.
export const hz = 60
export const tickAt = (seconds) => Math.round(seconds * hz)
export const msAt = (tick) => Math.round((tick * 1000) / hz)

export async function installClock(page) {
  const origin = Date.UTC(2026, 0, 1)
  await page.clock.install({ time: origin })
  await page.clock.pauseAt(origin + 60000)
  // Playwright controls JS timers, but not the browser's compositor. Hold
  // CSS transitions and keyframes at the same instant, including delays.
  await page.addInitScript(() => {
    const starts = new WeakMap()
    window.sampleStyles = async () => {
      // Let React commit work enqueued by the last animation frame or
      // pointer event before looking up CSS effects or taking a screenshot.
      await scheduler.postTask(() => {}, { priority: 'background' })
      const now = performance.now()
      for (const anim of document.getAnimations()) {
        if (anim.playState === 'finished' && starts.has(anim)) continue
        if (!starts.has(anim)) {
          if (anim.playState === 'finished' && !anim.pending) continue
          starts.set(anim, now)
          anim.pause()
        }
        const t = now - starts.get(anim)
        const end = anim.effect.getComputedTiming().endTime
        if (t >= end) anim.finish()
        else anim.currentTime = t
      }
      return now
    }
    // A real Share click should give the usual confirmation without
    // changing the clipboard of the person editing the script.
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (url) => {
          window.lastShare = url
        },
      },
    })
  })
}

export async function frameClock(page) {
  const start = await page.evaluate(() => window.sampleStyles())
  let prev = 0
  return async (tick, act) => {
    const target = msAt(tick)
    if (target < prev) throw Error('Replay from a cut to seek backwards')
    if (target > prev) await page.clock.runFor(target - prev)
    prev = target
    if (act) await act()
    const time = await page.evaluate(() => window.sampleStyles())
    if (time !== start + target)
      throw Error('Browser clock drifted by ' + (time - start - target) + ' ms')
  }
}
