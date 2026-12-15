import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Panel, Plot, PlaygroundFrame } from './playback'
import { ChevronDown, ArrowLeftRight, Minus, Plus, Ellipsis, RotateCcw, Play } from 'lucide-react'
import 'katex/dist/katex.min.css'
import { EditHistory } from './editHistory'
import { Scene } from './Scene'
import { MatrixBox, MathText, cameraDefault, coord, type Focus } from './shared'
import {
  plotRange,
  product,
  resizeEntries,
  replaceVector,
  spaces,
  transpose,
  tweenMatrix,
  type Matrix,
  type Vec,
} from './math'
import { examples, type Example } from './presets'
import './styles.css'
import { PlaygroundDock } from './ControlsDrawer'

const initial = [
    [1, 1, 0],
    [0, 1, 1],
  ],
  input = [2, 1, -2]
const shapeNames = [
  ['Row space', 'Null space'],
  ['Column space', 'Left null space'],
]
const viewNames = ['Matrix only', 'Dot products', 'Basis mapping'] as const
const defaultLayers = { dots: true, basis: false, projection: false }
export default function MatrixPlayground({ backHref }: { backHref?: string }) {
  const [controlsOpen, setControlsOpen] = useState(true)
  const [a, setA] = useState<Matrix>(initial),
    [x, setX] = useState<Vec>(input)
  const trimmed = useRef<{ a: Matrix; x: Vec } | undefined>(undefined)
  const [swapped, setSwapped] = useState(false)
  const [plot, setPlot] = useState<Plot>('Both')
  const [motionEnabled] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const panels = plot === 'Rows' ? [0] : plot === 'Columns' ? [1] : swapped ? [1, 0] : [0, 1]
  const [ratio, setRatio] = useState(50)
  const layoutQuery = '(max-aspect-ratio: 1/1), (max-width: 499px)'
  const [stacked, setStacked] = useState(() => matchMedia(layoutQuery).matches)
  const split = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const query = matchMedia(layoutQuery)
    const update = () => setStacked(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [layoutQuery])
  const minPanel = stacked ? 235 : 322
  const trackMinimum = 'min(' + minPanel + 'px, 50%)'
  const tracks =
    plot !== 'Both'
      ? 'minmax(0, 1fr)'
      : [ratio, 100 - ratio].map((size) => 'minmax(' + trackMinimum + ',' + size + 'fr)').join(' ')
  function divide(percent: number) {
    const bounds = split.current!.getBoundingClientRect()
    const minimum = Math.min(50, (100 * minPanel) / (stacked ? bounds.height : bounds.width))
    setRatio(Math.max(minimum, Math.min(100 - minimum, percent)))
  }
  const [panel, setPanel] = useState<Panel | null>(null)
  const editorOpen = panel === 'editor'
  const togglePanel = (next: Panel) => setPanel((current) => (current === next ? null : next))
  const toolbar = useRef<HTMLDivElement>(null)
  const [multiply, setMultiply] = useState(false)
  const [layers, setLayers] = useState(defaultLayers)
  const dots = multiply && layers.dots,
    mapping = multiply && layers.basis
  const mode = !multiply ? 'Matrix only' : mapping ? 'Basis mapping' : dots ? 'Dot products' : null
  const [example, setExample] = useState<Example | null>(null)
  const home = cameraDefault
  const [cams, setCams] = useState([home, home])
  const [fixedRange, setFixedRange] = useState(() => plotRange(initial, input, false))
  function fitPlots() {
    setFixedRange(plotRange(a, x, multiply, mapping))
    setCams((cameras) => cameras.map((camera) => ({ ...camera, zoom: 1 })))
  }
  const [hot, setHot] = useState<Focus | null>(null),
    [fixed, setFixed] = useState<Focus | null>(null)
  // Bridge the small gaps between a vector, its label and its axis handles.
  const leaveTimer = useRef<number | undefined>(undefined)
  function hover(f: Focus | null) {
    window.clearTimeout(leaveTimer.current)
    setHot(f)
  }
  function leaveTarget() {
    window.clearTimeout(leaveTimer.current)
    leaveTimer.current = window.setTimeout(() => setHot(null), 65)
  }
  useEffect(() => () => window.clearTimeout(leaveTimer.current), [])
  const [overEntry, setOverEntry] = useState(false)
  const [version, setVersion] = useState(0)
  const [replay, setReplay] = useState(0)
  const [m, n] = [a.length, a[0].length]
  const { sides, rank } = spaces(a)
  const previous = useRef(rank)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const before = previous.current
    previous.current = rank
    if (rank === before) return
    setNotice('Rank changed from ' + before + ' to ' + rank)
    const timer = setTimeout(() => setNotice(''), 2750)
    return () => clearTimeout(timer)
  }, [rank])
  const cols = transpose(a),
    b = product(a, x)
  // A transient interaction takes visual priority over a pinned comparison.
  const focus = hot ?? fixed ?? {}
  const resetFocus = () => {
    setFixed(null)
    hover(null)
  }
  const pin = (f: Focus | null) => {
    if (f?.x && f.col === undefined) return
    setFixed(f)
  }
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (panel && controlsOpen) {
        setPanel(null)
        toolbar.current
          ?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')
          ?.focus({ preventScroll: true })
      } else resetFocus()
    }
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('keydown', escape)
    }
  }, [panel, controlsOpen])
  function reset() {
    history.record(snapshot())
    trimmed.current = undefined
    setPlot('Both')
    setSwapped(false)
    setRatio(50)
    setMultiply(false)
    setLayers(defaultLayers)
    setExample(null)
    previous.current = 2
    setNotice('')
    setA(initial)
    setX(input)
    setFixedRange(plotRange(initial, input, false))
    setCams([home, home])
    resetFocus()
    setVersion((v) => v + 1)
  }
  // Keep the editable values exact. Only the plots interpolate, and a new
  // interaction immediately takes priority over an unfinished transition.
  const [preview, setPreview] = useState<{ a: Matrix; x: Vec; range: number } | null>(null)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  function finishTransition() {
    cancelAnimationFrame(frame.current)
    setPreview(null)
  }
  function transitionTo(nextA: Matrix, nextX: Vec, range: number) {
    if (!motionEnabled) return
    cancelAnimationFrame(frame.current)
    const start = performance.now()
    function step(now: number) {
      const t = Math.max(0, (now - start) / 280)
      if (t >= 1) return setPreview(null)
      const u = t * t * (3 - 2 * t)
      setPreview({
        a: tweenMatrix(a, nextA, u),
        x: tweenMatrix([x], [nextX], u)[0],
        range: fixedRange + (range - fixedRange) * u,
      })
      frame.current = requestAnimationFrame(step)
    }
    step(start)
  }
  const sceneA = preview?.a ?? a
  const sceneX = preview?.x ?? x
  const geometry = preview ? spaces(sceneA) : { sides, rank }
  function snapshot() {
    return {
      a,
      x,
      trimmed: trimmed.current,
      example,
      multiply,
      layers,
      fixedRange,
      plot,
      swapped,
      ratio,
      cams,
    }
  }
  const [history] = useState(() => new EditHistory<ReturnType<typeof snapshot>>())
  function applySnapshot(state: ReturnType<typeof snapshot>) {
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
    finishTransition()
    resetFocus()
    setNotice('')
    previous.current = spaces(state.a).rank
    trimmed.current = state.trimmed
    setA(state.a)
    setX(state.x)
    setExample(state.example)
    setMultiply(state.multiply)
    setLayers(state.layers)
    setFixedRange(state.fixedRange)
    setPlot(state.plot)
    setSwapped(state.swapped)
    setRatio(state.ratio)
    setCams(state.cams)
  }
  const restore = useEffectEvent((redo: boolean) => {
    const state = history.step(snapshot(), redo)
    if (!state) return
    applySnapshot(state)
    setVersion((v) => v + 1)
  })
  // Only a local development page explicitly opened by the recorder has this hook.
  // Restoring a frame uses the same state as undo, without recording an edit.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const recorder = (
      window as Window & {
        playgroundRecorder?: { seek?: (frame: PlaygroundFrame) => void }
      }
    ).playgroundRecorder
    if (!recorder) return
    recorder.seek = (frame) => {
      const preset = examples.find((item) => item.name === frame.example)
      if (!preset) throw Error('Unknown example: ' + frame.example)
      const mode = frame.mode ?? preset.layer
      const matrix = frame.a ?? preset.a
      const vector = frame.x ?? preset.x
      const multiply = mode !== 'matrix'
      flushSync(() => {
        applySnapshot({
          a: matrix,
          x: vector,
          trimmed: undefined,
          example: frame.a ? null : preset,
          multiply,
          layers: { dots: mode === 'dots', basis: mode === 'basis', projection: mode === 'projection' },
          fixedRange: frame.range ?? plotRange(preset.a, preset.x, multiply, mode === 'basis'),
          plot: frame.plot ?? 'Both',
          swapped: frame.swapped ?? false,
          ratio: frame.ratio ?? 50,
          cams: [0, 1].map((i) => ({ ...home, ...frame.cameras?.[i] })),
        })
        setControlsOpen(frame.controlsOpen ?? true)
        setPanel(frame.panel ?? null)
        setHot(frame.focus ?? null)
      })
    }
    return () => {
      delete recorder.seek
    }
  }, [])
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        event.isComposing ||
        event.altKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== 'z'
      )
        return
      event.preventDefault()
      restore(event.shiftKey)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  function loadExample(next: Example) {
    setNotice('')
    history.record(snapshot())
    trimmed.current = undefined
    setA(next.a)
    setX(next.x)
    const range = plotRange(next.a, next.x, true, next.layer === 'basis')
    setFixedRange(range)
    if (
      example &&
      example !== next &&
      m === next.a.length &&
      n === next.x.length &&
      next.layer === 'basis' &&
      mapping &&
      cams.every((c) => c.zoom === 1)
    ) {
      transitionTo(next.a, next.x, range)
    }
    if (next.layer === 'projection' && plot === 'Columns') setPlot('Both')
    const rank = spaces(next.a).rank
    previous.current = rank
    setMultiply(true)
    setLayers({ ...defaultLayers, dots: false, [next.layer]: true })
    setExample(next)
    resetFocus()
    setCams([home, home])
    setVersion((v) => v + 1)
  }
  function chooseView(name: (typeof viewNames)[number]) {
    resetFocus()
    if (name !== mode) {
      setFixedRange(plotRange(a, x, name !== 'Matrix only', name === 'Basis mapping'))
    }
    setMultiply(name !== 'Matrix only')
    setLayers({
      ...defaultLayers,
      dots: name === 'Matrix only' || name === 'Dot products',
      basis: name === 'Basis mapping',
    })
  }
  function leaveExample() {
    if (layers.projection) {
      setLayers(defaultLayers)
    }
    setExample(null)
  }
  function resize(rows: number, columns: number) {
    history.record(snapshot())
    leaveExample()
    setNotice('')
    const next = resizeEntries(a, x, rows, columns, trimmed.current)
    trimmed.current = next.stored
    setA(next.a)
    setX(next.x)
    setFixedRange(plotRange(next.a, next.x, multiply, mapping))
    resetFocus()
    setCams([home, home])
  }
  function edit(side: number, index: number, v: Vec) {
    const current = index === -1 ? x : (side ? cols : a)[index]
    if (v.every((value, j) => value === current[j])) return
    history.record(snapshot(), true)
    if (index === -1) setX(v)
    else {
      leaveExample()
      setA((old) => replaceVector(old, side, index, v))
    }
  }
  const focused = focus.row !== undefined || focus.rows?.length || focus.col !== undefined || focus.x
  const link = { focus, setHover: hover, pin, fixed }
  return (
    <main
      id="matrix-playground"
      onPointerDownCapture={() => {
        history.begin()
        if (preview) finishTransition()
      }}
      onFocusCapture={() => history.begin()}
      onKeyDownCapture={(e) => {
        if (preview) finishTransition()
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') history.begin()
      }}
      className={[dots ? 'dots' : '', focused ? 'focused' : ''].join(' ')}
    >
      <PlaygroundDock backHref={backHref} open={controlsOpen} setOpen={setControlsOpen}>
        <div ref={toolbar} className="toolbar" role="group" aria-label="Playground controls">
          <button
            className="editor-toggle"
            aria-expanded={editorOpen}
            aria-controls="editor"
            onClick={() => togglePanel('editor')}
          >
            <span>Matrix</span>
            <ChevronDown className="chevron" />
          </button>
          <button
            className="examples-toggle"
            aria-expanded={panel === 'examples'}
            onClick={() => togglePanel('examples')}
          >
            Examples
            <ChevronDown className="chevron" />
          </button>
          <button
            className="view-toggle"
            aria-expanded={panel === 'view'}
            onClick={() => togglePanel('view')}
          >
            View
            <ChevronDown className="chevron" />
          </button>
          <button
            className="more"
            aria-expanded={panel === 'settings'}
            title="More controls"
            aria-label="More controls"
            onClick={() => togglePanel('settings')}
          >
            <Ellipsis />
          </button>
          {panel === 'examples' && (
            <div className="popup examples" role="group" aria-label="Example matrices">
              {examples.map((item) => (
                <button
                  key={item.name}
                  aria-current={example === item || undefined}
                  onClick={() => loadExample(item)}
                >
                  <span>{item.name}</span>
                  <span>
                    {item.a.length} × {item.a[0].length}
                  </span>
                </button>
              ))}
            </div>
          )}
          {panel === 'view' && (
            <div className="popup views" role="group" aria-label="View options">
              <div className="plot-options">
                <div className="plot-switch" role="group" aria-label="Visible plots">
                  {(['Both', 'Rows', 'Columns'] as const).map((name) => (
                    <button
                      key={name}
                      aria-current={plot === name || undefined}
                      onClick={() => setPlot(name)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <div className="math-views" role="group" aria-label="Show">
                  {viewNames.map((name) => (
                    <button
                      key={name}
                      aria-current={mode === name || undefined}
                      onClick={() => chooseView(name)}
                    >
                      {name === 'Basis mapping' ? 'Basis paths' : name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          {panel === 'settings' && (
            <div className="popup settings" role="group" aria-label="More controls">
              {plot === 'Both' && (
                <button
                  onClick={() => {
                    setSwapped((v) => !v)
                  }}
                >
                  <ArrowLeftRight /> Swap panels
                </button>
              )}
              {mapping && (
                <button onClick={() => setReplay((v) => v + 1)}>
                  <Play /> Replay addition
                </button>
              )}
              <button onClick={reset}>
                <RotateCcw /> Reset
              </button>
            </div>
          )}
        </div>
        <div className="editor" id="editor" hidden={!editorOpen}>
          <div className="shape">
            {['Rows', 'Columns'].map((title, i) => {
              const count = i ? n : m
              const adjust = (by: number) => (i ? resize(m, n + by) : resize(m + by, n))
              return (
                <div key={title} className="stepper">
                  <span>{title}</span>
                  <button
                    disabled={count === 1}
                    aria-label={i ? 'Remove column' : 'Remove row'}
                    onClick={() => adjust(-1)}
                  >
                    <Minus />
                  </button>
                  <output>{count}</output>
                  <button
                    disabled={count === 3}
                    aria-label={i ? 'Add column' : 'Add row'}
                    onClick={() => adjust(1)}
                  >
                    <Plus />
                  </button>
                </div>
              )
            })}
            <span className="rank" key={rank} aria-live="polite">
              Rank {rank}
            </span>
          </div>
          <div
            className="equation"
            onPointerOver={(e) => {
              if (motionEnabled && e.pointerType !== 'touch')
                setOverEntry(!!(e.target as Element).closest('input,button'))
            }}
            onPointerLeave={() => setOverEntry(false)}
          >
            <div className="symbol">
              <MathText tex={!multiply ? 'A=' : 'A'} />
            </div>
            <MatrixBox
              name="A"
              data={a}
              {...link}
              edit={(i, j, v) =>
                edit(
                  0,
                  i,
                  a[i].map((s, k) => (k === j ? v : s)),
                )
              }
            />
            {multiply && (
              <>
                <div className="factor">
                  <span>x</span>
                  <MatrixBox
                    name="x"
                    data={x.map((v) => [v])}
                    {...link}
                    edit={(i, _, v) =>
                      edit(
                        0,
                        -1,
                        x.map((s, k) => (k === i ? v : s)),
                      )
                    }
                  />
                </div>
                <MathText tex="=" />
                <div className="factor">
                  <span>Ax</span>
                  <MatrixBox name="b" data={b.map((v) => [v])} {...link} />
                  {dots && (
                    <div className="products">
                      {b.map((_, i) => (
                        <button
                          key={i}
                          className={focus.row === i || focus.rows?.includes(i) ? 'current' : ''}
                          aria-label={'Trace row ' + (i + 1)}
                          onClick={() => pin({ row: i })}
                          onFocus={() => hover({ row: i })}
                          onBlur={() => hover(null)}
                          onPointerEnter={() => hover({ row: i })}
                          onPointerLeave={() => hover(null)}
                        >
                          <MathText tex={'=r_{' + (i + 1) + '}\\cdot x'} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </PlaygroundDock>
      <span className="notice" role="status">
        {notice}
      </span>
      <div
        className="split"
        data-stacked={stacked}
        ref={split}
        style={stacked ? { gridTemplateRows: tracks } : { gridTemplateColumns: tracks }}
      >
        {panels.map((i, position) => {
          const { basis, complement } = geometry.sides[i]
          const ambient = i ? m : n
          const shown = [geometry.rank > 0, complement.length > 0]
          const inspectingEntry =
            controlsOpen &&
            editorOpen &&
            overEntry &&
            (i === 0 ? hot?.row !== undefined || hot?.x : hot?.col !== undefined)
          return (
            <div className="pane" key={i}>
              {panels.length === 2 && position === 0 && (
                <div
                  role="separator"
                  aria-label="Resize panels"
                  tabIndex={0}
                  className="divider"
                  aria-orientation={stacked ? 'horizontal' : 'vertical'}
                  aria-valuenow={Math.round(ratio)}
                  title="Drag to resize · Double-click to center"
                  onDoubleClick={() => setRatio(50)}
                  onPointerDown={(event) => {
                    if (!event.isPrimary || event.button !== 0) return
                    event.currentTarget.setPointerCapture(event.pointerId)
                  }}
                  onPointerMove={(event) => {
                    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
                    const box = split.current!.getBoundingClientRect()
                    divide(
                      100 *
                        (stacked
                          ? (event.clientY - box.top) / box.height
                          : (event.clientX - box.left) / box.width),
                    )
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === 'Home') setRatio(50)
                    else if (['ArrowLeft', 'ArrowUp'].includes(event.key)) divide(ratio - 4)
                    else if (['ArrowRight', 'ArrowDown'].includes(event.key)) divide(ratio + 4)
                    else return
                    event.preventDefault()
                  }}
                />
              )}
              <Scene
                key={[m, n, version].join('/')}
                {...{
                  side: i,
                  autoRotate: motionEnabled && !inspectingEntry,
                  fixedRange: preview?.range ?? fixedRange,
                  presenting: !controlsOpen,
                  pinned: fixed,
                  transitioning: !!preview,
                  fitPlots,
                  projection: multiply && layers.projection,
                  projector: example?.layer === 'projection',
                  dots,
                  mapping,
                  multiply,
                  replay,
                  vectors: i ? (preview ? transpose(sceneA) : cols) : sceneA,
                  basis,
                  complement,
                  visible: shown,
                  x: sceneX,
                  b: preview ? product(sceneA, sceneX) : b,
                  focus,
                  hover,
                  leaveTarget,
                  pin,
                  change: (k, v) => edit(i, k, v),
                  cam: cams[i],
                  setCam: (c) => setCams((prev) => prev.map((v, j) => (i === j ? c : v))),
                }}
              />
              <div
                className="legend"
                role="group"
                aria-label={shapeNames[i][0] + ' in ' + coord(ambient)}
              >
                {shapeNames[i].map((shape, k) => {
                  const dim = k ? complement.length : geometry.rank
                  const description = 'Dimension ' + dim + ' in ' + coord(ambient)
                  return shown[k] ? (
                    <span
                      key={shape}
                      className={k ? 'null' : 'span'}
                      title={description}
                      aria-description={description}
                    >
                      {shape}
                    </span>
                  ) : null
                })}
              </div>
            </div>
          )
        })}
      </div>
    </main>
  )
}
