import {
  actionAt,
  actionDuration,
  collapseAt,
  collapseDuration,
  volumeAt,
  volumeDuration,
  duration,
  outputRange,
  rowRange,
  rowSpanAt,
} from './rowSpan.ts'
import { lengths, motionAt, basisAt, rankCollapse, shearArea, type Motion } from './motions.ts'
import { homeView } from './projection.ts'
import { examples } from './presets.ts'
import { plotRange } from './math.ts'
import type { PlaygroundFrame } from './playback.ts'
import type { SceneState } from './share.ts'

export const durations = {
  'row-span': duration,
  'row-collapse': collapseDuration,
  'row-volume': volumeDuration,
  'matrix-action': actionDuration,
  ...lengths,
}
export type Lesson = keyof typeof durations
export const titles: Record<Lesson, string> = {
  'row-span': 'Build the row space',
  'row-collapse': 'Three rows, one line',
  'row-volume': 'Two planes, one cube',
  'matrix-action': 'Rows to columns',
  'orbit-image': 'A circle collapses to a line',
  'rank-collapse': 'When a matrix loses rank',
  'shear-area': 'Area-preserving shear',
  circle: 'Stretch a circle',
  shear: 'Shear a circle',
  dots: 'Measure a circle with rows',
  shadow: 'Project along a normal',
  'projection-motion': 'What an orthogonal projection keeps',
  'projection-line': 'Orthogonal projection onto a line',
  line: 'Project along a line',
  kernel: 'Move in the null space',
  cancel: 'Cancel two columns',
  tilt: 'Tilt the column plane',
  basis: 'Follow the weighted sum',
}
export type LessonLink = { id: Lesson; time?: number }
export function readLesson(hash: string): LessonLink | null {
  const match = /^#([a-z-]+)(?:\?t=(.*))?$/.exec(hash)
  if (!match || !Object.hasOwn(durations, match[1])) return null
  const id = match[1] as Lesson
  if (match[2] === undefined) return { id }
  const time = Number(match[2])
  return { id, time: Number.isFinite(time) ? Math.min(durations[id], Math.max(0, time)) : 0 }
}
export const lessonHash = (id: Lesson, time: number) => '#' + id + '?t=' + time

// The development recorder and the public motion player use the same defaults.
export function frameState(frame: PlaygroundFrame): SceneState {
  const preset = examples.find((e) => e.name === frame.example)
  if (!preset) throw Error('Unknown example: ' + frame.example)
  const mode = frame.mode ?? preset.layer
  const multiply = mode !== 'matrix'
  return {
    trace: frame.trace,
    ...(frame.hideNull ? { hideNull: true } : {}),
    a: frame.a ?? preset.a,
    x: frame.x ?? preset.x,
    example: frame.a ? null : preset,
    multiply,
    layers: { dots: mode === 'dots', basis: mode === 'basis', projection: mode === 'projection' },
    fixedRange: frame.range ?? plotRange(preset.a, preset.x, multiply, mode === 'basis'),
    plot: frame.plot ?? 'Both',
    swapped: frame.swapped ?? false,
    ratio: frame.ratio ?? 50,
    cams: [0, 1].map((i) => ({ ...homeView, ...frame.cameras?.[i] })),
  }
}

export function lessonAt(id: Lesson, time: number) {
  if (Object.hasOwn(lengths, id)) {
    const construction = id === 'basis' ? basisAt(time) : undefined
    const collapseMotion = id === 'rank-collapse' ? rankCollapse(time) : undefined
    const shearMotion = id === 'shear-area' ? shearArea(time) : undefined
    const state = frameState(construction ?? motionAt(id as Motion, time))
    if (id === 'orbit-image' || id === 'projection-motion') state.hideNull = true
    // The side-view annotation is valid only during the filmed construction.
    // Keep the camera pose when editing, but let the editor place its own labels.
    if (construction) {
      delete state.cams[1].rightAngle
      delete state.cams[1].labelOffsets
    }
    return { state, scene: null, action: null, construction, collapseMotion, shearMotion }
  }
  const action = id === 'matrix-action' ? actionAt(time) : null
  const scene =
    action ??
    (id === 'row-volume' ? volumeAt(time) : id === 'row-collapse' ? collapseAt(time) : rowSpanAt(time))
  const both = action?.split === 1
  const sceneScale = id === 'row-volume' ? 0.95 : 1 + 0.08 * (action?.split ?? 0)
  const fixedRange = both ? outputRange : rowRange
  const state: SceneState = {
    a: scene.vectors,
    x: action?.x ?? [1, 1, 1],
    example: null,
    hideNull: !action?.nullSize,
    // When the weighted path ends, the last experiment edits rank.
    // Open Subspaces so both cubes remain visible and draggable.
    multiply: !!action?.showInput && !!action.paths,
    layers: { dots: !both, basis: both && !!action?.paths, projection: false },
    fixedRange,
    plot: both ? 'Both' : 'Rows',
    swapped: false,
    ratio: 50,
    cams: [
      { ...scene.camera, zoom: (scene.camera.zoom * fixedRange) / rowRange, sceneScale },
      action ? { ...action.columnCamera, sceneScale } : homeView,
    ],
  }
  return {
    state,
    scene,
    action,
    construction: undefined,
    collapseMotion: undefined,
    shearMotion: undefined,
  }
}
