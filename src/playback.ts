import type { Matrix, Vec } from './math'
import type { Camera, Focus } from './shared'

export type Panel = 'editor' | 'settings' | 'examples' | 'view'
export type Plot = 'Both' | 'Joint' | 'Rows' | 'Columns'

// A complete frame can be requested directly without replaying prior gestures.
export type PlaygroundFrame = {
  example: string
  trace?: boolean
  a?: Matrix
  x?: Vec
  mode?: 'matrix' | 'transform' | 'dots' | 'basis' | 'projection'
  plot?: Plot
  ratio?: number
  swapped?: boolean
  controlsOpen?: boolean
  continuous?: boolean
  rankTiming?: import('./useRankMotion').RankTiming
  hideNull?: boolean
  panel?: Panel | null
  cameras?: [Partial<Camera>, Partial<Camera>]
  range?: number
  focus?: Focus
}
