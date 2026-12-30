import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { ArrowRight, Pause, Play, RotateCcw, X } from 'lucide-react'
import { sceneView, subjectOf, diagramSpaces } from './views'
import { Scene } from './Scene'
import { MathText } from './shared'
import { rowRange, outputRange } from './rowSpan'
import { durations, lessonAt, lessonHash, titles, type Lesson } from './lessons'
import { circleTrace } from './motions'
import { product, spaces, transpose } from './math'
import type { SceneState } from './share'
import { PlaygroundDock } from './ControlsDrawer'
import type { ComponentProps } from 'react'
import './lesson.css'

const noop = () => {}
const idle = {
  projection: false,
  projector: false,
  pinned: null,
  dots: false,
  multiply: false,
  mapping: false,
  presenting: true,
  transitioning: true,
  x: [],
  b: [],
  focus: {},
  replay: 0,
  hover: noop,
  leaveTarget: noop,
  pin: noop,
  change: noop,
  interact: noop,
  fitPlots: noop,
  setCam: noop,
}

function MotionPlots({
  state,
  drawTrace,
  time,
  construction,
  collapseMotion,
  shearMotion,
}: {
  construction: ReturnType<typeof lessonAt>['construction']
  collapseMotion: ReturnType<typeof lessonAt>['collapseMotion']
  shearMotion: ReturnType<typeof lessonAt>['shearMotion']
  state: SceneState
  drawTrace: boolean
  time: number
}) {
  const { a, x, plot, cams, fixedRange } = state
  const b = product(a, x)
  const paths = state.trace
    ? circleTrace(a, x, drawTrace ? Math.min(1, time / 3, (durations['orbit-image'] - time) / 1.6) : 1)
    : null
  const sides = spaces(a).sides
  const view = sceneView(subjectOf(state), plot, a, sides, paths?.[1])
  return (
    <div className="motion-plots" data-paired={plot === 'Both'}>
      {[0, 1].map((side) => {
        if (side === 0 ? plot === 'Columns' : plot === 'Rows' || plot === 'Joint') return null
        const special = construction || collapseMotion || shearMotion
        const { basis, complement, visible } = diagramSpaces(
          special || cams[side].planeOnly ? 'matrix' : view.subject,
          plot,
          side,
          sides,
          !!state.hideNull,
        )
        const sampleDots = collapseMotion
          ? {
              points: collapseMotion.samples[side],
              activePos: collapseMotion.activePos,
              pairReveal: collapseMotion.pairReveal,
              hideVectors: side === 0,
              hideMultiply: true,
              quietSpaces: true,
            }
          : undefined
        return (
          <div className="motion-pane" key={side}>
            <Scene
              {...idle}
              construction={construction}
              rankMotion={collapseMotion?.rankMotion?.[side] ?? null}
              sampleDots={sampleDots}
              shearVisual={
                shearMotion ? { k: shearMotion.k, proofGlow: shearMotion.proofGlow } : undefined
              }
              side={side}
              x={x}
              b={b}
              vectors={side ? transpose(a) : a}
              basis={basis}
              complement={complement}
              hideNull={state.hideNull}
              visible={
                special
                  ? [
                      collapseMotion || shearMotion ? false : !!basis.length,
                      !state.hideNull &&
                        !!complement.length &&
                        (!collapseMotion || side === 0) &&
                        !shearMotion,
                    ]
                  : visible
              }
              fixedRange={fixedRange}
              cam={{ ...cams[side], ...construction?.cameras?.[side] }}
              {...view}
              subject={construction || collapseMotion || shearMotion ? undefined : view.subject}
              path={paths?.[side]}
            />
          </div>
        )
      })}
    </div>
  )
}

export function RowSpanLesson({
  close,
  explore,
  autoplay,
  mode,
  initialTime = 0,
  dock,
  interact,
}: {
  close: () => void
  explore: (state: SceneState) => void
  mode: Lesson
  autoplay: boolean
  initialTime?: number
  dock: Omit<ComponentProps<typeof PlaygroundDock>, 'children' | 'getHash'>
  interact: () => void
}) {
  const [time, setTime] = useState(initialTime)
  const [playing, setPlaying] = useState(autoplay)
  const stage = useRef<HTMLDivElement>(null)
  const start = useRef(initialTime)
  const full = mode === 'matrix-action'
  const collapse = mode === 'row-collapse'
  const duration = durations[mode]
  const done = time >= duration
  const { state, scene, action, construction, collapseMotion, shearMotion } = lessonAt(mode, time)
  const split = action?.split ?? 0
  function toggle() {
    interact()
    start.current = done ? 0 : time
    if (done) setTime(0)
    setPlaying(!playing)
  }
  useEffect(() => {
    function exit(e: KeyboardEvent) {
      if (
        e.key === 'Escape' &&
        !dock.fullscreen &&
        !document.querySelector('.share-manual:popover-open')
      )
        close()
    }
    window.addEventListener('keydown', exit)
    return () => window.removeEventListener('keydown', exit)
  }, [close, dock.fullscreen])
  useEffect(() => {
    stage.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    if (!playing) return
    const base = performance.now() - 1000 * start.current
    let frame: number
    function step(now: number) {
      const seconds = Math.max(0, Math.min(duration, (now - base) / 1000))
      setTime(seconds)
      if (seconds < duration) frame = requestAnimationFrame(step)
      else setPlaying(false)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [playing])
  return (
    <main id="matrix-playground">
      <PlaygroundDock {...dock} getHash={() => lessonHash(mode, time)} />
      <div
        className="row-lesson"
        ref={stage}
        tabIndex={-1}
        aria-label={titles[mode]}
        style={{ '--split': split } as CSSProperties}
        data-playing={playing}
        data-clean={!dock.open}
        onKeyDown={(e) => {
          if (e.code === 'Space' && e.target === e.currentTarget) {
            e.preventDefault()
            toggle()
          }
        }}
      >
        <div
          className="lesson-plot"

          onClick={() => {
            dock.setOpen(true)
            toggle()
          }}
        >
          {!scene ? (
            <MotionPlots
              construction={construction}
              collapseMotion={collapseMotion}
              shearMotion={shearMotion}
              state={state}
              drawTrace={mode === 'orbit-image'}
              time={time}
            />
          ) : (
            <div className="lesson-rows">
              <Scene
                {...idle}
                side={0}
                x={action?.x ?? []}
                b={action?.b ?? []}
                multiply={!!action?.showInput}
                dots={action?.dotWeights.some((x) => x > 0) ?? false}
                lesson={scene}
                hideNull={state.hideNull}
                vectors={scene.vectors}
                basis={scene.basis}
                complement={scene.complement}
                cam={{
                  ...scene.camera,
                  sceneScale: state.cams[0].sceneScale,
                  labelOffsets:
                    mode === 'row-volume'
                      ? { 0: [-0.95, 0.65], 1: [0.86, -0.98], 2: [0.9, 0.89] }
                      : collapse
                        ? { 0: [-1.12, 0.48], 1: [0.85, -1.02], 2: [-0.85, -0.83] }
                        : {
                            0: full ? [0.92, -0.9] : [-1.12, 0.48],
                            1: full ? [-1.28, -0.05] : [0.88, -1.02],
                            2: full ? [1.19, -0.18] : [-1, -0.95],
                          },
                }}
                fixedRange={rowRange}
                visible={[scene.rank > 0, !state.hideNull && scene.rank === 2]}
              />
            </div>
          )}
          {action && split > 0 && (
            <div className="lesson-columns">
              <Scene
                {...idle}
                side={1}
                lesson={action}
                vectors={action.columns}
                basis={action.columnSpace.basis}
                complement={action.columnSpace.complement}
                cam={state.cams[1]}
                fixedRange={outputRange}
                visible={[true, !state.hideNull && scene.rank === 2]}
                x={action.x}
                b={action.b}
                multiply={!!action.showOutput}
                mapping={action.steps[0] > 0 && action.paths > 0}
              />
            </div>
          )}
        </div>
        {action && (
          <div className="lesson-math">
            {action.captions.map(
              ({ tex, opacity }, i) =>
                opacity > 0 && (
                  <span key={i} style={{ opacity }}>
                    <MathText tex={tex} />
                  </span>
                ),
            )}
          </div>
        )}
        <div className="lesson-ui" role="group" aria-label="Animation controls">
          <button aria-label="Close animation" onClick={close}>
            <X />
          </button>
          <button aria-label={playing ? 'Pause' : done ? 'Replay' : 'Play'} onClick={toggle}>
            {playing ? <Pause /> : done ? <RotateCcw /> : <Play />}
          </button>
          <input
            aria-label="Animation time"
            type="range"
            min="0"
            max={duration}
            step="any"
            value={time}
            onChange={(e) => {
              if (e.nativeEvent.isTrusted) interact()
              setPlaying(false)
              setTime(e.currentTarget.valueAsNumber)
            }}
          />
          <button className="explore" onClick={() => explore(state)}>
            Explore matrix <ArrowRight />
          </button>
        </div>
      </div>
    </main>
  )
}
