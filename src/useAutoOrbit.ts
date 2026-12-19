import { useLayoutEffect, useMemo, type Dispatch, type SetStateAction } from 'react'
import { orbitSpeed, pairedOrbitSpeed } from './projection'
import type { Camera } from './shared'

export type AutoOrbit = {
  held: Set<() => boolean>
  resumeAt: number
  pause: (reason?: 'hover') => void
}

export function useAutoOrbit(
  rows: boolean,
  columns: boolean,
  paused: boolean,
  setCams: Dispatch<SetStateAction<Camera[]>>,
) {
  const paired = rows && columns
  const orbit = useMemo<AutoOrbit>(() => {
    const delay = paired ? 900 : 450
    return {
      held: new Set<() => boolean>(),
      resumeAt: 0,
      pause(reason) {
        const wait = reason === 'hover' && !paired ? 0 : delay
        this.resumeAt = Math.max(this.resumeAt, performance.now() + wait)
      },
    }
  }, [paired])

  // Both cameras get exactly the same increment, even after a manual drag
  // has put them at different angles.
  useLayoutEffect(() => {
    if (paused || (!rows && !columns)) return
    const speed = paired ? pairedOrbitSpeed : orbitSpeed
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
      const t = Math.min(1, (now - orbit.resumeAt) / (paired ? 1200 : 350))
      const step = (dt / 1000) * speed * (paired ? t * t * (3 - 2 * t) : t)
      setCams((cams) =>
        cams.map((cam, i) => ((i === 0 ? rows : columns) ? { ...cam, angle: cam.angle + step } : cam)),
      )
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [rows, columns, paired, paused, orbit, setCams])

  return [rows ? orbit : undefined, columns ? orbit : undefined]
}
