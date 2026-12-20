import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Panel, Plot, PlaygroundFrame } from './playback'
import {
  ChevronDown,
  ArrowLeftRight,
  Minus,
  Plus,
  Ellipsis,
  RotateCcw,
  Play,
  LayoutGrid,
  Layers,
} from 'lucide-react'
import 'katex/dist/katex.min.css'
import { readShare, shareHash, type SceneState } from './share'
import { useAutoOrbit } from './useAutoOrbit'
import { EditHistory } from './editHistory'
import { RowSpanLesson } from './RowSpanLesson'
import { frameState, readLesson } from './lessons'
import { circleTrace } from './motions'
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
import { examples, exampleGroups, type Example } from './presets'
import './styles.css'
import { PlaygroundDock, type Credit } from './ControlsDrawer'

const initial = [
    [1, 1, 0],
    [0, 1, 1],
  ],
  input = [2, 1, -2]
const shapeNames = [
  ['Row space', 'Null space'],
  ['Column space', 'Left null space'],
]
const viewNames = ['Matrix only', 'Dot products', 'Basis mapping', 'Projection'] as const
const defaultLayers = { dots: true, basis: false, projection: false }
const linkedLesson = () => readLesson(location.hash)
export default function MatrixPlayground({ backHref, credit }: { backHref?: string; credit?: Credit }) {
  const [lesson, setLesson] = useState(linkedLesson)
  const [fullscreen, setFullscreen] = useState(false)
  const [trace, setTrace] = useState(false)
  const [controlsOpen, setControlsOpen] = useState(true)
  const [a, setA] = useState<Matrix>(initial),
    [x, setX] = useState<Vec>(input)
  const trimmed = useRef<{ a: Matrix; x: Vec } | undefined>(undefined)
  const [swapped, setSwapped] = useState(false)
  const [plot, setPlot] = useState<Plot>('Both')
  const [motionEnabled] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const panels = plot === 'Rows' ? [0] : plot === 'Columns' ? [1] : swapped ? [1, 0] : [0, 1]
  const [ratio, setRatio] = useState(50)
  const [rotate, setRotate] = useState(motionEnabled)
  const [showHint, setShowHint] = useState(
    () => !location.hash && matchMedia('(pointer:coarse) and (orientation:portrait)').matches,
  )
  useEffect(() => {
    if (!showHint) return
    const timeout = window.setTimeout(() => setShowHint(false), 5200)
    return () => window.clearTimeout(timeout)
  }, [showHint])
  const interacted = useRef(false)
  function interact() {
    if (interacted.current) return
    interacted.current = true
    document.dispatchEvent(new Event('playground:interact'))
  }
  const layoutQuery = '(max-aspect-ratio: 1/1), (max-width: 499px)'
  const [stacked, setStacked] = useState(() => matchMedia(layoutQuery).matches)
  const dimensions = [a[0].length, a.length]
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
  const [hideNull, setHideNull] = useState(false)
  const [layers, setLayers] = useState(defaultLayers)
  const dots = multiply && layers.dots,
    mapping = multiply && layers.basis
  const mode = !multiply
    ? 'Matrix only'
    : mapping
      ? 'Basis mapping'
      : dots
        ? 'Dot products'
        : 'Projection'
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
  const [editing, setEditing] = useState<Focus | null>(null)
  const [captured, setCaptured] = useState(false)
  // Announce only the net change at release, even if a drag crosses several snap targets.
  const [dragStartRank, setDragStartRank] = useState<number | null>(null)
  const rows3D = !lesson && rotate && plot !== 'Columns' && dimensions[0] === 3
  const columns3D = !lesson && rotate && plot !== 'Rows' && dimensions[1] === 3
  // The local column-drag recording choreographs one continuous camera turn.
  const filming =
    import.meta.env.DEV &&
    (window as Window & { playgroundRecorder?: { orbitRate?: number } }).playgroundRecorder?.orbitRate
  const editingEntry = controlsOpen && editorOpen ? editing : null
  const paused = !filming && (captured || !!editingEntry || (controlsOpen && editorOpen && overEntry))
  const orbit = useAutoOrbit(rows3D, columns3D, paused, setCams, filming || 0)
  const recorderActive = useRef(false)
  const [version, setVersion] = useState(0)
  const [replay, setReplay] = useState(0)
  const [m, n] = [a.length, a[0].length]
  const { sides, rank } = spaces(a)
  const planeSide = rank === 1 || rank === 2 ? panels.find((side) => (side ? m : n) === 3) : undefined
  function leavePlaneView() {
    setCams((cameras) => cameras.map((cam) => (cam.planeOnly ? { ...cam, planeOnly: false } : cam)))
  }
  const committedRank = dragStartRank ?? rank
  const previous = useRef(rank)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const before = previous.current
    previous.current = committedRank
    if (committedRank === before) return
    setNotice('Rank changed from ' + before + ' to ' + committedRank)
    const timer = setTimeout(() => setNotice(''), 2750)
    return () => clearTimeout(timer)
  }, [committedRank])
  const cols = transpose(a),
    b = product(a, x)
  // A transient interaction takes visual priority over a pinned comparison.
  const focus = editingEntry ?? hot ?? fixed ?? {}
  const resetFocus = () => {
    setFixed(null)
    setEditing(null)
    hover(null)
  }
  const pin = (f: Focus | null) => {
    if (f?.x && f.col === undefined) return
    setFixed(f)
  }
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape' || document.querySelector('.share-manual:popover-open')) return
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
    frozenAddition.current = false
    history.record(snapshot())
    trimmed.current = undefined
    setPlot('Both')
    setSwapped(false)
    setRatio(50)
    setRotate(motionEnabled)
    setMultiply(false)
    setTrace(false)
    setHideNull(false)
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
  // Remounting a plot, or a zero coefficient becoming nonzero, must join
  // the existing addition instead of starting an independent animation.
  const frozenAddition = useRef(false)
  const additionStart = useRef<number | null>(null)
  const steps = mapping ? sceneX.map(Boolean).join() : ''
  function additionAnimations() {
    return (
      split.current
        ?.getAnimations({ subtree: true })
        .filter(
          (animation) =>
            animation instanceof CSSAnimation &&
            ['matrix-add', 'matrix-sum'].includes(animation.animationName),
        ) ?? []
    )
  }
  function finishAddition() {
    if (additionStart.current === null) return
    for (const animation of additionAnimations()) animation.finish()
    additionStart.current = null
  }
  useLayoutEffect(() => {
    const now = document.timeline.currentTime
    additionStart.current =
      !frozenAddition.current && mapping && motionEnabled && typeof now === 'number' ? now : null
  }, [mapping, motionEnabled, replay, version, m, n])
  useLayoutEffect(() => {
    if (!mapping || !motionEnabled) return
    for (const animation of additionAnimations()) {
      if (additionStart.current === null) animation.finish()
      else animation.startTime = additionStart.current
    }
  }, [mapping, replay, version, m, n, steps, plot, lesson, motionEnabled])
  const geometry = preview ? spaces(sceneA) : { sides, rank }
  function snapshot() {
    return {
      a,
      x,
      trace,
      trimmed: trimmed.current,
      example,
      multiply,
      layers,
      hideNull,
      fixedRange,
      plot,
      swapped,
      ratio,
      cams,
    }
  }
  const [history] = useState(() => new EditHistory<ReturnType<typeof snapshot>>())
  function applySnapshot(state: SceneState & { trimmed?: typeof trimmed.current }) {
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
    finishTransition()
    resetFocus()
    setNotice('')
    previous.current = spaces(state.a).rank
    trimmed.current = state.trimmed
    setTrace(!!state.trace)
    setA(state.a)
    setX(state.x)
    setExample(state.example)
    setMultiply(state.multiply)
    setLayers(state.layers)
    setHideNull(!!state.hideNull)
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
  // Snapshot links open at the exact shared angle. Manual orbit stays
  // available and the viewer can resume rotation from the View menu.
  const openLink = useEffectEvent(() => {
    const animation = linkedLesson()
    if (animation) {
      finishTransition()
      setControlsOpen(true)
      setPanel(null)
      setLesson(animation)
      return
    }
    setLesson(null)
    if (!location.hash.startsWith('#v1=')) return
    const saved = readShare(location.hash)
    if (!saved) {
      setNotice('This view link is invalid.')
      return
    }
    frozenAddition.current = true
    applySnapshot(saved)
    setControlsOpen(true)
    setPanel(null)
    setRotate(false)
    setVersion((v) => v + 1)
  })
  useEffect(() => {
    openLink()
    const onHashChange = () => openLink()
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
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
      recorderActive.current = true
      const state = frameState(frame)
      flushSync(() => {
        applySnapshot(state)
        setControlsOpen(frame.controlsOpen ?? true)
        setPanel(frame.panel ?? null)
        setHot(frame.focus ?? null)
      })
    }
    return () => {
      recorderActive.current = false
      delete recorder.seek
    }
  }, [])
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        lesson ||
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
  }, [lesson])
  function loadExample(next: Example) {
    interact()
    setNotice('')
    frozenAddition.current = false
    history.record(snapshot())
    trimmed.current = undefined
    setTrace(false)
    setHideNull(false)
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
    if (stacked) setPanel(null)
    setVersion((v) => v + 1)
  }
  function chooseView(name: (typeof viewNames)[number]) {
    interact()
    resetFocus()
    leavePlaneView()
    frozenAddition.current = false
    if (name !== mode) {
      setFixedRange(plotRange(a, x, name !== 'Matrix only', name === 'Basis mapping'))
    }
    if (name === 'Matrix only') setTrace(false)
    setMultiply(name !== 'Matrix only')
    setLayers({
      ...defaultLayers,
      dots: name === 'Matrix only' || name === 'Dot products',
      basis: name === 'Basis mapping',
      projection: name === 'Projection',
    })
  }
  function leaveExample() {
    if (layers.projection) {
      setLayers(defaultLayers)
    }
    setExample(null)
  }
  function resize(rows: number, columns: number) {
    interact()
    history.record(snapshot())
    leaveExample()
    setNotice('')
    if (columns !== 2) setTrace(false)
    const next = resizeEntries(a, x, rows, columns, trimmed.current)
    trimmed.current = next.stored
    setTrace(false)
    setA(next.a)
    setX(next.x)
    setFixedRange(plotRange(next.a, next.x, multiply, mapping))
    resetFocus()
    setCams([home, home])
  }
  function edit(side: number, index: number, v: Vec) {
    const current = index === -1 ? x : (side ? cols : a)[index]
    if (v.every((value, j) => value === current[j])) return
    interact()
    history.record(snapshot(), true)
    if (index === -1) setX(v)
    else {
      leaveExample()
      setA((old) => replaceVector(old, side, index, v))
    }
  }
  const dock = {
    credit,
    backHref,
    fullscreen,
    setFullscreen,
    open: controlsOpen,
    setOpen: setControlsOpen,
  }
  if (lesson) {
    function close() {
      setLesson(null)
      setControlsOpen(true)
      if (linkedLesson())
        window.history.replaceState(window.history.state, '', location.pathname + location.search)
    }
    return (
      <RowSpanLesson
        key={lesson.id + '/' + lesson.time}
        dock={dock}
        mode={lesson.id}
        initialTime={lesson.time}
        autoplay={lesson.time === undefined && (motionEnabled || !linkedLesson())}
        close={close}
        interact={interact}
        explore={(state) => {
          interact()
          history.record(snapshot())
          frozenAddition.current = true
          applySnapshot(state)
          setVersion((v) => v + 1)
          setPanel('editor')
          setRotate(false)
          close()
        }}
      />
    )
  }
  const paths = trace && multiply && n === 2 ? circleTrace(sceneA, sceneX) : null
  const focused = focus.row !== undefined || focus.rows?.length || focus.col !== undefined || focus.x
  const link = { focus, setHover: hover, setEditing, pin, fixed }
  return (
    <main
      id="matrix-playground"
      onGotPointerCapture={(event) => {
        setCaptured(true)
        if ((event.target as Element).matches('svg.plot')) setDragStartRank(rank)
      }}
      onLostPointerCapture={() => {
        setCaptured(false)
        setDragStartRank(null)
      }}
      onPointerDownCapture={(event) => {
        if (panel && !editorOpen && !toolbar.current?.contains(event.target as Node)) setPanel(null)
        setShowHint(false)
        history.begin()
        if (preview) finishTransition()
        if ((event.target as Element).closest('.plot,.equation')) finishAddition()
      }}
      onFocusCapture={(event) => {
        history.begin()
        if (event.target instanceof HTMLInputElement) finishAddition()
      }}
      onKeyDownCapture={(e) => {
        if (preview) finishTransition()
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') history.begin()
      }}
      className={[dots ? 'dots' : '', focused ? 'focused' : ''].join(' ')}
    >
      <PlaygroundDock getHash={() => shareHash(snapshot())} {...dock}>
        <div ref={toolbar} className="toolbar" role="group" aria-label="Playground controls">
          <button
            className="editor-toggle"
            aria-expanded={editorOpen}
            aria-controls="editor"
            onClick={() => togglePanel('editor')}
          >
            <svg className="tool-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M5 2H2v16h3M15 2h3v16h-3" stroke="currentColor" strokeLinecap="round" />
              <path
                d="M6 6h2.5v2.5H6zm5.5 0H14v2.5h-2.5zM6 11.5h2.5V14H6zm5.5 0H14V14h-2.5z"
                fill="currentColor"
              />
            </svg>
            <span>Matrix</span>
            <ChevronDown className="chevron" />
          </button>
          <button
            className="examples-toggle"
            aria-expanded={panel === 'examples'}
            onClick={() => togglePanel('examples')}
          >
            <LayoutGrid className="tool-icon" aria-hidden="true" />
            Examples
            <ChevronDown className="chevron" />
          </button>
          <button
            className="view-toggle"
            aria-expanded={panel === 'view'}
            onClick={() => togglePanel('view')}
          >
            <Layers className="tool-icon" aria-hidden="true" />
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
              {exampleGroups.map((column) => (
                <div key={column[0]}>
                  {column.map((group) => (
                    <section key={group} aria-label={group}>
                      <div className="menu-label">{group}</div>
                      {examples
                        .filter((item) => item.group === group)
                        .map((item) => (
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
                    </section>
                  ))}
                </div>
              ))}
            </div>
          )}
          {panel === 'view' && (
            <div className="popup views" role="group" aria-label="View options">
              <div className="menu-label">Layout</div>
              <div className="plot-switch" role="group" aria-label="Visible plots">
                {(['Both', 'Rows', 'Columns'] as const).map((name) => (
                  <button
                    key={name}
                    aria-current={plot === name || undefined}
                    onClick={() => {
                      interact()
                      leavePlaneView()
                      setPlot(name)
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div className="menu-label">Interpretation</div>
              <div className="plot-switch" role="group" aria-label="Interpretation">
                {viewNames
                  .filter((name) => name !== 'Projection' || example?.layer === 'projection')
                  .map((name) => (
                    <button
                      key={name}
                      aria-current={mode === name || undefined}
                      onClick={() => chooseView(name)}
                    >
                      {name === 'Basis mapping' ? 'Basis paths' : name}
                    </button>
                  ))}
              </div>
              <div className="view-toggles" role="group" aria-label="Overlays">
                <button
                  aria-pressed={!hideNull}
                  title="Show the null space and left null space"
                  onClick={() => {
                    interact()
                    history.record(snapshot())
                    setHideNull(!hideNull)
                  }}
                >
                  Null spaces
                </button>
                {n === 2 && (
                  <button
                    aria-pressed={trace}
                    title="Map the circle through x and its image through Ax"
                    onClick={() => {
                      interact()
                      history.record(snapshot())
                      if (!trace) {
                        setMultiply(true)
                        leavePlaneView()
                      }
                      setTrace(!trace)
                    }}
                  >
                    Trace circle
                  </button>
                )}
              </div>
              {panels.some((i) => dimensions[i] === 3) && (
                <div className="view-toggles" role="group" aria-label="Camera">
                  <div className="menu-label">Camera</div>
                  <button aria-pressed={rotate} onClick={() => setRotate((value) => !value)}>
                    Auto rotate
                  </button>
                  {planeSide !== undefined && (
                    <button
                      aria-pressed={!!cams[planeSide].planeOnly}
                      onClick={() => {
                        interact()
                        resetFocus()
                        setPlot(planeSide ? 'Columns' : 'Rows')
                        setCams((prev) =>
                          prev.map((cam, side) =>
                            side === planeSide
                              ? cam.planeOnly
                                ? { ...cam, planeOnly: false }
                                : { ...home, planeOnly: true }
                              : cam,
                          ),
                        )
                        setPanel(null)
                      }}
                    >
                      Plane only
                    </button>
                  )}
                </div>
              )}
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
                <button
                  onClick={() => {
                    frozenAddition.current = false
                    setReplay((v) => v + 1)
                  }}
                >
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
              if (e.pointerType !== 'touch')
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
        {showHint && controlsOpen && !panel && (
          <span className="drag-hint">Drag a vector to change both views</span>
        )}
        {panels.map((i, position) => {
          const { basis, complement } = geometry.sides[i]
          const ambient = i ? m : n
          const shown = [true, complement.length > 0 && (!hideNull || !!cams[i].planeOnly)]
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
                  path: paths?.[i],
                  autoRotate: filming && ambient !== 3 ? undefined : orbit,
                  interact,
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
                  hideNull,
                  animateRank: motionEnabled && !recorderActive.current,
                  liveBasis: sides[i].basis,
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
              {!(cams[i].planeOnly && planeSide === i) && (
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
              )}
            </div>
          )
        })}
      </div>
    </main>
  )
}
