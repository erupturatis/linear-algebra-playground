import { homeView, orbitSpeed, degreesPerSecond } from '../src/projection.ts'
import type { PlaygroundFrame } from '../src/playback.ts'

// Keep the matrix, projection, zoom, range and opening view identical.
// At t=0 all four takes should be pixel-identical.
export const planeDuration = 12
export const orbits = {
  'plane-a': 5,
  'plane-b': 12,
  'plane-c': 20,
  'plane-d': 12,
  'plane-depth': 12,
  'plane-contrast': 12,
  'plane-perspective': 12,
  'plane-high': degreesPerSecond,
  'plane-room': degreesPerSecond,
  'plane-full': degreesPerSecond,
} as const

export type Orbit = keyof typeof orbits
function view(take: Orbit, seconds: number) {
  const rad = Math.PI / 180
  if (take === 'plane-high' || take === 'plane-room' || take === 'plane-full')
    return { angle: homeView.angle + orbitSpeed * seconds, tilt: homeView.tilt }
  const angle = (-17 + orbits[take] * seconds) * rad
  const lift = take === 'plane-d' ? 8 * Math.sin((seconds * Math.PI * 2) / planeDuration) : 0
  return { angle, tilt: (22 + lift) * rad }
}

export function planeFrame(take: keyof typeof orbits, seconds: number): PlaygroundFrame {
  // Earlier study takes vary camera settings only. The final take follows
  // the live view's defaults, including its framing, speed and perspective.
  const camera = {
    ...view(take, seconds),
    planeOnly: true,
    ...(take === 'plane-full' ? {} : { framing: take === 'plane-room' ? 0.85 : 1 }),
    ...(take === 'plane-contrast' || take === 'plane-depth' || /^plane-[abcd]$/.test(take)
      ? { perspective: 0 }
      : {}),
  }
  return {
    example: 'A plane in 3D',
    controlsOpen: false,
    plot: 'Columns',
    cameras: [{}, camera],
  }
}
