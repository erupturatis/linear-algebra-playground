import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { ArrowRight, Pause, Play, RotateCcw, X } from 'lucide-react'
import { Scene } from './Scene'
import { MathText } from './shared'
import {
  actionAt,
  actionDuration,
  rowSpanAt,
  duration as openingDuration,
  rowRange,
  outputRange,
} from './rowSpan'
import './lesson.css'

const noop = () => {}
const idle = {
  autoRotate: false,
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

export function RowSpanLesson({
  close,
  explore,
  autoplay,
  full,
}: {
  close: () => void
  explore: (time: number) => void
  full: boolean
  autoplay: boolean
}) {
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(autoplay)
  const [clean, setClean] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const start = useRef(0)
  const duration = full ? actionDuration : openingDuration
  const done = time >= duration
  const action = full ? actionAt(time) : null
  const scene = action ?? rowSpanAt(time)
  const split = action?.split ?? 0
  function toggle() {
    start.current = done ? 0 : time
    if (done) setTime(0)
    setPlaying(!playing)
  }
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
      <div
        className="row-lesson"
        ref={stage}
        tabIndex={-1}
        aria-label={full ? 'Rows to columns' : 'Building the row space'}
        style={{ '--split': split } as CSSProperties}
        data-playing={playing}
        data-clean={clean}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close()
          if (e.key.toLowerCase() === 'c' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) {
            stage.current?.focus({ preventScroll: true })
            setClean(!clean)
          }
          if (e.code === 'Space' && e.target === e.currentTarget) {
            e.preventDefault()
            toggle()
          }
        }}
      >
        <div
          className="lesson-plot"
          style={full ? undefined : { bottom: 0 }}
          onClick={() => {
            setClean(false)
            toggle()
          }}
        >
          <div className="lesson-rows">
            <Scene
              {...idle}
              side={0}
              followVectors={!full}
              x={action?.x ?? []}
              b={action?.b ?? []}
              multiply={!!action?.showInput}
              dots={action?.dotWeights.some((x) => x > 0) ?? false}
              lesson={scene}
              vectors={scene.vectors}
              basis={scene.basis}
              complement={scene.complement}
              cam={{
                ...scene.camera,
                sceneScale: 1 + 0.08 * split,
                labelOffsets: {
                  0: full ? [0.92, -0.9] : [-1.12, 0.48],
                  1: full ? [-1.28, -0.05] : [0.88, -1.02],
                  2: full ? [1.19, -0.18] : [-1, -0.95],
                },
              }}
              fixedRange={rowRange}
              visible={[scene.rank > 0, !!action?.nullSize && scene.rank === 2]}
            />
          </div>
          {action && split > 0 && (
            <div className="lesson-columns">
              <Scene
                {...idle}
                side={1}
                lesson={action}
                vectors={action.columns}
                basis={action.columnSpace.basis}
                complement={action.columnSpace.complement}
                cam={{ ...action.columnCamera, sceneScale: 1 + 0.08 * split }}
                fixedRange={outputRange}
                visible={[true, false]}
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
              setPlaying(false)
              setTime(e.currentTarget.valueAsNumber)
            }}
          />
          <button className="explore" onClick={() => explore(time)}>
            Explore matrix <ArrowRight />
          </button>
        </div>
      </div>
    </main>
  )
}
