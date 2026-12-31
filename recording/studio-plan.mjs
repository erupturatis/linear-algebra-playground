import { tickAt } from './studio-clock.mjs'

// Times in the action sheet are local to the original clip. Moving a clip
// shifts its gestures, stretching it changes human speed, never app time.
export function planTimeline(timeline, sheet = {}) {
  const tracks = timeline.tracks.filter((t) => t.kind === 'video')
  const clips = tracks
    .flatMap((t) => t.clips.filter((c) => t.id === 'v1' || c.performance || Object.hasOwn(sheet, c.id)))
    .sort((a, b) => a.start - b.start)
  const captions = tracks.find((t) => t.id === 'v2')?.clips.filter((c) => !clips.includes(c)) ?? []
  const events = [],
    shots = []
  let previous = 0
  const ids = new Set()
  for (const clip of clips) {
    const { id, start, dur } = clip
    const source = clip.performance ?? sheet[id]
    if (!source || !Number.isFinite(source.span) || !(source.span > 0) || !Array.isArray(source.actions))
      throw Error('Missing gestures for ' + id)
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(dur) ||
      dur <= 0 ||
      start + 1e-7 < previous ||
      ids.has(id)
    )
      throw Error('Overlapping, duplicate or invalid Playground clip ' + id)
    shots.push({
      start,
      dur,
      card: source.card,
      controls: source.controls,
      hideAtEnd: source.hideAtEnd,
      samples: source.samples,
      fadeIn: source.fadeIn,
      fadeOut: source.fadeOut,
    })
    ids.add(id)
    previous = start + dur
    const stamp = (t) => tickAt(start + (t * dur) / source.span)
    for (const [at, op, seconds, ...args] of source.actions) {
      if (
        !Number.isFinite(at) ||
        !Number.isFinite(seconds) ||
        at < 0 ||
        seconds < 0 ||
        at + seconds > source.span + 1e-7
      )
        throw Error('Gesture outside ' + id + ' at ' + at)
      const first = stamp(at),
        last = stamp(at + seconds)
      const instant = ['cut', 'expect', 'cursor', 'key'].includes(op)
      if (instant ? seconds !== 0 : last - first < (op === 'axis' ? 8 : 4))
        throw Error('Invalid gesture length in ' + id)
      if (first < (events.at(-1)?.last ?? 0))
        throw Error('Concurrent pointer actions in ' + id + ' at ' + at)
      events.push({ first, last, op, args, id })
    }
  }
  if (events[0]?.op !== 'cut') throw Error('Start with a scene cut')
  const end = Math.max(previous, ...captions.map((c) => c.start + c.dur))
  if (!Number.isFinite(end)) throw Error('Invalid timeline duration')
  // An even number of 60 Hz ticks gives identical preview and UHD durations.
  return {
    events,
    shots,
    captionStyle: timeline.meta?.captionStyle,
    captions: captions.slice().sort((a, b) => a.start - b.start),
    ticks: 2 * Math.ceil(end * 30 - 1e-7),
  }
}
