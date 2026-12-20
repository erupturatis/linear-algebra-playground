import { useLayoutEffect, useMemo, type Dispatch, type SetStateAction } from 'react'
import { orbitSpeed } from './projection'
import type { Camera } from './shared'

export type AutoOrbit = {
  held: Set<() => boolean>
  resumeAt: number
  pause: () => void
}

export function useAutoOrbit(
  rows: boolean,
  columns: boolean,
  paused: boolean,
  setCams: Dispatch<SetStateAction<Camera[]>>,
  recordingRate = 0,
) {
  const recording = recordingRate > 0
  const orbit = useMemo<AutoOrbit>(() => {
    const delay = recording ? 0 : 3000
    return {
      held: new Set<() => boolean>(),
      resumeAt: 0,
      pause() {
        this.resumeAt = Math.max(this.resumeAt, performance.now() + delay)
      },
    }
  }, [recording])

  // Both cameras get exactly the same increment, even after a manual drag
  // has put them at different angles.
  useLayoutEffect(() => {
    if (paused || (!rows && !columns)) return
    let frame: number
    let last = performance.now()
    orbit.pause()
    function tick(now: number) {
      frame = requestAnimationFrame(tick)
      const dt = Math.max(0, Math.min(50, now - last))
      last = now
      if (document.hidden || now <= orbit.resumeAt) return
      for (const held of orbit.held) {
        if (held()) return
      }
      const t = recording ? 1 : Math.min(1, (now - orbit.resumeAt) / 2000)
      const step = (dt / 1000) * orbitSpeed * (recordingRate || 1) * t * t * (3 - 2 * t)
      setCams((cams) =>
        cams.map((cam, i) => ((i === 0 ? rows : columns) ? { ...cam, angle: cam.angle + step } : cam)),
      )
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [rows, columns, recording, paused, orbit, setCams, recordingRate])

  return rows || columns ? orbit : undefined
}
