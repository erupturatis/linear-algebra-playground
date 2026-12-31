import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointer,
} from 'react'
import { flushSync } from 'react-dom'
import type { Panel, Plot, PlaygroundFrame } from './playback'
import {
  Maximize2,
  Minimize2,
  ChevronDown,
  ArrowLeftRight,
  Minus,
  Plus,
  Ellipsis,
  Undo2,
  Redo2,
  Play,
  LayoutGrid,
  Layers,
} from 'lucide-react'
import 'katex/dist/katex.min.css'
import { readShare, shareHash, type SceneState } from './share'
import { dimensionFrame, smooth } from './dimensionMotion'
import { useDiagramFade } from './useDiagramFade'
import { useAutoOrbit } from './useAutoOrbit'
import { EditHistory } from './editHistory'
import { RowSpanLesson } from './RowSpanLesson'
import { frameState, readLesson } from './lessons'
import {
  defaultPlot,
  diagramSpaces,
  subjectOf,
  sceneView,
  orthogonalProjector,
  type Subject,
} from './views'
import { circleTrace } from './motions'
import { Scene } from './Scene'
import { MatrixBox, MathText, cameraDefault, coord, type Focus } from './shared'
import {
  isEntry,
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
import { openingExample, type Example } from './presets'
import { ExamplesMenu, ViewMenu } from './ExplorerMenus'
import './styles.css'
import { PlaygroundDock, type Credit } from './ControlsDrawer'

function CircleKey({
  output,
  joint,
  sameCircle,
  x,
}: {
  output: boolean
  joint: boolean
  sameCircle: boolean
  x: Vec
}) {
  if (joint && x.every((k) => !k)) return <span>Input and image at the origin</span>
  if (sameCircle) return <span className="shared-circle">Coincident circles</span>
  return (
    <>
      {!output && <span className="input-circle">Input circle</span>}
      {(output || joint) && <span className="output">Image under A</span>}
    </>
  )
}

const { a: initial, x: input } = openingExample
const startCamera = { ...cameraDefault, ...openingExample.camera }
const openingHint = 'Drag r₃ off the plane to change both spaces.'
const shapeNames = [
  ['Row space', 'Null space'],
  ['Column space', 'Left null space'],
]
const linkedLesson = () => readLesson(location.hash)
export default function MatrixPlayground({ backHref, credit }: { backHref?: string; credit?: Credit }) {
  const [lesson, setLesson] = useState(linkedLesson)
  const [fullscreen, setFullscreen] = useState(false)
  const [subject, applySubject] = useState<Subject>('matrix')
  const [lastTransform, setLastTransform] = useState<'transform' | 'circle'>('transform')
  const [spinCircle, setSpinCircle] = useState(false)
  function setSubject(next: Subject) {
    setSpinCircle(false)
    applySubject(next)
    if (next === 'transform' || next === 'circle') setLastTransform(next)
  }
  const trace = subject === 'circle'
  const [controlsOpen, setControlsOpen] = useState(true)
  const [a, setA] = useState<Matrix>(initial),
    [x, setX] = useState<Vec>(input)
  // The moving input can be caught at the exact displayed point, including
  // after expanding the output panel and restoring both plots.
  useLayoutEffect(() => {
    if (!spinCircle || !trace || lesson) return
    const radius = Math.hypot(...x)
    const phase = Math.atan2(x[1], x[0])
    const start = performance.now()
    let frame: number
    function step(now: number) {
      const angle = phase + (1.35 * (now - start)) / 1000
      setX([radius * Math.cos(angle), radius * Math.sin(angle)])
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [spinCircle, trace, lesson])
  const trimmed = useRef<{ a: Matrix; x: Vec } | undefined>(undefined)
  const [swapped, setSwapped] = useState(false)
  const [plot, setPlot] = useState<Plot>('Both')
  const [motionEnabled] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const joint = plot === 'Joint'
  const panels = joint || plot === 'Rows' ? [0] : plot === 'Columns' ? [1] : swapped ? [1, 0] : [0, 1]
  const [ratio, setRatio] = useState(50)
  const [rotate, setRotate] = useState(motionEnabled)
  const [hint, setHint] = useState(() => (location.hash ? '' : openingHint))
  useEffect(() => {
    if (!hint) return
    const timeout = window.setTimeout(() => setHint(''), 5000)
    return () => window.clearTimeout(timeout)
  }, [hint])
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
  const fadeDiagram = useDiagramFade(split, motionEnabled)
  useEffect(() => {
    const query = matchMedia(layoutQuery)
    const update = () => setStacked(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [layoutQuery])
  const minPanel = stacked ? 235 : 322
  const [canResize, setCanResize] = useState(true)
  useLayoutEffect(() => {
    const el = split.current
    if (!el) return
    const update = () => setCanResize((stacked ? el.clientHeight : el.clientWidth) > 2 * minPanel)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [stacked, minPanel, lesson])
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
  const [hideNull, setHideNull] = useState(false)
  const multiply = subject !== 'matrix'
  const dots = subject === 'dots'
  const mapping = subject === 'basis'
  const projector = subject === 'transform' && orthogonalProjector(a)
  const [example, setExample] = useState<Example | null>(openingExample)
  // Editing a coefficient clears the menu checkmark, but not the restore target.
  const [sourceExample, setSourceExample] = useState<Example | null>(openingExample)
  const home = cameraDefault
  const [cams, setCams] = useState([startCamera, startCamera])
  const [liftFade, setLiftFade] = useState<[number, number]>([1, 1])
  const liftFrame = useRef(0)
  const [dimension, setDimension] = useState<ReturnType<typeof dimensionFrame> | null>(null)
  useEffect(() => () => cancelAnimationFrame(liftFrame.current), [])
  const [paneReveal, setPaneReveal] = useState<{ dir: 'from-left' | 'from-right'; u: number } | null>(
    null,
  )
  const revealFrame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(revealFrame.current), [])
  const [fixedRange, setFixedRange] = useState(() => plotRange(initial, input, false))
  function fitPlots() {
    setFixedRange(plotRange(a, x, multiply, mapping, trace))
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
  const [pinching, setPinching] = useState(false)
  const [captured, setCaptured] = useState(false)
  // Announce only the net change at release, even if a drag crosses several snap targets.
  const [dragStartRank, setDragStartRank] = useState<number | null>(null)
  const rows3D = !lesson && rotate && plot !== 'Columns' && dimensions[0] === 3
  const columns3D = !lesson && rotate && !joint && plot !== 'Rows' && dimensions[1] === 3
  // The local column-drag recording choreographs one continuous camera turn.
  const filming =
    import.meta.env.DEV &&
    (window as Window & { playgroundRecorder?: { orbitRate?: number } }).playgroundRecorder?.orbitRate
  const editingEntry = controlsOpen && editorOpen ? editing : null
  const paused =
    !filming && (pinching || captured || !!editingEntry || (controlsOpen && editorOpen && overEntry))
  const orbit = useAutoOrbit(rows3D, columns3D, paused, setCams, filming || 0)
  const recorderActive = useRef(false)
  const rankTiming = useRef<PlaygroundFrame['rankTiming']>(undefined)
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
    setNotice('Rank ' + before + ' → ' + committedRank)
    const timer = setTimeout(() => setNotice(''), 2000)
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
  const pin = (f: Focus | null, toggle = false) => {
    if (f?.x && f.col === undefined) return
    setFixed((previous) =>
      toggle &&
      f &&
      previous &&
      (f.row !== undefined || f.col !== undefined) &&
      f.row === previous.row &&
      f.col === previous.col &&
      f.x === previous.x
        ? null
        : f,
    )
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
    loadExample(openingExample)
    setSwapped(false)
    setRatio(50)
    setRotate(motionEnabled)
    setLastTransform('transform')
    setHideNull(false)
    setHint(openingHint)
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
  const sceneA = dimension?.a ?? preview?.a ?? a
  const sceneX = dimension?.x ?? preview?.x ?? x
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
  const geometry = preview || dimension ? spaces(sceneA) : { sides, rank }
  function snapshot() {
    return {
      a,
      x,
      trace,
      trimmed: trimmed.current,
      sourceExample,
      rotate,
      lastTransform,
      example,
      multiply,
      layers: { dots, basis: mapping, projection: projector && example?.layer === 'projection' },
      hideNull,
      fixedRange,
      plot,
      swapped,
      ratio,
      cams,
    }
  }
  const [history] = useState(() => new EditHistory<ReturnType<typeof snapshot>>())
  function applySnapshot(
    state: SceneState & { sourceExample?: Example | null; trimmed?: typeof trimmed.current },
  ) {
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
    finishTransition()
    stopCameraMotion()
    resetFocus()
    setNotice('')
    previous.current = spaces(state.a).rank
    trimmed.current = state.trimmed
    setSubject(subjectOf(state))
    setA(state.a)
    setX(state.x)
    setExample(state.example)
    setSourceExample(state.sourceExample ?? state.example)
    setHint('')
    setHideNull(!!state.hideNull)
    setFixedRange(state.fixedRange)
    setPlot(state.plot)
    setSwapped(state.swapped)
    setRatio(state.ratio)
    setCams(state.cams)
  }
  function restore(redo: boolean) {
    const state = history.step(snapshot(), redo)
    if (!state) return
    applySnapshot(state)
    setRotate(state.rotate)
    setLastTransform(state.lastTransform)
    setVersion((v) => v + 1)
  }
  const restoreShortcut = useEffectEvent(restore)
  // Snapshot links open at the exact shared angle. Manual orbit stays
  // available and the viewer can resume rotation from More controls.
  const openLink = useEffectEvent(() => {
    const animation = linkedLesson()
    if (animation) {
      stopCameraMotion()
      setSpinCircle(false)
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
    rankTiming.current = undefined
    recorderActive.current = false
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
      // Continuous takes retain the same rank transitions as a live edit.
      recorderActive.current = !frame.continuous
      rankTiming.current = frame.rankTiming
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
      restoreShortcut(event.shiftKey)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [lesson])
  function stopCameraMotion() {
    cancelAnimationFrame(liftFrame.current)
    liftFrame.current = 0
    setDimension(null)
    cancelAnimationFrame(revealFrame.current)
    setLiftFade([1, 1])
    setPaneReveal(null)
  }
  function loadExample(next: Example) {
    if (m !== next.a.length || n !== next.x.length || plot !== defaultPlot(next.subject, next.a))
      fadeDiagram()
    stopCameraMotion()
    interact()
    setNotice('')
    frozenAddition.current = false
    history.record(snapshot())
    trimmed.current = undefined
    setSubject(next.subject)
    setPlot(defaultPlot(next.subject, next.a))
    setA(next.a)
    setX(next.x)
    const range = plotRange(
      next.a,
      next.x,
      next.subject !== 'matrix',
      next.subject === 'basis',
      next.subject === 'circle',
    )
    setFixedRange(range)
    if (
      example &&
      example !== next &&
      m === next.a.length &&
      n === next.x.length &&
      next.subject === subject &&
      plot === defaultPlot(next.subject, next.a) &&
      cams.every((c) => c.zoom === 1)
    ) {
      transitionTo(next.a, next.x, range)
    }
    const rank = spaces(next.a).rank
    previous.current = rank
    setExample(next)
    setSourceExample(next)
    setHint(motionEnabled ? next.hint : (next.stillHint ?? next.hint))
    resetFocus()
    const start = next.camera ? { ...home, ...next.camera } : home
    setCams([start, start])
    setPanel(null)
    setVersion((v) => v + 1)
  }
  function chooseView(next: Subject) {
    interact()
    resetFocus()
    leavePlaneView()
    frozenAddition.current = false
    if (subject !== next) {
      // A perspective changes the drawing, never the chosen diagram. Keep
      // its framing unless new content needs more room.
      const needed = plotRange(a, x, next !== 'matrix', next === 'basis', next === 'circle')
      setFixedRange((current) => Math.max(current, needed))
      setSubject(next)
    }
    setPanel(null)
  }
  function choosePlot(next: Plot) {
    interact()
    resetFocus()
    leavePlaneView()
    setPanel(null)
    cancelAnimationFrame(revealFrame.current)
    if (joint !== (next === 'Joint')) fadeDiagram()
    if (motionEnabled && next === 'Both' && (plot === 'Columns' || plot === 'Rows')) {
      const dir = (plot === 'Columns') !== swapped ? 'from-left' : 'from-right'
      setPaneReveal({ dir, u: 0 })
      const t0 = performance.now()
      const duration = 850
      const step = (now: number) => {
        const p = Math.max(0, Math.min(1, (now - t0) / duration))
        const u = p * p * p * (p * (p * 6 - 15) + 10)
        if (p >= 1) setPaneReveal(null)
        else {
          setPaneReveal({ dir, u })
          revealFrame.current = requestAnimationFrame(step)
        }
      }
      revealFrame.current = requestAnimationFrame(step)
    } else {
      setPaneReveal(null)
    }
    setPlot(next)
  }
  function resize(rows: number, columns: number) {
    setSpinCircle(false)
    interact()
    history.record(snapshot())
    setExample(null)
    setNotice('')
    const prevM = a.length
    const prevN = a[0].length
    if (joint && rows !== columns) {
      fadeDiagram()
      setPlot('Both')
    }
    if (trace && columns !== 2) setSubject('transform')
    const next = resizeEntries(a, x, rows, columns, trimmed.current)
    trimmed.current = next.stored
    setA(next.a)
    setX(next.x)
    const range = plotRange(next.a, next.x, multiply, mapping, trace)
    setFixedRange(range)
    resetFocus()
    stopCameraMotion()
    const liftedLeft = prevN < 3 && columns === 3
    const liftedRight = prevM < 3 && rows === 3
    const lowerLeft = prevN === 3 && columns === 2
    const lowerRight = prevM === 3 && rows === 2
    const default3d = { angle: 0.48, tilt: 0.34, zoom: 1.15 }
    const target = [
      liftedLeft ? (prevM === 3 ? cams[1] : default3d) : lowerLeft ? home : cams[0],
      liftedRight ? (prevN === 3 ? cams[0] : default3d) : lowerRight ? home : cams[1],
    ]
    setCams(target)
    if (!motionEnabled || !(liftedLeft || liftedRight || lowerLeft || lowerRight)) return

    const before = { a, x, range: fixedRange, cams, trace }
    const after = { ...next, range, cams: target, trace: trace && columns === 2 }
    const lifting = liftedLeft || liftedRight
    const t0 = performance.now()
    const duration = lifting ? 1450 : 1050
    const step = (now: number) => {
      const ms = Math.max(0, now - t0)
      const p = Math.min(1, ms / duration)
      // Finish flattening the old scene before fading up the 2D grid.
      const fade = lifting ? smooth(ms / 720)
        : p < 1 ? 1 - smooth(p) : smooth((ms - duration) / 320)
      setLiftFade([liftedLeft || lowerLeft ? fade : 1, liftedRight || lowerRight ? fade : 1])
      setDimension(p < 1 ? dimensionFrame(before, after, p) : null)
      liftFrame.current = p < 1 || fade < 1 ? requestAnimationFrame(step) : 0
    }
    step(t0)
  }
  // Keep the first finger's edits live, but defer the undo checkpoint until
  // release. A second finger can then take over without consuming undo/redo.
  const touch = useRef<{
    start: ReturnType<typeof snapshot>
    side: number
    points: Map<number, Vec>
    distance: number
    edited: boolean
  } | null>(null)
  function separation(points: Map<number, Vec>) {
    const [[x1, y1], [x2, y2]] = points.values()
    return Math.max(1, Math.hypot(x1 - x2, y1 - y2))
  }
  function touchStart(e: ReactPointer, side: number) {
    if (e.pointerType !== 'touch') return
    if (e.isPrimary) {
      if (!(e.target as Element).closest('svg.plot')) return
      const points = new Map([[e.pointerId, [e.clientX, e.clientY]]])
      touch.current = { start: snapshot(), side, points, distance: 0, edited: false }
      return
    }
    const gesture = touch.current
    if (!gesture) return
    e.stopPropagation()
    if (gesture.distance) return
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture.points.set(e.pointerId, [e.clientX, e.clientY])
    gesture.distance = separation(gesture.points)
    setPinching(true)
    interact()
    const { start } = gesture
    setA(start.a)
    setX(start.x)
    setExample(start.example)
    setCams(start.cams)
    hover(null)
  }
  function touchMove(e: ReactPointer) {
    const gesture = touch.current
    if (!gesture?.points.has(e.pointerId)) return
    gesture.points.set(e.pointerId, [e.clientX, e.clientY])
    if (!gesture.distance) return
    e.stopPropagation()
    if (gesture.points.size !== 2) return
    const { start, side, points, distance } = gesture
    const zoom = Math.max(0.02, Math.min(50, (start.cams[side].zoom * separation(points)) / distance))
    setCams(start.cams.map((cam, i) => (side === i ? { ...cam, zoom } : cam)))
  }
  function touchEnd(e: ReactPointer) {
    const gesture = touch.current
    if (!gesture?.points.delete(e.pointerId)) return
    if (gesture.distance) e.stopPropagation()
    if (gesture.points.size) return
    if (!gesture.distance && gesture.edited) history.record(gesture.start)
    touch.current = null
    setPinching(false)
    orbit?.pause()
  }
  function edit(side: number, index: number, v: Vec) {
    const current = index === -1 ? x : (side ? cols : a)[index]
    if (!v.every(isEntry) || v.every((value, j) => value === current[j])) return
    interact()
    if (touch.current) touch.current.edited = true
    else history.record(snapshot(), true)
    if (index === -1) setX(v)
    else {
      setExample(null)
      const next = replaceVector(a, side, index, v)
      if (cams.some((cam) => cam.planeOnly)) {
        const { rank } = spaces(next)
        if (rank !== 1 && rank !== 2) leavePlaneView()
      }
      setA(next)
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
  const view = sceneView(subject, plot, sceneA, geometry.sides, paths?.[1])
  const sceneB = dimension?.b ?? (preview ? product(sceneA, sceneX) : b)
  const focused = focus.row !== undefined || focus.rows?.length || focus.col !== undefined || focus.x
  const link = { focus, setHover: hover, setEditing, pin: (f: Focus) => pin(f, true), fixed }
  return (
    <main
      id="matrix-playground"
      onGotPointerCapture={(event) => {
        if (!event.isPrimary) return
        setCaptured(true)
        if ((event.target as Element).matches('svg.plot')) setDragStartRank(rank)
      }}
      onLostPointerCapture={(event) => {
        if (!event.isPrimary) return
        setCaptured(false)
        setDragStartRank(null)
      }}
      onPointerDownCapture={(event) => {
        if ((event.target as Element).closest('.plot, .equation')) setSpinCircle(false)
        // An immediately following toolbar action (e.g. Replay addition)
        // needs stable targets, even if the second panel just slid in.
        if (paneReveal && (event.target as Element).closest('.toolbar, .divider')) {
          cancelAnimationFrame(revealFrame.current)
          setPaneReveal(null)
        }
        if (liftFrame.current) stopCameraMotion()
        if (panel && !editorOpen && !toolbar.current?.contains(event.target as Node)) setPanel(null)
        setHint('')
        history.begin()
        if (preview) finishTransition()
        if ((event.target as Element).closest('.plot,.equation')) finishAddition()
      }}
      onFocusCapture={(event) => {
        history.begin()
        if (event.target instanceof HTMLInputElement) finishAddition()
      }}
      onKeyDownCapture={(e) => {
        setHint('')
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
          {panel === 'examples' && <ExamplesMenu current={example} load={loadExample} />}
          {panel === 'view' && (
            <ViewMenu
              {...{ subject, lastTransform, plot, chooseView, choosePlot }}
              inputs={n}
              outputs={m}
            />
          )}
          {panel === 'settings' && (
            <div className="popup settings" role="group" aria-label="More controls">
              <div className="view-toggles">
                <button
                  aria-pressed={!hideNull}
                  onClick={() => {
                    interact()
                    history.record(snapshot())
                    setHideNull(!hideNull)
                  }}
                >
                  Null spaces
                </button>
                {trace && (
                  <button
                    aria-pressed={spinCircle}
                    disabled={!x.some(Boolean)}
                    onClick={() => {
                      setSpinCircle(!spinCircle)
                      setPanel(null)
                    }}
                  >
                    Animate circle
                  </button>
                )}
                {panels.some((i) => dimensions[i] === 3) && (
                  <button aria-pressed={rotate} onClick={() => setRotate((v) => !v)}>
                    Auto rotate
                  </button>
                )}
              </div>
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
              <div className="history-actions">
                <button disabled={!history.canUndo} onClick={() => restore(false)}>
                  <Undo2 /> Undo
                </button>
                <button disabled={!history.canRedo} onClick={() => restore(true)}>
                  <Redo2 /> Redo
                </button>
              </div>
              {sourceExample && (
                <button onClick={() => loadExample(sourceExample)}>Restore example</button>
              )}
              <button onClick={reset}>Reset playground</button>
              {credit?.guideId && !fullscreen && (
                <button
                  onClick={() => {
                    // The URL fragment belongs to the current matrix or lesson.
                    const guide = document.getElementById(credit.guideId!)
                    setPanel(null)
                    guide?.focus({ preventScroll: true })
                    guide?.scrollIntoView()
                  }}
                >
                  About this playground
                </button>
              )}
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
                  <div className="dimension-count">
                    <button
                      disabled={count === 1}
                      aria-label={i ? 'Remove column' : 'Remove row'}
                      onClick={() => adjust(-1)}
                    >
                      <Minus />
                    </button>
                    <output aria-label={title}>{count}</output>
                    <button
                      disabled={count === 3}
                      aria-label={i ? 'Add column' : 'Add row'}
                      onClick={() => adjust(1)}
                    >
                      <Plus />
                    </button>
                  </div>
                </div>
              )
            })}
            <div className="shape-summary">
              <span className="mapping-size" aria-label={n + ' inputs, ' + m + ' outputs'}>
                {coord(n)} → {coord(m)}
              </span>
              <span className="rank" aria-live="polite">
                Rank <strong key={rank}>{rank}</strong>
              </span>
            </div>
          </div>
          <div
            className="equation"
            onPointerOver={(e) => {
              if (e.pointerType !== 'touch')
                setOverEntry(!!(e.target as Element).closest('input,button'))
            }}
            onPointerLeave={() => setOverEntry(false)}
          >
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
        onPointerMoveCapture={touchMove}
        onPointerUpCapture={touchEnd}
        onPointerCancelCapture={touchEnd}
        style={
          stacked
            ? { gridTemplateRows: tracks, overflow: paneReveal ? 'hidden' : undefined }
            : { gridTemplateColumns: tracks, overflow: paneReveal ? 'hidden' : undefined }
        }
      >
        {hint && controlsOpen && !panel && (
          <span className="drag-hint" role="status">
            {hint
              .split(/(\bAx\b|\bx\b|[rc][₁₂₃])/u)
              .map((part, i) => (i % 2 ? <i key={i}>{part}</i> : part))}
          </span>
        )}
        {panels.map((i, position) => {
          const spacesMode = subject === 'matrix' || cams[i].planeOnly
          const {
            basis,
            complement,
            visible: shown,
            merged,
          } = diagramSpaces(
            spacesMode ? 'matrix' : subject,
            plot,
            i,
            geometry.sides,
            hideNull && !cams[i].planeOnly,
          )
          const ambient = i ? m : n
          const solo = panels.length === 1
          const expandLabel = solo ? 'Restore both panels' : i ? 'Expand columns' : 'Expand rows'
          const common = spacesMode && joint && !view.joint?.columnBasis
          const crossed = spacesMode && shown[1] && view.joint?.crossed
          const inv = paneReveal ? 1 - paneReveal.u : 0
          const direction = paneReveal?.dir === 'from-left' ? -1 : 1
          const incoming = position === (direction === -1 ? 0 : 1)
          const axis = stacked ? 'Y' : 'X'
          const firstShare = canResize ? ratio : 50
          const share = position === 0 ? firstShare : 100 - firstShare
          const shift = direction * inv * (incoming ? 103 : (100 - share) * 50 / share)
          const paneStyle =
            paneReveal && panels.length === 2
              ? { transform: `translate${axis}(${shift.toFixed(2)}%)` }
              : undefined
          return (
            <div
              className="pane"
              key={i}
              style={paneStyle}
              onPointerDownCapture={(e) => touchStart(e, i)}
            >
              {panels.length === 2 && position === 0 && !canResize && (
                <div className="divider fixed" aria-hidden="true" />
              )}
              {panels.length === 2 && position === 0 && canResize && (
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
                key={[sceneA.length, sceneX.length, version, joint].join('/')}
                {...{
                  side: i,
                  pinching,
                  path: paths?.[i],
                  autoRotate: filming && ambient !== 3 ? undefined : orbit,
                  interact,
                  fixedRange: dimension?.range ?? preview?.range ?? fixedRange,
                  outgoingPath: dimension?.path?.[i],
                  expandingFrom: paneReveal && !incoming ? paneReveal.u : undefined,
                  presenting: !controlsOpen,
                  pinned: fixed,
                  transitioning: !!preview || !!dimension,
                  fitPlots,
                  ...view,
                  replay,
                  vectors: i ? (dimension?.cols ?? (preview ? transpose(sceneA) : cols)) : sceneA,
                  basis,
                  complement,
                  hideNull,
                  solo,
                  rankTiming: rankTiming.current,
                  animateRank: motionEnabled && !recorderActive.current,
                  visible: shown,
                  x: sceneX,
                  b: sceneB,
                  focus,
                  hover,
                  leaveTarget,
                  pin,
                  change: (k, v) => (joint && k >= m ? edit(1, k - m, v) : edit(i, k, v)),
                  cam: dimension?.cams[i] ?? cams[i],
                  liftFade: liftFade[i],
                  setCam: (c) => setCams((prev) => prev.map((v, j) => (i === j ? c : v))),
                }}
              />
              {controlsOpen && !joint && (
                <button
                  type="button"
                  className="pane-expand"
                  title={expandLabel}
                  aria-label={expandLabel}
                  onClick={() => choosePlot(solo ? 'Both' : i ? 'Columns' : 'Rows')}
                >
                  {solo ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
                </button>
              )}
              {!dots && !mapping && !(cams[i].planeOnly && planeSide === i) && (
                <div
                  className="legend"
                  role="group"
                  aria-label={(joint ? 'Overlay' : shapeNames[i][0]) + ' in ' + coord(ambient)}
                >
                  {trace && (
                    <CircleKey
                      output={i === 1}
                      joint={joint}
                      sameCircle={!!view.joint?.sameCircle}
                      x={sceneX}
                    />
                  )}
                  {view.joint?.eigen.length && !view.projector ? (
                    <span className="eigen-key">Eigenvectors</span>
                  ) : null}
                  {shapeNames[i].map((shape, k) => {
                    const dim = k ? complement.length : geometry.rank
                    const description = 'Dimension ' + dim + ' in ' + coord(ambient)
                    return shown[k] && !(k && crossed) ? (
                      <span
                        key={shape}
                        className={
                          k ? (i ? 'left-null' : 'null') : i || !spacesMode ? 'column-space' : 'span'
                        }
                        title={description}
                        aria-description={description}
                      >
                        {!spacesMode
                          ? merged
                            ? 'Column & null space'
                            : k
                              ? 'Null space'
                              : 'Column space'
                          : common
                            ? k
                              ? 'Null & left null space'
                              : 'Row & column space'
                            : crossed
                              ? 'Row & left null space'
                              : shape}
                      </span>
                    ) : null
                  })}
                  {spacesMode && joint && !common && (
                    <>
                      <span className="column-space">
                        {crossed ? 'Column & null space' : 'Column space'}
                      </span>
                      {shown[1] && !crossed && <span className="left-null">Left null space</span>}
                    </>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </main>
  )
}
