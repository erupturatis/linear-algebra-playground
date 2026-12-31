import { useLayoutEffect, useRef, useState } from 'react'
import type { Matrix } from './math'

export type RankTiming = { volumeMs: number; otherMs: number }

// Keep only the prior subspaces. Matrix entries, arrows, and the rank readout
// are always live, even when the background is still changing dimension.
export function useRankMotion(basis: Matrix, complement: Matrix, enabled: boolean, timing?: RankTiming) {
  const previous = useRef({ basis, complement })
  const [motion, setMotion] = useState<{ from: typeof previous.current; t: number } | null>(null)
  useLayoutEffect(() => {
    const from = previous.current
    if (!enabled || basis.length === from.basis.length) {
      setMotion(null)
      return
    }
    // If the pointer crosses the same snap target again, run the symmetric
    // easing curve backwards from the last frame the user actually saw.
    const initial = motion?.from.basis.length === basis.length ? 1 - motion.t : 0
    const duration =
      Math.min(from.basis.length, basis.length) === 2
        ? (timing?.volumeMs ?? 680)
        : (timing?.otherMs ?? 360)
    const start = performance.now()
    let frame: number
    function tick(now: number) {
      const t = initial + Math.max(0, (now - start) / duration)
      if (t >= 1) return setMotion(null)
      setMotion({ from, t })
      frame = requestAnimationFrame(tick)
    }
    tick(start)
    return () => cancelAnimationFrame(frame)
  }, [basis.length, enabled])
  useLayoutEffect(() => {
    previous.current = { basis, complement }
  })
  if (!enabled || !motion) return null
  const { from, t } = motion
  // A directed landing already slowed down on approach. Start closing
  // immediately at contact without changing the rank before it happens.
  const closing = timing && from.basis.length > basis.length
  return { from, progress: closing ? 1 - (1 - t) ** 2 : t * t * (3 - 2 * t) }
}
