import { eigenvalue, snapEigen } from './eigen'
import { generators, isTransform, type sceneView, type Subject } from './views'
import { useRankMotion, type RankTiming } from './useRankMotion'
import {
  extrudePlane,
  fixedSpan,
  type SpanShape,
  coveredFraction,
  projection3D,
  radiansPerPixel,
  niceStep,
} from './projection'
import type { RowSpanFrame, ActionFrame } from './rowSpan'
import { faceShade, SpanBox } from './SpanBox'
import { DepthAxes } from './DepthAxes'
import {
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent as ReactPointer,
} from 'react'
import {
  add,
  axis,
  chain,
  cameraAxes,
  changedCoordinates,
  dot,
  eye,
  foot,
  norm,
  project,
  range,
  scale,
  snap,
  freeDrag3D,
  freeSnapRadius,
  equalVectorIndices,
  snapPixels,
  sub,
  unit,
  zero,
  type Matrix,
  type Vec,
  type Snap,
} from './math'
import { MathText, fmt, subscript, type Camera, type Focus } from './shared'
import type { AutoOrbit } from './useAutoOrbit'

type Props = {
  construction?: { draw: number[]; support: number }
  rankMotion?: { from: { basis: Matrix; complement: Matrix }; progress: number } | null
  sampleDots?: {
    points: Matrix
    activePos: number
    pairReveal: number
    hideVectors?: boolean
    hideMultiply?: boolean
    quietSpaces?: boolean
  }
  shearVisual?: {
    k: number
    proofGlow: number
  }
  subject?: Subject
  joint?: ReturnType<typeof sceneView>['joint']
  path?: Matrix
  pinching?: boolean
  animateRank?: boolean
  solo?: boolean
  outgoingPath?: { points: Matrix; opacity: number }
  expandingFrom?: number
  rankTiming?: RankTiming
  hideNull?: boolean
  lesson?: RowSpanFrame | ActionFrame
  side: number
  projection: boolean
  projector: boolean
  autoRotate?: AutoOrbit
  interact: () => void
  presenting: boolean
  transitioning: boolean
  pinned: Focus | null
  fixedRange: number
  fitPlots: () => void
  multiply: boolean
  dots: boolean
  mapping: boolean
  replay: number
  vectors: Matrix
  basis: Matrix
  complement: Matrix
  visible: boolean[]
  x: Vec
  b: Vec
  focus: Focus
  hover: (f: Focus | null) => void
  leaveTarget: () => void
  pin: (f: Focus | null) => void
  change: (index: number, v: Vec) => void
  cam: Camera
  liftFade?: number
  setCam: (c: Camera) => void
}
type Drag = {
  index: number
  lock: number
  start: Vec
  original: Vec
  camera: Camera
  size: number
  moved: boolean
  planeNormal?: Vec
  leavingPlane?: Vec
  raw?: Vec
}
const blue = '#8fa8ff',
  red = '#d28d93',
  mint = '#81afbb',
  amber = '#d0ad82',
  green = '#a0dfcd',
  white = '#f4f6ff'
const xyz = 'xyz'
const clamp = (a: number, l: number, h: number) => Math.max(l, Math.min(a, h))
const segment = (a: Vec, b: Vec) => 'M' + a.join(' ') + 'L' + b.join(' ')
const cross = (a: Vec, b: Vec) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const perp = (v: Vec) => [-v[1], v[0]]
export function Scene({
  construction,
  rankMotion = null,
  sampleDots,
  shearVisual,
  joint,
  subject,
  path,
  pinching,
  animateRank = false,
  solo,
  outgoingPath,
  expandingFrom,
  rankTiming,
  hideNull = false,
  lesson,
  side,
  projection,
  projector,
  autoRotate,
  interact,
  presenting,
  transitioning,
  pinned,
  fixedRange,
  fitPlots,
  multiply,
  dots,
  mapping,
  replay,
  vectors,
  basis,
  complement,
  visible,
  x,
  b,
  focus,
  hover,
  leaveTarget,
  pin,
  change,
  cam,
  liftFade = 1,
  setCam,
}: Props) {
  const action = lesson && 'showInput' in lesson ? lesson : undefined
  const collapse = lesson && 'contact' in lesson ? lesson : undefined
  const scene = useRef<SVGSVGElement>(null)
  const [touch] = useState(() => matchMedia('(pointer: coarse)').matches)
  const [size, resize] = useState([0, 0])
  const drag = useRef<Drag | null>(null)
  const [selected, select] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (selected === null || !touch) return
    const dismiss = (e: PointerEvent) => {
      if (!scene.current?.contains(e.target as Node)) {
        select(null)
        setAxis(-1)
      }
    }
    document.addEventListener('pointerdown', dismiss, true)
    return () => document.removeEventListener('pointerdown', dismiss, true)
  }, [selected, touch])
  const [activeAxis, setAxis] = useState(-1)
  const [guide, setGuide] = useState<Snap | null>(null)
  useLayoutEffect(() => {
    if (!pinching) return
    drag.current = null
    select(null)
    setAxis(-1)
    setGuide(null)
  }, [pinching])
  useLayoutEffect(() => {
    const el = scene.current!
    let pending = 0
    function measure({ width, height }: DOMRectReadOnly) {
      // Extend the floor behind floating controls without changing the camera.
      const css = getComputedStyle(el.parentElement!)
      const bleed = Math.max(parseFloat(css.top) || 0, parseFloat(css.bottom) || 0)
      const margin = css.clipPath === 'none' ? 0 : bleed
      resize((prev) =>
        prev[0] === width && prev[1] === height && prev[2] === margin ? prev : [width, height, margin],
      )
    }
    // Measure the surviving panel before painting a split or expansion.
    // ResizeObserver alone reports the old drawing for one frame.
    measure(el.getBoundingClientRect())
    const ob = new ResizeObserver(([e]) => {
      // Commit subsequent changes outside the observer notification.
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(() => measure(e.contentRect))
    })
    ob.observe(el)
    return () => {
      ob.disconnect()
      cancelAnimationFrame(pending)
    }
  }, [solo])
  // Keep the hover local. The shared highlight can also come from the other plot.
  const hoveredTarget = useRef<Element | null>(null)
  const spinning = !!autoRotate && vectors[0].length === 3
  const pauseOrbit = () => autoRotate?.pause()
  useLayoutEffect(() => {
    if (!autoRotate) return
    const held = () =>
      !!drag.current || !!hoveredTarget.current?.isConnected || (touch && selected !== null)
    autoRotate.held.add(held)
    autoRotate.pause()
    return () => {
      autoRotate.held.delete(held)
      hoveredTarget.current = null
    }
  }, [autoRotate, touch, selected])

  const zoom = useEffectEvent((e: WheelEvent) => {
    if (
      !e.ctrlKey &&
      !e.metaKey &&
      scene.current!.clientWidth < 600 &&
      matchMedia('(pointer:coarse)').matches
    )
      return
    if (!e.deltaY) return
    e.preventDefault()
    interact()
    pauseOrbit()
    setCam({ ...cam, zoom: clamp(cam.zoom * Math.exp(-e.deltaY * 0.0018), 0.02, 50) })
  })
  useLayoutEffect(() => {
    const el = scene.current!
    const wheel = (e: WheelEvent) => zoom(e)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  const [w, h] = size.map((v) => Math.max(v, 1)),
    d = vectors[0].length,
    left = side === 0,
    orbit = d === 3
  const gridMargin = orbit ? (size[2] ?? 0) : 0
  const showInput = left
  const original = left ? x : b
  const projectedX = projection ? b : null
  const list = joint ? [...vectors, ...joint.columns] : vectors
  const isColumn = (i: number) => !left || (!!joint && i >= d)
  const localIndex = (i: number) => (joint && i >= d ? i - d : i)
  const terms = joint ? joint.columns : left ? eye(d) : vectors
  const showEigen = joint && subject === 'transform'
  const eigen = joint?.eigen ?? []
  const lambda = showEigen && !projector ? eigenvalue(x, b, vectors) : null
  const sameTip = !!joint && multiply && norm(sub(b, x)) <= 1e-10 * norm(x)
  const transform = isTransform(subject) && !cam.planeOnly
  const spacesMode = !subject || subject === 'matrix' || cam.planeOnly
  const basisInk = subject && (!left || transform) ? mint : blue
  const nullInk = subject && !left ? amber : red
  const drawGenerators = generators(subject)
  // Remove hidden arrows from hit testing and label placement as well as paint.
  // A Matrix header can reveal and pin a generator in any perspective.
  // Editing a matrix entry reveals partner generators so alignment and collapse stay visible.
  const entryFocus = focus.row !== undefined && focus.col !== undefined
  // Deterministic rAF helper-vector grow & guide fade (works identically live AND under virtual clock!)
  const helperActive = !lesson && (dots || entryFocus)
  const [helperAnim, setHelperAnim] = useState(1)
  const prevHelper = useRef(helperActive)
  useLayoutEffect(() => {
    if (!animateRank) {
      prevHelper.current = helperActive
      setHelperAnim(1)
      return
    }
    if (helperActive && !prevHelper.current) {
      prevHelper.current = true
      setHelperAnim(0.02)
      const t0 = performance.now()
      const duration = 420
      let raf = 0
      const step = (now: number) => {
        const p = Math.max(0, Math.min(1, (now - t0) / duration))
        const u = p * p * p * (p * (p * 6 - 15) + 10)
        setHelperAnim(p >= 1 ? 1 : Math.max(0.02, u))
        if (p < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
      return () => cancelAnimationFrame(raf)
    }
    prevHelper.current = helperActive
    if (!helperActive) setHelperAnim(1)
  }, [helperActive, animateRank])
  const exposed = (i: number) => {
    const k = localIndex(i)
    if (isColumn(i))
      return (
        drawGenerators.columns ||
        entryFocus ||
        (!focus.x && focus.col === k) ||
        (pinned?.col === k && !pinned.x)
      )
    return drawGenerators.rows || (!joint && entryFocus) || focus.row === k || pinned?.row === k
  }
  const inputSums = joint && mapping ? chain(eye(d), x) : []
  const sums = mapping ? chain(terms, x) : []
  const o = [w / 2, h / 2],
    z = zero(d)
  const [right, down, towardEye] = cameraAxes(d, cam)
  // Use the same fixed world range in both plots.
  const sceneScale = orbit ? (cam.sceneScale ?? 1) : 1
  // Scale the 3D strokes with the plot, independently of zoom, labels and hit areas.
  // The phone and square stages are 432 and 720 CSS pixels across.
  const strokeScale = orbit ? clamp(Math.min(w, h) / 720, 0.6, 1) : 1
  // Translate the expanded diagram from its previous centre. Interpolate
  // its framing on the same clock, so the first split frame keeps its size.
  const extent = Math.min(w, h)
  const previousExtent = useRef(extent)
  useLayoutEffect(() => {
    if (solo && extent > 1) previousExtent.current = extent
  }, [solo, extent])
  const shortSide = (extent + (previousExtent.current - extent) * (1 - (expandingFrom ?? 1))) * sceneScale
  const radius = d === 1 ? w * 0.395 : shortSide * 0.395
  const displayed = [
    ...list.filter((_, i) => exposed(i)),
    ...sums,
    ...inputSums,
    ...(multiply ? [original] : []),
    ...(joint && multiply ? [b] : projectedX ? [projectedX] : []),
  ]
  const s = drag.current?.size ?? (radius / fixedRange) * cam.zoom
  // Keep the grid interval stable as the drawer changes the available height.
  const gridScale = ((0.395 * Math.min(w, window.innerHeight)) / fixedRange) * cam.zoom
  const camera = orbit ? projection3D(cam, s, shortSide) : null
  // Show unit steps while there's room for them on a phone. Match the
  // grid, coordinate ticks and drag targets at every zoom.
  const step = camera?.step ?? (d === 2 && s < 40 ? niceStep(20 / s) : niceStep(40 / gridScale)),
    distance = ((d === 1 ? w : shortSide) * 0.51) / s
  const fixedRadius = camera?.halfEdge ?? ((d === 1 ? w : shortSide) * 0.345) / s
  const fixed = (space: Matrix) => fixedSpan(space, fixedRadius, d === 2 ? step : undefined)
  const autoMotion = useRankMotion(
    basis,
    complement,
    animateRank && !rankMotion && !!(spacesMode || transform),
    rankTiming,
  )
  const motion = rankMotion ?? autoMotion
  // Follow one rectangular solid in both directions. Keep its two faces
  // attached to the same four grid corners throughout the extrusion.
  const scripted = lesson && 'extrusion' in lesson ? lesson.extrusion : null
  const sheet =
    scripted?.planes[side] ??
    (spacesMode && motion && orbit && basis.length + motion.from.basis.length === 5
      ? basis.length === 2
        ? { basis, complement }
        : motion.from
      : null)
  const amount =
    scripted?.amount ?? (motion ? (basis.length === 3 ? motion.progress : 1 - motion.progress) : 0)
  const extrusion = sheet ? extrudePlane(sheet.basis, fixedRadius, amount) : null
  const volume = extrusion?.amount ?? (basis.length === 3 ? 1 : 0)
  const patch = visible[0] || sheet ? fixed(sheet?.basis ?? basis) : null
  const nullPatch = visible[1] ? fixed(complement) : null
  const count = Math.ceil(Math.hypot(w, h) / s / step)
  const delta = camera?.project ?? ((v: Vec) => [s * dot(v, right), s * dot(v, down)])
  const point = (v: Vec) => add(o, delta(v))
  const fontSize = presenting
    ? clamp(Math.min(w, h) * 0.045, 20, 34)
    : clamp(Math.min(w, h) * 0.048, 18, 22)
  const dimmed = 0.31
  const offset = (e: ReactPointer) => [e.clientX, e.clientY]
  const target = (i: number): Focus =>
    i === -1 ? { x: true } : isColumn(i) ? { col: localIndex(i) } : { row: i }
  const linked = (i: number) =>
    !!focus.changed?.includes(localIndex(i)) &&
    (isColumn(i) ? focus.row !== undefined : focus.col !== undefined)
  const tracedRows = focus.rows ?? (focus.row !== undefined ? [focus.row] : [])
  const rowFocus = tracedRows.length > 0
  const inputStep = (i: number) => focus.col === i || !!(focus.x && focus.changed?.includes(i))
  // Moving x changes weights, not the columns themselves. Only bring
  // those columns forward when explaining the weighted sum.
  const picked = (i: number) => {
    if (i === -1) return !!focus.x
    if (!isColumn(i)) return tracedRows.includes(i)
    if (focus.x && !mapping && (joint || subject === 'circle')) return focus.col === localIndex(i)
    return inputStep(localIndex(i))
  }
  // When a single output changes, show exactly which coordinate moved.
  const measures = multiply && !rowFocus && focus.outputs?.length === 1 ? focus.outputs : tracedRows
  const matchedAxis = (i: number) => (left && !(joint && dots) ? inputStep(i) : measures.includes(i))
  const tracing = rowFocus || focus.col !== undefined || !!focus.x
  const hasSelection = tracing && !(focus.x && !rowFocus && focus.col === undefined)
  // Shafts and neighboring tips can both cover the same pixel. Resolve a
  // drag against the visible tip centers, independent of SVG paint order.
  const tipRadius = touch ? 22 : 17
  const tips: { index: number; center: Vec }[] = []
  function nearestTip(e: ReactPointer) {
    const rect = scene.current!.getBoundingClientRect()
    const pointer = [e.clientX - rect.left, e.clientY - rect.top]
    let best = tipRadius
    let index: number | undefined
    for (const tip of tips) {
      const distance = norm(sub(tip.center, pointer))
      if (distance <= best) {
        best = distance
        index = tip.index
      }
    }
    return index
  }
  function begin(e: ReactPointer, i: number, lock = -1) {
    if (e.button !== 0 || !e.isPrimary) return
    e.stopPropagation()
    scene.current!.setPointerCapture(e.pointerId)
    const startPlane =
      orbit && i >= 0 && lock < 0 && vectors.length === 3 && basis.length === 2
        ? joint && isColumn(i) && joint.leftNull
          ? joint.leftNull[0]
          : complement[0]
        : undefined
    drag.current = {
      index: i,
      lock,
      start: offset(e),
      original: i === -1 ? x : list[i],
      // Only an explicit Option/Alt drag constrains a tip to the span.
      planeNormal: e.altKey ? startPlane : undefined,
      leavingPlane: e.altKey ? undefined : startPlane,
      camera: cam,
      size: s,
      moved: false,
    }
    if (i === -2) {
      select(null)
      hover(null)
    } else {
      hover(target(i))
      if (d >= 2) select(i)
    }
    setAxis(lock)
  }
  function move(e: ReactPointer) {
    if (!e.isPrimary) return
    const g = drag.current
    if (!g) {
      // Only a pointer moving onto a target should stop the camera. A vector
      // rotating past a stationary pointer on the background should not catch it.
      if (autoRotate && e.pointerType !== 'touch') {
        hoveredTarget.current = e.target === e.currentTarget ? null : (e.target as Element)
      }
      if ((e.target as Element).closest('[data-target]')) {
        const tip = nearestTip(e)
        if (tip !== undefined && tip !== selected) {
          hover(target(tip))
          if (d >= 2) select(tip)
        }
      }
      if (d >= 2 && selected !== null) {
        const rect = scene.current!.getBoundingClientRect()
        const pointer = [e.clientX - rect.left, e.clientY - rect.top]
        if (norm(sub(pointer, point(selected === -1 ? x : list[selected]))) > 78) select(null)
      }
      return
    }
    const diff = sub(offset(e), g.start)
    // Constrain the raw displacement too, including the Shift bypass on release.
    if (d === 2 && g.lock >= 0) diff[1 - g.lock] = 0
    if (norm(diff) < 3 && !g.moved) return
    if (!g.moved) interact()
    g.moved = true
    const { index: i, lock } = g
    if (i === -2) {
      if (orbit)
        setCam({
          ...cam,
          angle: g.camera.angle - diff[0] * radiansPerPixel,
          tilt: clamp(g.camera.tilt + diff[1] * radiansPerPixel, -1.56, 1.56),
        })
      return
    }
    const a = axis(d, lock)
    const v = camera
      ? g.planeNormal
        ? camera.dragInPlane(g.original, diff, g.planeNormal)
        : camera.drag(g.original, diff, lock < 0 ? undefined : a)
      : scale(add(scale(right, diff[0]), scale(down, diff[1])), 1 / s)
    const sensitivity = camera
      ? lock < 0
        ? camera.gain(g.original)
        : norm(camera.tangent(g.original, a))
      : s
    const next = add(g.original, v)
    const others = (joint && isColumn(i) ? joint.columns : vectors).filter(
      (_, k) => k !== localIndex(i) && (i !== -1 || exposed(k)),
    )
    const pixels = snapPixels(e.pointerType === 'touch')
    const snapRadius =
      d === 2 ? Math.min(pixels / s, step * 0.35) : freeSnapRadius(Math.max(1, sensitivity), pixels)
    // Let a free drag break away from the original plane. Once outside
    // the capture band, a return can align exactly with the plane again.
    if (g.leavingPlane && Math.abs(dot(next, g.leavingPlane)) > snapRadius) g.leavingPlane = undefined
    const snapLine =
      i === -1 && lock < 0 && !e.shiftKey && eigen.length
        ? snapEigen(next, eigen, delta, pixels, camera?.rayParameter)
        : null
    const circleDrag = i === -1 && subject === 'circle' && lock < 0 && norm(g.original) > 0
    const candidate = e.shiftKey
      ? { value: next, label: '', guide: null }
      : circleDrag
        ? {
            value: norm(next) ? scale(unit(next), norm(g.original)) : g.original,
            label: '',
            guide: null,
          }
        : snapLine
          ? { value: snapLine, label: '', guide: null }
          : orbit && lock < 0
            ? freeDrag3D(
                next,
                others,
                delta,
                sensitivity,
                pixels,
                camera?.rayParameter,
                g.planeNormal,
                guide?.label === 'Parallel' || guide?.label === 'Axis'
                  ? (guide.guide ?? undefined)
                  : undefined,
                step,
              )
            : snap(next, others, snapRadius, lock, step)
    const hit =
      g.leavingPlane && candidate.label === 'In plane'
        ? { value: next, label: '', guide: null }
        : candidate
    g.raw = next
    setGuide(hit.label ? hit : g.planeNormal ? { ...hit, label: 'In plane' } : null)
    const value = hit.value
    change(i, value)
    const changed = changedCoordinates(g.original, value)
    const difference = sub(value, g.original)
    let outputs: number[]
    if (i === -1) outputs = vectors.flatMap((row, k) => (dot(row, difference) !== 0 ? [k] : []))
    else if (!isColumn(i)) outputs = dot(difference, x) !== 0 ? [i] : []
    else outputs = x[localIndex(i)] !== 0 ? changed : []
    hover({ ...target(i), changed, outputs })
  }
  function end(e: ReactPointer) {
    if (!e.isPrimary) return
    const g = drag.current
    if (!g) return
    const i = g.index
    if (g.moved && i !== -2 && e.type === 'pointerup' && e.shiftKey && g.raw) change(i, g.raw)
    if (!g.moved && e.type !== 'pointercancel') {
      if (i === -2) {
        pin(null)
        select(null)
      } else {
        pin(target(i))
        if (d >= 2) select(i)
      }
    }
    if (g.moved || e.type === 'pointercancel') select(null)
    setAxis(-1)
    drag.current = null
    pauseOrbit()
    setGuide(null)
    hover(null)
  }
  const lines: ReactNode[] = [],
    marks: ReactNode[] = [],
    labels: ReactNode[] = [],
    hits: ReactNode[] = []
  const anchor =
    selected === null || (selected >= 0 && !exposed(selected)) || (selected === -1 && !showInput)
      ? null
      : selected === -1
        ? x
        : list[selected]
  const handles: ReactNode[] = []
  const obstacles = displayed.map((v) => [o, delta(v)])
  if (patch?.grid && !lesson) {
    const corners = patch.corners.map(point)
    corners.forEach((start, i) => obstacles.push([start, sub(corners[(i + 1) % corners.length], start)]))
  }
  const reserved: Vec[] = displayed.map((v) => [...point(v), 6])
  reserved.push([...o, 12])
  // Retain a label's last good direction as the camera passes a crowded angle.
  const lastDirections = useRef(new Map<string, number>())
  const directions = new Map<string, number>()
  useLayoutEffect(() => {
    if (w > 1 && h > 1) lastDirections.current = directions
  })
  if (dots && left)
    for (const row of vectors) {
      const p = foot(x, row)
      reserved.push([...point(p), 16], [...point(add(scale(p, 0.8), scale(x, 0.2))), 16])
      if (dot(p, row) > dot(row, row)) reserved.push([...point(scale(add(row, p), 0.5)), 14])
    }
  if (anchor && selected !== null && d >= 2 && (selected !== -1 || multiply)) {
    const p = point(anchor)
    eye(d).forEach((a, i) => {
      const active = activeAxis === i
      if (drag.current?.moved && !active) return
      let dir = unit(camera ? camera.tangent(anchor, a) : delta(a))
      const outside = (q: Vec) => q[0] < 10 || q[0] > w - 10 || q[1] < 10 || q[1] > h - 10
      const along = (length: number) => add(p, scale(dir, length))
      if (outside(along(65))) dir = scale(dir, -1)
      const end = along(51),
        name = along(63),
        base = along(39),
        wing = scale(perp(dir), 4)
      reserved.push([...name, 20], [...base, 18], [...along(22), 16])
      const shaft = segment(along(12), base)
      const cone =
        'M' + end.join(' ') + 'L' + add(base, wing).join(' ') + 'L' + sub(base, wing).join(' ') + 'Z'
      const f = target(selected)
      handles.push(
        <g
          key={i}
          className={'handle' + (active ? ' active' : '')}
          data-axis={xyz[i]}
          onPointerEnter={() => {
            if (!drag.current) {
              setAxis(i)
              hover(f)
            }
          }}
          onPointerLeave={() => {
            if (!drag.current) {
              setAxis(-1)
              leaveTarget()
            }
          }}
          onPointerDown={(e) => begin(e, selected, i)}
        >
          {active && (
            <path
              d={segment(along(-w - h), along(w + h))}
              stroke="currentColor"
              opacity=".5"
              strokeDasharray="4 5"
            />
          )}
          <path d={shaft + cone} stroke="#05070d" strokeWidth="5" strokeLinejoin="round" />
          <path d={shaft} stroke="currentColor" strokeWidth={active ? 2.1 : 1.3} />
          <path d={cone} fill="currentColor" />
          <text x={name[0]} y={name[1]} fill="currentColor">
            {xyz[i]}
          </text>
          <path d={segment(along(13), name)} stroke="transparent" strokeWidth="19" />
        </g>,
      )
    })
  }
  function label(
    key: string,
    p: Vec,
    text: string,
    color: string,
    dir: Vec,
    events = {},
    priority = false,
    opacity = 1,
    members?: number[],
    offset?: [number, number],
  ) {
    const v = norm(dir) > 0 ? unit(dir) : [0, -1]
    if (p[0] < 0 || p[0] > w || p[1] < 0 || p[1] > h) return
    const width = Math.max(22, text.length * (members ? 11 : 10)) * (fontSize / 21)
    let q = offset ? add(p, scale(offset, fontSize)) : p
    if (!offset) {
      const inset = fontSize * 0.65
      const angles = [0, 0.88, -0.88, 1.57, -1.57, 2.4, -2.4]
      const previousAngle = orbit && w > 1 && h > 1 ? lastDirections.current.get(key) : undefined
      if (previousAngle !== undefined && previousAngle !== 0) angles.unshift(previousAngle)
      // Touch browsers may redirect a tap to a nearby transparent grab handle.
      const touchLabel = touch && !lesson && (!!members || 'onPointerDown' in events)
      let best = Infinity
      outer: for (const radius of touchLabel ? [38, 50, 64] : [25, 37, 50, 64]) {
        for (const angle of angles) {
          const normal = add(scale(v, Math.cos(angle)), scale(perp(v), Math.sin(angle)))
          const candidate = add(
            p,
            scale(normal, radius * (fontSize / 21) + Math.max(0, width - 18) * 0.4),
          )
          const px = clamp(candidate[0], width / 2 + 5, w - width / 2 - 5)
          const py = clamp(candidate[1], inset + 2, h - inset - 2)
          // Prefer a small displacement to overlapping a label or an arrow tip.
          let penalty = Math.hypot(candidate[0] - px, candidate[1] - py)
          for (const [tx, ty, tw] of reserved) {
            if (touchLabel && tw === 6) penalty += 3 * Math.max(0, 29 - Math.hypot(px - tx, py - ty))
            const dx = (tw + width) / 2 + 5 - Math.abs(px - tx)
            const dy = (tw === 6 ? inset + 5 : fontSize + 2) - Math.abs(py - ty)
            if (dx > 0 && dy > 0) penalty += 10 + Math.min(dx, dy) * 2
          }
          // Keep the text clear of arrow shafts and the plane outline.
          for (const [[sx, sy], [dx, dy]] of obstacles) {
            const t = clamp(((px - sx) * dx + (py - sy) * dy) / (dx * dx + dy * dy || 1), 0, 1)
            const gap = Math.hypot((px - sx - t * dx) / (width / 2 + 3), (py - sy - t * dy) / inset)
            if (gap < 1) penalty += (1 - gap) * 24
          }
          if (penalty < best) {
            best = penalty
            q = [px, py]
            directions.set(key, angle)
            if (!penalty) break outer
          }
        }
      }
    }
    reserved.push([...q, width])
    labels.push(
      <text
        key={key}
        pointerEvents={autoRotate ? 'auto' : undefined}
        {...events}
        opacity={opacity}
        x={q[0]}
        y={q[1]}
        fill={color}
        className={'vector-text ' + (priority ? 'bold' : '')}
      >
        {members ? (
          members.map((index, k) => (
            <tspan key={index} {...dragEvents(index)}>
              {k ? ' = ' : ''}
              {vectorName(index)}
            </tspan>
          ))
        ) : text === 'Ax = 0' ? (
          <>
            Ax<tspan className="zero-value"> = 0</tspan>
          </>
        ) : (
          text
        )}
      </text>,
    )
  }
  const line = (from: Vec, to: Vec, color: string, thick = 1, dash = '', opacity = 1) => (
    <path
      d={segment(point(from), point(to))}
      stroke={color}
      strokeWidth={thick}
      strokeDasharray={dash}
      opacity={opacity}
      fill="none"
    />
  )
  const grid = (u: Vec, v: Vec, n: number, spacing: number) => {
    let path = ''
    for (let i = -n; i <= n; i++) {
      const a = scale(u, i * spacing),
        bb = scale(v, i * spacing),
        dx = scale(u, n * spacing),
        dy = scale(v, n * spacing)
      path +=
        segment(point(sub(a, dy)), point(add(a, dy))) + segment(point(sub(bb, dx)), point(add(bb, dx)))
    }
    return path
  }
  // The output plane is perpendicular to the left null space. The input
  // kernel in the same diagram may point in a completely different direction.
  const planePatch = patch?.grid ? patch : nullPatch?.grid ? nullPatch : null
  const paired = !!sheet || (orbit && !!planePatch)
  const normal =
    sheet?.complement[0] ??
    (patch?.grid
      ? transform && joint?.leftNull
        ? joint.leftNull[0]
        : complement[0]
      : transform && joint
        ? unit(cross(complement[0] ?? z, complement[1] ?? z))
        : basis[0])
  const depth = paired ? dot(normal, towardEye) : 0
  const reveal = paired && !left && complement.length === 1 ? (cam.rightAngle ?? 0) : 0
  // During the timed collapse reveal a strip of the same fixed grid along r₁.
  const panel =
    collapse && camera && planePatch?.grid
      ? camera.panel(basis, collapse.plane)
      : planePatch?.grid
        ? {
            corners: planePatch.corners.map(delta),
            grid: planePatch.grid.map((pair) => pair.map(delta)),
          }
        : null
  const planeOnly = orbit && !!panel && cam.planeOnly
  const points = panel?.corners.map((p) => add(o, p).join(',')).join(' ')
  const columnSpace = spacesMode && !motion && joint?.columnBasis
  // A hover on a generator brings its own space back. A matrix cell
  // highlights both generators, and coincident spaces are only drawn once.
  const rowActive = rowFocus && left
  const columnActive = focus.col !== undefined && (!left || !!joint)
  const primaryActive = rowActive || (columnActive && !columnSpace)
  const showSpace = primaryActive || columnActive
  const contextOpacity = tracing && !showSpace && !transform ? 0.38 : 1
  const columnPatch = columnSpace ? fixed(columnSpace) : null
  const leftNull = columnSpace && visible[1] && !joint?.crossed ? joint?.leftNull : null
  const leftNullPatch = leftNull ? fixed(leftNull) : null
  const secondPlane = columnPatch?.grid ? columnPatch : leftNullPatch
  const columnPanel =
    columnSpace && secondPlane?.grid && camera
      ? {
          normal: columnPatch?.grid ? joint!.leftNull![0] : columnSpace[0],
          corners: secondPlane.corners.map(delta),
        }
      : null
  // In Joint a vector can pass behind either plane. Keep separate intervals
  // for head-to-tail paths that cross the two planes at different points.
  function hiddenParts(tail: Vec, tip: Vec) {
    if (!camera || volume >= 1) return []
    const first = panel && paired ? camera.hiddenInterval(tail, tip, normal, panel.corners) : null
    const second = columnPanel
      ? camera.hiddenInterval(tail, tip, columnPanel.normal, columnPanel.corners)
      : null
    if (!first) return second ? [second] : []
    if (!second) return [first]
    const [a, b] = first[0] < second[0] ? [first, second] : [second, first]
    return a[1] < b[0] ? [a, b] : [[a[0], Math.max(a[1], b[1])]]
  }
  function shaft(a: Vec, p: Vec, color: string, width: number, dash: string, hidden: Matrix, end = 1) {
    const at = (t: number) => add(a, scale(sub(p, a), t))
    const stroke = (start: number, stop: number, rear = false) =>
      stop > start && (
        <path
          d={segment(at(start), at(stop))}
          stroke={color}
          strokeWidth={width}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={rear ? [5 * strokeScale, 7 * strokeScale].join(' ') : dash}
          opacity={rear ? (joint && multiply ? 0.76 : 0.56) * (1 - volume) : 1}
          className={rear ? 'behind-plane' : undefined}
        />
      )
    if (!hidden.length) return stroke(0, end)
    let cursor = 0
    const parts = hidden.map(([start, stop], i) => {
      const before = stroke(cursor, Math.min(start, end))
      const rear = stroke(start, Math.min(end, stop), true)
      cursor = stop
      return (
        <g key={i}>
          {before}
          {rear}
          {volume > 0 && <g opacity={volume}>{stroke(start, Math.min(end, stop))}</g>}
        </g>
      )
    })
    return (
      <>
        {parts}
        {stroke(cursor, end)}
      </>
    )
  }
  const coordinate = (tip: Vec, color: string, width: number) =>
    shaft(o, point(tip), color, width, '', hiddenParts(z, tip))
  const polyline = (lines: Vec[][]) => lines.map(([a, b]) => segment(add(o, a), add(o, b))).join('')
  function planeLight(paint: string, color: string, shade = 0) {
    if (!camera) return null
    // Illuminate the near edge using the direction of the normal.
    const radiusPx = camera.halfEdge * s * Math.max(0.1, Math.abs(depth))
    const slope = scale(unit(camera.flat(normal ?? z)), depth < 0 ? radiusPx : -radiusPx)
    const near = add(o, slope),
      far = sub(o, slope)
    const light = (1 - volume) * clamp(Math.abs(depth) * 8, 0, 1) * norm(camera.flat(normal ?? z))
    const fill = (1 - volume) * (0.15 + 0.04 * Math.abs(depth)) + volume * shade
    return (
      <linearGradient
        id={paint}
        gradientUnits="userSpaceOnUse"
        x1={far[0]}
        y1={far[1]}
        x2={near[0]}
        y2={near[1]}
      >
        <stop stopColor={color} stopOpacity={fill - 0.082 * light} />
        <stop offset="1" stopColor={color} stopOpacity={fill + 0.082 * light} />
      </linearGradient>
    )
  }
  function surface(
    bas: Matrix,
    color: string,
    key: string,
    shape: SpanShape | null,
    warp: (v: Vec) => Vec,
  ) {
    const plotPoint = (v: Vec) => point(warp(v))
    const localPanel =
      shape === planePatch && !motion
        ? panel
        : shape?.grid
          ? {
              corners: shape.corners.map((v) => delta(warp(v))),
              grid: shape.grid.map((pair) => pair.map((v) => delta(warp(v)))),
            }
          : panel
    const secondary = key === 'column' || key === 'left-null'
    const linePanel = secondary ? columnPanel : panel
    const gridContrast = (secondary ? columnActive : primaryActive)
      ? 1
      : transform
        ? 0.68
        : joint
          ? 0.56
          : 1
    const outline = localPanel?.corners.map((v) => add(o, v).join(',')).join(' ')
    if (shape?.box && camera) {
      lines.push(
        <SpanBox
          key={key}
          box={shape.box}
          corners={shape.corners}
          eye={towardEye}
          inverseDistance={camera.inverseDistance}
          point={plotPoint}
          color={color}
        />,
      )
      return
    }
    if (shape?.line && (!linePanel || !orbit || (!!motion && !sheet))) {
      const end = warp(collapse ? scale(shape.line, collapse.line) : shape.line)
      const other = scale(end, -1)
      marks.push(
        <g
          className={key.includes('null') ? 'space-line' : 'vector-span-line'}
          key={key}
          opacity={contextOpacity}
        >
          {line(other, end, color, 8 * strokeScale, '', 0.12)}
          {line(other, end, color, 2.7 * strokeScale)}
        </g>,
      )
      return
    }
    const dim = bas.length
    if (!dim) {
      marks.push(
        <circle key={key} cx={o[0]} cy={o[1]} r="7" stroke={color} strokeWidth="2" fill="#121720" />,
      )
      if (!motion && key === 'basis') label(key, o, '{0}', color, [-1, 1])
    } else if (dim === 1 && orbit) {
      // Project a finite, two-sided segment. Near end-on it shrinks to a point.
      const u = shape?.line
        ? scale(bas[0], norm(shape.line))
        : scale(bas[0], distance * 0.82 * (action?.nullSize ?? 1))
      const lineDepth =
        transform && joint && linePanel
          ? dot(normal, bas[0]) * depth
          : secondary
            ? dot(bas[0], towardEye)
            : depth
      const near = lineDepth < 0 ? scale(u, -1) : u
      const far = scale(near, -1)
      const hidden = linePanel ? coveredFraction(delta(far), linePanel.corners) : 1
      const exit = camera!.rayParameter(far, hidden)
      const exitPoint = scale(far, exit)
      // Blend out the depth distinction when the line lies in the screen.
      const separation = clamp(Math.abs(lineDepth) / 0.15, 0, 1)
      const width = paired ? 3 : 1.8
      for (const end of [near, far]) {
        obstacles.push([o, delta(end)])
        reserved.push([...point(end), 6])
      }
      marks.push(
        <g key={key} className="space-line" opacity={contextOpacity * (paired ? 1 : 0.88)}>
          {line(z, exitPoint, color, width, '', 1 - separation)}
          {hidden < 1 && line(exitPoint, far, color, width, '', 1 - 0.18 * separation)}
          {separation > 0 && line(z, exitPoint, color, width * 0.86, '5 4', separation * 0.76)}
          {line(z, near, color, width)}
        </g>,
      )
      if (reveal && multiply && norm(original) > 0) {
        // Construct the elbow in world space before projecting its corners.
        const size = Math.min((shortSide * 0.058) / s, norm(original) * 0.3, norm(near) * 0.35)
        const a = scale(unit(near), size),
          b = scale(unit(original), size)
        const elbow = segment(point(a), point(add(a, b))) + 'L' + point(b).join(',')
        marks.push(
          <g key="right-angle" opacity={reveal} fill="none" strokeLinejoin="round">
            <path d={elbow} stroke="var(--night)" strokeWidth="4.5" opacity=".8" />
            <path d={elbow} stroke={white} strokeWidth="1.9" />
          </g>,
        )
      }
    } else if (dim === 1) {
      const u = scale(bas[0], distance * 6)
      lines.push(
        <g key={key}>
          {line(scale(u, -1), u, color, 9, '', 0.12)}
          {line(scale(u, -1), u, color, 2.2, '', 0.9)}
        </g>,
      )
    } else if (dim === 2 && localPanel && !camera) {
      lines.push(
        <g key={key}>
          <polygon points={outline} fill={color} fillOpacity=".16" stroke={color} strokeOpacity=".64" />
          <path
            d={polyline(localPanel.grid)}
            fill="none"
            stroke={color}
            strokeOpacity={0.42 * gridContrast}
            strokeWidth=".85"
          />
        </g>,
      )
    } else if (dim === 2 && localPanel && camera) {
      const paint = 'surface-' + side + key
      lines.push(
        <g key={key} opacity={collapse ? Math.min(1, collapse.plane * 9) : 1}>
          {paired && planeLight(paint, color)}
          <polygon
            points={outline}
            fill={paired ? 'url(#' + paint + ')' : color}
            fillOpacity={paired ? 1 : 0.18}
            stroke={color}
            strokeOpacity={paired ? 0.64 : 0.5}
            strokeWidth={paired ? 1.15 : 1}
          />
          <path
            d={polyline(localPanel.grid)}
            fill="none"
            stroke={color}
            strokeOpacity={0.38 * gridContrast}
            strokeWidth=".85"
          />
        </g>,
      )
    } else {
      lines.push(<rect key={key} width={w} height={h} fill={color} opacity=".072" />)
    }
  }
  const tint =
    visible[0] && basis.length === d && !patch
      ? basisInk
      : visible[1] && complement.length === d && !nullPatch
        ? nullInk
        : null
  // Fade the distant grid before its finite edge enters a tall shot.
  const fadeFloor = lesson && camera && h > 1.3 * w
  const floorColor =
    tint ??
    (extrusion
      ? 'rgb(' + [165 - 22 * volume, 177 - 9 * volume, 197 + 58 * volume].join(',') + ')'
      : patch?.box
        ? basisInk
        : paired || lesson
          ? '#a5b1c5'
          : '#9db4ff')

  if (fadeFloor)
    lines.push(
      <linearGradient
        key="floor"
        id={'floor-' + side}
        gradientUnits="userSpaceOnUse"
        x1={0}
        x2={0}
        y1={o[1] - w * 0.56}
        y2={o[1] - w * 0.2}
      >
        <stop stopColor={floorColor} stopOpacity="0" />
        <stop offset="1" stopColor={floorColor} />
      </linearGradient>,
    )
  if (d >= 2)
    lines.push(
      <path
        key="grid"
        d={
          camera
            ? polyline(camera.floor(w, h + 2 * gridMargin))
            : grid(axis(d, 0), axis(d, 1), count, step)
        }
        stroke={fadeFloor ? 'url(#floor-' + side + ')' : floorColor}
        opacity={
          tint
            ? !orbit
              ? 0.17
              : 0.22
            : extrusion
              ? 0.14 + volume * 0.04
              : patch?.box
                ? 0.18
                : paired || lesson
                  ? 0.14
                  : orbit
                    ? 0.075
                    : 0.11
        }
        fill="none"
        strokeWidth=".85"
      />,
    )
  // Morph the larger space along the directions lost or gained. The
  // smaller space remains still underneath, including during a reversal.
  function drawSpace(space: Matrix, shape: SpanShape | null, color: string, key: 'basis' | 'null') {
    const identity = (v: Vec) => v
    if (!motion) return surface(space, color, key, shape, identity)
    const previous = motion.from[key === 'basis' ? 'basis' : 'complement']
    if (transform && key === 'basis' && (space.length === d || previous.length === d)) {
      // The ambient grid represents a full image. Fade the constrained
      // image in or out without flashing a full square or cube.
      const arriving = space.length < d
      const start = lines.length,
        above = marks.length
      const part = arriving ? space : previous
      surface(part, color, key, fixed(part), identity)
      for (const [items, index] of [
        [lines, start],
        [marks, above],
      ] as const) {
        if (items.length > index)
          items.push(
            <g
              key="image-motion"
              className="rank-motion"
              opacity={arriving ? motion.progress : 1 - motion.progress}
            >
              {items.splice(index)}
            </g>,
          )
      }
      return
    }
    const growing = space.length > previous.length
    const lower = growing ? previous : space
    const amount = growing ? motion.progress : 1 - motion.progress
    const flatten = (v: Vec) => add(scale(v, amount), scale(project(v, lower), 1 - amount))
    const blend = Math.min(1, amount * 2.5)
    for (const high of [false, true]) {
      const current = high === growing
      const part = current ? space : previous
      const before = lines.length,
        above = marks.length
      const id = key + (high ? '-high' : '-low')
      surface(part, color, id, current ? shape : fixed(previous), high ? flatten : identity)
      const opacity = high ? blend : 1 - blend
      const wrap = (items: ReactNode[], index: number) => {
        if (items.length > index)
          items.push(
            <g key={id} className="rank-motion" opacity={opacity}>
              {items.splice(index)}
            </g>,
          )
      }
      wrap(lines, before)
      wrap(marks, above)
    }
  }
  const spaceStart = lines.length
  if (collapse && collapse.plane > 0 && collapse.plane < 1) {
    const tip = scale(unit(vectors[0]), fixedRadius * 1.14)
    lines.push(
      <g key="opening-line" opacity={1 - collapse.plane}>
        {line(scale(tip, -1), tip, blue, 8 * strokeScale, '', 0.12)}
        {line(scale(tip, -1), tip, blue, 2.7 * strokeScale)}
      </g>,
    )
  }
  if (extrusion && sheet && camera) {
    const paint = 'extrusion-' + side
    lines.push(
      <g key="extrusion" className="rank-motion">
        {planeLight(paint, basisInk, faceShade[extrusion.thickness])}
        <SpanBox
          box={extrusion.box}
          corners={extrusion.corners}
          transition={{ amount: volume, thickness: extrusion.thickness, paint }}
          eye={towardEye}
          inverseDistance={camera.inverseDistance}
          point={point}
          color={basisInk}
        />
      </g>,
    )
    if (!hideNull && volume < 1) {
      const length = (1 - volume) * fixedRadius * 1.14
      surface(sheet.complement, nullInk, 'null', { line: scale(normal, length), corners: [] }, (v) => v)
    }
  } else {
    if (visible[0] || (transform && motion && (joint || !left) && motion.from.basis.length < d))
      drawSpace(basis, patch, basisInk, 'basis')
    if (
      !(spacesMode && joint?.crossed) &&
      (visible[1] ||
        (motion &&
          (spacesMode || (transform && left)) &&
          motion.from.complement.length &&
          !complement.length &&
          !hideNull &&
          (!sampleDots?.quietSpaces || left)))
    ) {
      const start = lines.length,
        above = marks.length
      drawSpace(complement, nullPatch, nullInk, 'null')
      if (joint || transform) groupSpace('null', start, above, primaryActive, true)
    }
  }
  function groupSpace(key: string, start: number, above: number, active: boolean, auxiliary = false) {
    const opacity = auxiliary ? (active ? 1 : 0.6) : transform ? 0.88 : showSpace && !active ? 0.19 : 1
    for (const [items, index] of [
      [lines, start],
      [marks, above],
    ] as const) {
      if (items.length > index) {
        items.push(
          <g key={key} className={auxiliary ? 'null-layer' : 'space-layer'} opacity={opacity}>
            {items.splice(index)}
          </g>,
        )
      }
    }
  }
  groupSpace('spaces', spaceStart, 0, primaryActive)
  if (columnSpace) {
    const start = lines.length,
      above = marks.length
    surface(columnSpace, mint, 'column', columnPatch, (v) => v)
    if (leftNull?.length) {
      const first = lines.length,
        top = marks.length
      surface(leftNull, amber, 'left-null', leftNullPatch, (v) => v)
      groupSpace('left-null', first, top, columnActive, true)
    }
    groupSpace('column-space', start, above, columnActive)
  }
  if (!projector)
    eigen.forEach((v, i) => {
      const miss = norm(x) ? norm(sub(foot(x, v), x)) / norm(x) : 1
      const aligned = lambda !== null && miss <= 1e-8
      const proximity = focus.x ? clamp(1 - miss / 0.3, 0, 1) : 0
      const end = scale(v, distance * 0.86)
      lines.push(
        <g
          key={'eigen' + i}
          className="eigen-line"
          opacity={aligned ? 0.95 : focus.x ? 0.32 + 0.5 * proximity : 0.14}
          strokeLinecap="round"
        >
          {line(scale(end, -1), end, aligned ? '#f6d79a' : '#d7c6a9', aligned ? 2.3 : 1.55, '1 6')}
        </g>,
      )
    })
  const rays = camera?.axes(panel ? normal : undefined)
  const verticalInset = clamp((h - 360) * 0.3, 29, 76)
  const axes = eye(d).map((u, i) => {
    const projectedAxis = rays ? rays[2 * i + 1].end : delta(u)
    const dir = unit(projectedAxis)
    const l = rays
      ? norm(projectedAxis)
      : i
        ? shearVisual && h > w
          ? Math.min(h / 2 - verticalInset, w * 0.44)
          : Math.max(12, h / 2 - verticalInset)
        : w / 2 - Math.max(24, fontSize * 1.25)
    const head = add(o, scale(dir, l))
    const tickDir = perp(dir)
    let axisText = add(head, scale(dir, fontSize * 0.58))
    if (!orbit && reserved.some((r) => norm(sub(axisText, r)) < 21)) {
      const offset = scale(tickDir, 19)
      const candidate = add(axisText, offset)
      const inside =
        candidate[0] > 11 && candidate[0] < w - 11 && candidate[1] > 11 && candidate[1] < h - 11
      axisText = inside ? candidate : sub(axisText, offset)
    }
    {
      axisText = [
        clamp(axisText[0], fontSize * 0.6, w - fontSize * 0.6),
        clamp(axisText[1], fontSize * 0.55, h - fontSize * 0.55),
      ]
    }
    reserved.push([...axisText, fontSize])
    const unitLength = norm(projectedAxis)
    const tickStep = d === 2 ? step : step * Math.max(1, Math.ceil(29 / (unitLength * step || 1)))
    const nt = clamp(Math.floor((l - 6) / (unitLength * tickStep || 1)), 0, 60)
    const fade = clamp((l - 10) / 26, 0, 1)
    return (
      <g
        key={i}
        className="context"
        opacity={
          fade *
          (extrusion && !lesson ? 0.75 + 0.25 * volume : paired || lesson ? 0.75 - reveal * 0.48 : 1) *
          (tracing && !matchedAxis(i) ? 0.44 : 1)
        }
      >
        {!orbit && (
          <>
            <path
              d={segment(sub(o, scale(dir, l)), head)}
              stroke="#8594ab"
              opacity=".66"
              strokeWidth="1.15"
            />
            <path
              d={
                segment(add(sub(head, scale(dir, 7)), scale(tickDir, 3)), head) +
                segment(head, sub(sub(head, scale(dir, 7)), scale(tickDir, 3)))
              }
              stroke="#a9b5c6"
              fill="none"
            />
          </>
        )}
        <text
          {...(left && mapping ? trace({ col: i }) : {})}
          className={'axis-label ' + (matchedAxis(i) ? 'matched' : '')}
          style={{
            fontSize: fontSize * 0.8,
            fill: dots && (!left || joint) && matchedAxis(i) ? green : undefined,
          }}
          x={axisText[0]}
          y={axisText[1]}
        >
          {left && mapping ? 'e' + subscript(i) : xyz[i]}
        </text>
        {!orbit &&
          range(2 * nt + 1).map((k) => {
            const t = (k - nt) * tickStep
            if (!t) return null
            const p = point(scale(u, t))
            return (
              <g key={k}>
                <path
                  d={segment(sub(p, scale(tickDir, 3)), add(p, scale(tickDir, 3)))}
                  stroke="#8895a9"
                  opacity=".72"
                />
              </g>
            )
          })}
      </g>
    )
  })
  if (guide?.guide) {
    const u = scale(unit(guide.guide), distance * 4)
    marks.push(<g key="guide">{line(scale(u, -1), u, white, 1.5, '5 5', 0.7)}</g>)
  }
  function trace(f: Focus) {
    return {
      onPointerEnter: () => {
        if (!drag.current) hover(f)
      },
      onPointerLeave: () => {
        if (!drag.current) leaveTarget()
      },
      onPointerDown: (e: ReactPointer) => e.stopPropagation(),
      onClick: () => pin(f),
      style: { cursor: 'pointer', pointerEvents: 'auto' as const },
    }
  }
  function dragEvents(index: number) {
    return {
      ...trace(target(index)),
      onPointerDown: (e: ReactPointer) => begin(e, index),
      onClick: undefined,
      style: { cursor: 'grab', pointerEvents: 'auto' as const },
    }
  }
  const vectorName = (index: number) => (isColumn(index) ? 'c' : 'r') + subscript(localIndex(index))
  const zeroOutput = multiply && b.every((value) => value === 0)
  const outputName = zeroOutput ? 'Ax = 0' : 'Ax'
  const projections: ReactNode[] = []
  if (projectedX && !sameTip) {
    const p = projectedX
    const tip = point(p)
    const residual = sub(x, p)
    // At the null line the perpendicular guide coincides with the input.
    // Fade it over the last few pixels so the white arrow stays legible.
    const guideOpacity = d === 2 ? Math.min(1, norm(delta(p)) / 10) : 1
    const size = Math.min(10 / s, norm(residual) / 3, norm(p) / 3)
    const along = scale(unit(p), -size)
    const normal = scale(unit(residual), size)
    const corner = add(add(p, along), normal)
    const opacity = hasSelection && !rowFocus && !focus.x ? dimmed : 1
    projections.push(
      <g
        key="projection"
        className="projection"
        opacity={opacity}
        pointerEvents={autoRotate ? 'auto' : undefined}
      >
        {coordinate(p, green, 2.4)}
        {line(x, p, '#05070d', 4, '', 0.6 * guideOpacity)}
        <g strokeLinecap="round" opacity={guideOpacity}>
          {line(x, p, green, 2.7, '.1 6')}
        </g>
        {line(add(p, along), corner, green, 1.6)}
        {line(add(p, normal), corner, green, 1.6)}
        <circle cx={tip[0]} cy={tip[1]} r="4" fill="#08131a" stroke={green} strokeWidth="2" />
      </g>,
    )
  }
  if (dots && left) {
    vectors.forEach((v, i) => {
      if (!norm(v)) return
      const p = foot(x, v),
        rel = sub(x, p),
        projected = point(p)
      const matched = vectors.flatMap((r, k) =>
        norm(r) &&
        norm(sub(foot(x, r), p)) < Math.max(norm(x), Number.MIN_VALUE) * 1e-12 + Number.MIN_VALUE
          ? [k]
          : [],
      )
      if (matched[0] !== i) return
      const weight = action ? action.dotWeights[i] : 1
      if (!weight) return
      const traced = matched.some(picked)
      const color = green
      const size = Math.min(10 / s, norm(rel) / 3, norm(v) / 3)
      const dx = scale(unit(v), size),
        dy = scale(unit(rel), size)
      marks.push(
        <g key={'proj' + i} opacity={weight * (hasSelection && !traced ? dimmed : 0.58)}>
          {coordinate(p, green, 2)}
        </g>,
      )
      projections.push(
        <g
          className="projection"
          key={'foot' + i}
          opacity={weight * (hasSelection && !traced ? 0.24 : 1) * helperAnim}
        >
          {traced && coordinate(p, green, 3.2)}
          <path d={segment(point(x), projected)} stroke="#05070d" strokeWidth="4" opacity=".48" />
          <path
            d={segment(point(x), projected)}
            stroke={green}
            strokeWidth={traced ? 3.6 : 2.7}
            strokeDasharray=".1 6"
            strokeLinecap="round"
          />
          {line(add(p, dx), add(add(p, dx), dy), color, 1.6)}
          {line(add(p, dy), add(add(p, dx), dy), color, 1.6)}
          <circle
            cx={projected[0]}
            cy={projected[1]}
            r={traced ? 5 : 4}
            fill={traced ? green : '#08131a'}
            stroke={green}
            strokeWidth="2"
          />
        </g>,
      )
      hits.push(
        <g key={'guide' + i} {...trace({ rows: matched })}>
          <path d={segment(point(x), projected)} stroke="transparent" strokeWidth="16" />
          <circle cx={projected[0]} cy={projected[1]} r="10" fill="transparent" />
        </g>,
      )
    })
  }
  // A highlighted row measures one output coordinate in Dot products.
  if ((!left || joint) && multiply && (!subject || dots)) {
    measures.forEach((i) => {
      const k = b[i]
      const p = scale(axis(d, i), k)
      marks.push(
        <g key={'measure' + i} className="measurement" opacity={helperAnim}>
          {line(b, p, green, 1.5, '3 4')}
          {coordinate(p, green, 3)}
        </g>,
      )
      const direction = scale(
        perp(unit(delta(axis(d, i)))),
        i === 0 ? Math.sign(b[1]) || -1 : -(Math.sign(b[0]) || 1),
      )
      label('measure' + i, point(p), fmt(k, 4), green, direction)
    })
  }
  function arrow(
    tail: Vec,
    tip: Vec,
    i: number,
    text: string,
    color: string,
    weight: number,
    kind: 'vector' | 'sum' | 'result',
    members?: number[],
    sumSide?: 'input' | 'output',
  ) {
    const amount = construction?.draw[kind === 'result' ? 4 : kind === 'sum' ? i + 2 : i] ?? 1
    if (!amount) return
    if (amount < 1) tip = add(tail, scale(sub(tip, tail), amount))
    const a = point(tail),
      p = point(tip),
      v = sub(p, a),
      l = norm(v),
      u = unit(v)
    const size = Math.min(orbit ? 11 * strokeScale : 13, l * 0.48),
      bottom = sub(p, scale(u, size)),
      side = scale(perp(u), size * 0.38)
    const isDrag = kind === 'vector'
    const movingTogether = isDrag && linked(i)
    const f = kind === 'sum' ? { col: i } : target(i),
      on = kind === 'sum' ? inputStep(i) || (!left && linked(i)) : picked(i)
    const related =
      on ||
      movingTogether ||
      (kind === 'sum' && focus.x && focus.col === undefined && !focus.changed) ||
      (i === -1 &&
        (focus.x ||
          rowFocus ||
          (left && focus.col !== undefined && !mapping) ||
          (!left && focus.outputs?.length)))
    let opacity = 1
    if (tracing) {
      const opposite = left ? !rowFocus && !focus.x : focus.col === undefined && !focus.x
      opacity = related ? 1 : kind !== 'sum' && opposite && !focus.changed ? 0.55 : dimmed
    } else if (kind === 'sum') opacity = left && dots ? 0.39 : 0.82
    else if (i >= 0 && multiply && !sampleDots && !shearVisual && (!left || !dots)) opacity = 0.48
    if (subject && multiply) {
      if (i === -1) opacity = joint && dots && kind === 'result' && !rowFocus ? 0.7 : 1
      else if (kind === 'vector' && !on && !movingTogether) {
        opacity = hasSelection ? 0.25 : mapping && isColumn(i) ? 0.72 : 1
      }
    }
    const progress =
      action && i === -1 ? (left ? action.showInput : action.showOutput) : (lesson?.lengths[i] ?? 1)
    if (lesson) opacity = Math.min(1, progress * 5)
    if (action && kind === 'sum') opacity = action.paths * Math.min(1, action.steps[i] * 6)
    if (action && i >= 0 && kind === 'vector') {
      const dot = left
        ? Math.max(...action.dotWeights) - action.dotWeights[i]
        : action.steps[0] * action.paths
      const edit = (left ? i === 2 : i === 0) ? 0 : action.highlight
      opacity *= 1 - 0.7 * Math.max(dot, edit)
    }
    if (construction) {
      if (kind !== 'result') opacity *= construction.support
      if (kind === 'vector') opacity += (1 - opacity) * (1 - construction.draw[2])
      opacity *= Math.sqrt(amount)
    }
    const attrs = isDrag ? dragEvents(i) : trace(f)
    const isPinned =
      isDrag &&
      pinned &&
      (i === -1
        ? pinned.x
        : isColumn(i)
          ? pinned.col === localIndex(i)
          : pinned.row === i || pinned.rows?.includes(i))
    const held = isDrag && drag.current?.index === i
    const resultant = mapping && i === -1
    const key = (sumSide ?? '') + kind + i + (kind === 'sum' || resultant ? '/' + replay : '')
    const sharedStep =
      kind === 'sum' &&
      inputSums.length > 0 &&
      norm(sub(inputSums[i], sums[i])) < 1e-10 &&
      norm(sub(inputSums[i + 1], sums[i + 1])) < 1e-10
    const hidden = hiddenParts(tail, tip)
    const tipOpacity = hidden.at(-1)?.[1] === 1 ? 0.68 + 0.32 * volume : 1
    const growHelper = !lesson && kind === 'vector' && i >= 0 && helperActive && helperAnim < 0.999
    marks.push(
      <g
        key={key}
        strokeDashoffset={sharedStep && sumSide === 'output' ? 8 : undefined}
        data-sum={sumSide}
        data-term={kind === 'sum' ? i : undefined}
        pointerEvents={autoRotate && kind === 'result' ? 'auto' : undefined}
        className={'arrow ' + (lesson ? '' : kind === 'sum' ? 'addition' : resultant ? 'resultant' : '')}
        style={{
          transformOrigin: a[0] + 'px ' + a[1] + 'px',
          transform: growHelper ? `scale(${helperAnim.toFixed(4)})` : undefined,
          animationDelay: kind === 'sum' ? i * 0.38 + 's' : undefined,
          animationDuration: resultant ? x.length * 0.38 + 0.42 + 's' : undefined,
        }}
        opacity={growHelper ? opacity * Math.min(1, helperAnim * 1.4) : opacity}
      >
        {l >= 2 && (
          <>
            {shaft(
              a,
              p,
              color,
              weight * strokeScale,
              kind === 'sum' ? (sharedStep ? '4 12' : '6 4') : '',
              hidden,
              1 - (size * 0.72) / l,
            )}
            <polygon
              points={[p, add(bottom, side), sub(bottom, side)].map((q) => q.join(',')).join(' ')}
              fill={color}
              opacity={tipOpacity}
              {...(collapse &&
                i === 2 && {
                  // Keep the inner arrowhead distinct where it meets the first shaft.
                  paintOrder: 'stroke',
                  stroke: '#05070d',
                  strokeLinejoin: 'round',
                  strokeWidth: 2.4 * strokeScale * collapse.contact,
                })}
            />
          </>
        )}
        {movingTogether && <circle cx={p[0]} cy={p[1]} r="13" fill={color} opacity=".13" />}
        {isPinned && <circle cx={p[0]} cy={p[1]} r="11" fill="none" stroke={color} opacity=".68" />}
        {!lesson && (l < 2 || isDrag) && (
          <circle
            cx={p[0]}
            cy={p[1]}
            className="endpoint"
            r={held ? 6 : on || movingTogether ? 8 : l < 2 ? 4 : 5}
            fill={held ? color : 'none'}
            stroke={color}
            opacity={on || movingTogether ? 0.9 : 0.48}
          />
        )}
      </g>,
    )
    if (!lesson && kind !== 'result') {
      if (isDrag) tips.push({ index: i, center: p })
      // Give draggable vectors precedence where a dashed path covers them.
      const place = kind === 'sum' ? hits.unshift.bind(hits) : hits.push.bind(hits)
      place(
        <g key={key} {...attrs} data-target={text} data-vector={isDrag ? tip.join(',') : undefined}>
          <path
            d={segment(add(a, scale(u, Math.min(12, l))), p)}
            stroke="transparent"
            strokeWidth="13"
          />
          <circle
            cx={p[0]}
            cy={p[1]}
            r={isDrag ? tipRadius : 13}
            className={isDrag ? 'grab-tip' : undefined}
            fill="transparent"
            onPointerEnter={(event) => {
              if (isDrag && d >= 2 && !drag.current) {
                const tip = nearestTip(event) ?? i
                select(tip)
                if (tip !== i) hover(target(tip))
              }
            }}
          />
        </g>,
      )
    }
    if (text) {
      // Keep short vector labels off a longer arrow sharing the same shaft.
      const sharedLine =
        (i >= 0 || joint) &&
        displayed.some((other) => {
          const q = delta(other)
          return dot(q, u) > l + 1 && Math.abs(dot(q, perp(u))) < 14
        })
      const direction =
        kind === 'result' && zeroOutput
          ? [0.8, -1]
          : sharedLine
            ? scale(perp(v), i % 2 ? 1 : -1)
            : Math.abs(v[1]) < 0.01 && l > 1 && i >= 0
              ? [0.58 * Math.sign(v[0]), -1]
              : v
      // Measurements can appear or disappear between pointerenter and pointerdown.
      // Keep every vector bound to its own label through that change.
      label(
        kind + (members?.[0] ?? i),
        p,
        text,
        color,
        direction,
        kind !== 'result' && !members ? attrs : {},
        on || movingTogether,
        lesson ? opacity * clamp((progress - 0.5) * 2, 0, 1) : opacity * clamp(4 * amount - 3, 0, 1),
        members,
        cam.labelOffsets?.[i],
      )
    }
  }
  if (left && lesson && lesson.guides && lesson.guideOpacity) {
    const [a, b] = list
    const guideColor = green
    marks.push(
      <g key="sum-guides" opacity={lesson.guideOpacity}>
        {line(a, add(a, scale(b, lesson.guides)), guideColor, 2.45, '6 6', 0.9)}
        {line(b, add(b, scale(a, lesson.guides)), guideColor, 2.45, '6 6', 0.9)}
      </g>,
    )
  }
  if (!sampleDots?.hideVectors)
    list.forEach((v, i) => {
      if (lesson && !lesson.lengths[i]) return
      if (!exposed(i)) return
      const equal = equalVectorIndices(list, i).filter(exposed)
      if (i !== equal[0]) return
      const active = equal.find((k) => picked(k) || linked(k))
      const primary = active ?? (joint && mapping ? equal.find(isColumn) : undefined) ?? equal[0]
      const on = active !== undefined
      const named = joint && multiply ? equal.filter((k) => isColumn(k) === isColumn(primary)) : equal
      const name = named.map(vectorName).join(' = ')
      const ink =
        action && action.highlight > 0 && (left ? i === 2 : i === 0)
          ? '#ffd18a'
          : action && left && action.dotWeights[i]
            ? green
            : lesson && 'plane' in lesson && !collapse && left && i === 2 && !action?.showInput
              ? green
              : subject
                ? isColumn(primary)
                  ? on
                    ? '#e1faf3'
                    : '#c2e6df'
                  : on
                    ? '#eff4ff'
                    : '#dce5fc'
                : on
                  ? white
                  : '#e6ecff'
      // The shaft follows the selected vector. Each name can be dragged separately.
      arrow(
        z,
        v,
        primary,
        name,
        ink,
        lesson ? 2.8 : on ? 3.2 : 2.2,
        'vector',
        named.length > 1 ? named : undefined,
      )
    })
  // Columns correspond to input directions, rows to output directions.
  // Without a product, only the direction has a meaning on the opposite plot.
  if ((left || !multiply) && (!subject || !multiply || mapping)) {
    for (const i of range(d)) {
      if (!matchedAxis(i)) continue
      const u = axis(d, i)
      const showWeight = multiply && !mapping && !!x[i]
      const endpoint = showWeight ? scale(u, x[i]) : u
      const p = point(endpoint)
      marks.push(
        <g key={'unit' + i} className="coordinate">
          {showWeight && line(x, endpoint, blue, 1.5, '3 4')}
          {coordinate(endpoint, blue, 2.4)}
          <circle cx={p[0]} cy={p[1]} r="4" fill={blue} />
        </g>,
      )
    }
  }
  if (mapping && !sampleDots?.hideMultiply && !shearVisual)
    terms.forEach((_, i) => {
      if (!x[i]) return
      const active = inputStep(i)
      if (action && !action.steps[i]) return
      const end = action ? add(sums[i], scale(sub(sums[i + 1], sums[i]), action.steps[i])) : sums[i + 1]
      if (inputSums.length) {
        arrow(inputSums[i], inputSums[i + 1], i, '', white, active ? 3.5 : 2, 'sum', undefined, 'input')
      }
      const output = !!joint || !left
      arrow(
        sums[i],
        end,
        i,
        '',
        action ? '#ffd18a' : output ? green : white,
        action ? 3.1 : active ? 3.5 : 2,
        'sum',
        undefined,
        output ? 'output' : 'input',
      )
    })
  if (multiply && !sampleDots?.hideMultiply && !shearVisual) {
    const tip = action && !left ? scale(original, action.showOutput) : original
    // On a positive eigenline the shorter arrow must stay on top.
    const outputFirst = joint && !sameTip && norm(b) > norm(x)
    if (outputFirst) arrow(z, b, -1, outputName, green, 3.6, 'result')
    arrow(
      z,
      tip,
      -1,
      sameTip ? 'x = Ax' : showInput ? 'x' : outputName,
      action ? (left ? '#ffd18a' : green) : subject && !showInput ? green : white,
      3.6,
      showInput ? 'vector' : 'result',
    )
    if (joint && !sameTip && !outputFirst) arrow(z, b, -1, outputName, green, 3.6, 'result')
    if (zeroOutput && (!left || joint))
      marks.push(
        <circle key="zero" cx={o[0]} cy={o[1]} r="8" fill="none" stroke={white} strokeWidth="1.5" />,
      )
  }
  const outside =
    !transitioning &&
    (path && !lesson ? displayed.concat(path, joint?.outputPath ?? []) : displayed).some((v) => {
      // Warn for the whole turn instead of flickering as the tip passes an edge.
      if (camera && (spinning || !patch)) {
        const extent = Math.min(w, h) / 2
        return norm(v) * Math.hypot(camera.pixels, extent * camera.inverseDistance) > extent
      }
      const [px, py] = point(v)
      return px < 0 || px > w || py < 0 || py > h
    })
  // A rank-one matrix maps a circle to a segment. Its only nonzero
  // singular value is the Frobenius norm. Avoid estimating extrema from samples.
  const segmentEnd =
    subject === 'circle' && (joint || !left) && basis.length === 1 && norm(x) > 0
      ? scale(basis[0], norm(x) * Math.hypot(...(joint?.columns ?? vectors).map(norm)))
      : null
  const title = joint ? 'Row and column' : left ? 'Row' : 'Column'
  return (
    <section className="scene" aria-label={title + ' space'}>
      <svg
        ref={scene}
        className={'plot ' + (orbit ? 'orbit' : '')}
        data-side={side}
        data-scale={s}
        data-size={shortSide}
        data-camera={orbit ? JSON.stringify(cam) : undefined}
        data-rank={basis.length}
        data-progress={motion?.progress}
        data-lift={liftFade}
        style={{ '--label-size': fontSize + 'px' } as React.CSSProperties}
        role="img"
        aria-label={
          title +
          ' vectors in ' +
          d +
          (d === 1 ? ' dimension. ' : ' dimensions. ') +
          list.map((v) => '(' + v.map((a) => fmt(a, 4)).join(', ') + ')').join(', ')
        }
        onPointerDownCapture={(e) => {
          pauseOrbit()
          if (!(e.target as Element).closest('[data-target]')) return
          const tip = nearestTip(e)
          if (tip !== undefined) begin(e, tip)
        }}
        onPointerDown={(e) => begin(e, -2)}
        onPointerOut={() => {
          if (hoveredTarget.current) autoRotate?.pause()
          hoveredTarget.current = null
        }}
        onPointerLeave={(event) => {
          if (!drag.current && event.pointerType !== 'touch') {
            select(null)
            setAxis(-1)
          }
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onDoubleClick={fitPlots}
      >
        <defs>
          <radialGradient id={'fade' + side} r={orbit ? '74%' : '50%'}>
            <stop offset={orbit ? '36%' : '40%'} stopColor="white" />
            <stop offset="100%" stopColor="white" stopOpacity={orbit ? 0.18 : 0} />
          </radialGradient>
          <mask
            id={'mask' + side}
            maskUnits="userSpaceOnUse"
            x="0"
            y={-gridMargin}
            width={w}
            height={h + 2 * gridMargin}
          >
            <rect
              y={-gridMargin}
              width={w}
              height={h + 2 * gridMargin}
              fill={'url(#fade' + side + ')'}
            />
          </mask>
        </defs>
        <g pointerEvents="none">
          {/* During the lift the scene clock owns opacity. A CSS transition
              would restart on every update and hold the grid invisible. */}
          <g
            className="context"
            style={liftFade < 1 ? { transition: 'none' } : undefined}
            opacity={contextOpacity * liftFade}
            mask={'url(#mask' + side + ')'}
          >
            {lines}
          </g>
          {rays && (
            <DepthAxes
              rays={rays}
              strokeScale={strokeScale}
              panel={points}
              occlusion={1 - volume}
              side={side}
              width={w}
              height={h}
              opacity={
                (0.32 + 0.68 * liftFade) *
                (joint && multiply ? 0.65 : 1) *
                (collapse ? 0.73 : (lesson ? 0.62 : 0.9) * (1 - volume) + 0.52 * volume) *
                (tracing ? 0.38 : 1) *
                (1 - 0.6 * reveal)
              }
            />
          )}
          {outgoingPath && (
            <polyline
              points={outgoingPath.points.map((v) => point(v).join(',')).join(' ')}
              fill="none"
              stroke={left ? white : green}
              opacity={0.62 * outgoingPath.opacity}
              strokeWidth="2.2"
            />
          )}
          {joint?.outputPath && !joint.sameCircle && norm(x) > 0 && (
            <polyline
              className="circle-image"
              points={joint.outputPath.map((v) => point(v).join(',')).join(' ')}
              fill="none"
              stroke={green}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          )}
          {path && (!joint || norm(x) > 0) && (
            <g
              className="circle-trace"
              fill="none"
              stroke={joint?.sameCircle ? '#a7dccc' : left ? white : green}
              strokeLinejoin="round"
            >
              {sampleDots ? (
                <polyline
                  points={path.map((v) => point(v).join(',')).join(' ')}
                  strokeWidth={2}
                  opacity={0.44}
                />
              ) : (
                <polyline
                  points={path.map((v) => point(v).join(',')).join(' ')}
                  strokeWidth={2.2}
                  opacity={0.62}
                />
              )}
              {planeOnly && (
                <>
                  {coordinate(original, white, 2.3)}
                  <circle
                    cx={point(original)[0]}
                    cy={point(original)[1]}
                    r="11"
                    fill={green}
                    opacity=".19"
                  />
                  <circle
                    cx={point(original)[0]}
                    cy={point(original)[1]}
                    r="4"
                    fill="white"
                    strokeWidth="2"
                  />
                </>
              )}
            </g>
          )}
          {sampleDots && (
            <g className="sample-dots">
              {left &&
                sampleDots.pairReveal > 0.01 &&
                [
                  [1, 3],
                  [0, 4],
                  [15, 5],
                  [14, 6],
                  [13, 7],
                  [12, 8],
                  [11, 9],
                ].map(([aIdx, bIdx]) => {
                  const n = sampleDots.points.length
                  const glowOf = (idx: number) => {
                    const raw = Math.abs(idx - sampleDots.activePos)
                    const dist = Math.min(raw, n - raw)
                    const g = Math.max(0, 1 - dist / 1.15)
                    return g * g * (3 - 2 * g)
                  }
                  const active = Math.max(glowOf(aIdx), glowOf(bIdx))
                  const aVec = sampleDots.points[aIdx]
                  const bVec = sampleDots.points[bIdx]
                  const mid = [(aVec[0] + bVec[0]) / 2, (aVec[1] + bVec[1]) / 2]
                  const halfLen = 1.24
                  const dir = [-Math.SQRT1_2 * halfLen, Math.SQRT1_2 * halfLen]
                  const aPt = point([mid[0] - dir[0], mid[1] - dir[1]])
                  const bPt = point([mid[0] + dir[0], mid[1] + dir[1]])
                  const isNullChord = aIdx === 14 && bIdx === 6
                  return (
                    <g key={'chord-' + aIdx + '-' + bIdx}>
                      {!isNullChord && (
                        <line
                          x1={aPt[0]}
                          y1={aPt[1]}
                          x2={bPt[0]}
                          y2={bPt[1]}
                          stroke={red}
                          strokeWidth="1.25"
                          strokeDasharray="3 5"
                          opacity={0.28 * sampleDots.pairReveal}
                        />
                      )}
                      {active > 0.04 && (
                        <line
                          x1={aPt[0]}
                          y1={aPt[1]}
                          x2={bPt[0]}
                          y2={bPt[1]}
                          stroke="#ffd580"
                          strokeWidth="1.85"
                          strokeDasharray="4 4"
                          opacity={0.88 * sampleDots.pairReveal * active}
                        />
                      )}
                    </g>
                  )
                })}
              {sampleDots.points.map((v, idx) => {
                const n = sampleDots.points.length
                const glowOf = (pos: number) => {
                  const raw = Math.abs(idx - pos)
                  const dist = Math.min(raw, n - raw)
                  const g = Math.max(0, 1 - dist / 1.15)
                  return g * g * (3 - 2 * g)
                }
                const partnerPos = (4 - sampleDots.activePos + 2 * n) % n
                const smoothGlow = left
                  ? Math.max(glowOf(sampleDots.activePos), sampleDots.pairReveal * glowOf(partnerPos))
                  : glowOf(sampleDots.activePos)
                const p = point(v)
                const baseColor = left ? '#9bb8ff' : green
                const hotColor = '#ffd580'
                return (
                  <g key={'dot-' + idx}>
                    {smoothGlow > 0.02 && (
                      <circle
                        cx={p[0]}
                        cy={p[1]}
                        r={5.2 + 5.6 * smoothGlow}
                        fill={hotColor}
                        opacity={0.28 * smoothGlow}
                      />
                    )}
                    <circle
                      cx={p[0]}
                      cy={p[1]}
                      r={3.0 + 1.6 * smoothGlow}
                      fill={smoothGlow > 0.45 ? hotColor : baseColor}
                      opacity={0.72 + 0.28 * smoothGlow}
                    />
                    {smoothGlow > 0.25 && (
                      <circle
                        cx={p[0]}
                        cy={p[1]}
                        r={1.7 * smoothGlow}
                        fill="#ffffff"
                        opacity={0.9 * smoothGlow}
                      />
                    )}
                  </g>
                )
              })}
            </g>
          )}
          {shearVisual &&
            (() => {
              const { k, proofGlow } = shearVisual
              const p00 = point([0, 0])
              const p10 = point([1, 0])
              const p11 = point([1, 1])
              const p01 = point([0, 1])
              const s11 = point([1 + k, 1])
              const s01 = point([k, 1])
              const railL = point([-2.1, 1])
              const railR = point([2.35, 1])
              // Place the fixed height ruler cleanly on the left side so it never overlaps axes or shape.
              const hX = -1.78
              const hBot = point([hX, 0])
              const hTop = point([hX, 1])
              const gold = '#ffd580'
              const slices = [1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6]
              const cleanK = Math.abs(k) < 0.005 ? 0 : k
              const kText = (cleanK < 0 ? '−' : '') + Math.abs(cleanK).toFixed(2)
              const matY = o[1] + Math.min(h / 2 - verticalInset, w * 0.44) + 66
              const matX = w / 2 + 12
              const showMatrix = h > w
              return (
                <g className="shear-visual">
                  {/* Horizontal guide rail at y = 1 */}
                  <line
                    x1={railL[0]}
                    y1={railL[1]}
                    x2={railR[0]}
                    y2={railR[1]}
                    stroke={proofGlow > 0.05 ? gold : '#9ab0d4'}
                    strokeWidth={proofGlow > 0.05 ? 1.6 : 1.15}
                    strokeDasharray="4 5"
                    opacity={0.28 + 0.42 * proofGlow}
                  />
                  {/* Faint ghost of the original unit square */}
                  <polygon
                    points={[p00, p10, p11, p01].map((p) => p.join(',')).join(' ')}
                    fill="#8fa8ff"
                    fillOpacity="0.06"
                    stroke="#8fa8ff"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                    opacity="0.44"
                  />
                  {/* Active sheared parallelogram */}
                  <polygon
                    points={[p00, p10, s11, s01].map((p) => p.join(',')).join(' ')}
                    fill={green}
                    fillOpacity={0.14 + 0.04 * proofGlow}
                    stroke={green}
                    strokeWidth="2.2"
                    opacity="0.88"
                  />
                  {/* Horizontal deck-of-cards slices */}
                  {slices.map((yv, idx) => {
                    const aPt = point([yv * k, yv])
                    const bPt = point([1 + yv * k, yv])
                    return (
                      <line
                        key={'slice-' + idx}
                        x1={aPt[0]}
                        y1={aPt[1]}
                        x2={bPt[0]}
                        y2={bPt[1]}
                        stroke={proofGlow > 0.1 ? gold : green}
                        strokeWidth={1.45 + 0.55 * proofGlow}
                        opacity={0.44 + 0.42 * proofGlow}
                      />
                    )
                  })}
                  {/* Visual proof highlights during Beat 3: fixed base = 1 and fixed height = 1 */}
                  {proofGlow > 0.01 && (
                    <g opacity={proofGlow}>
                      {/* Fixed base bar */}
                      <line
                        x1={p00[0]}
                        y1={p00[1]}
                        x2={p10[0]}
                        y2={p10[1]}
                        stroke={gold}
                        strokeWidth="3.6"
                      />
                      <text
                        x={(p00[0] + p10[0]) / 2}
                        y={p00[1] + 24}
                        fill={gold}
                        fontSize="15.5"
                        fontFamily="Georgia, serif"
                        textAnchor="middle"
                      >
                        base = 1
                      </text>
                      {/* Fixed vertical height ruler cleanly to the left */}
                      <line
                        x1={hTop[0]}
                        y1={hTop[1]}
                        x2={hBot[0]}
                        y2={hBot[1]}
                        stroke={gold}
                        strokeWidth="2.2"
                      />
                      <line
                        x1={hTop[0] - 5}
                        y1={hTop[1]}
                        x2={hTop[0] + 5}
                        y2={hTop[1]}
                        stroke={gold}
                        strokeWidth="2"
                      />
                      <line
                        x1={hBot[0] - 5}
                        y1={hBot[1]}
                        x2={hBot[0] + 5}
                        y2={hBot[1]}
                        stroke={gold}
                        strokeWidth="2"
                      />
                      <text
                        x={hTop[0] + 12}
                        y={(hTop[1] + hBot[1]) / 2 + 5}
                        fill={gold}
                        fontSize="15.5"
                        fontFamily="Georgia, serif"
                        style={{ textAnchor: 'start' }}
                      >
                        height = 1
                      </text>
                    </g>
                  )}
                  {/* Large, crisp live 2x2 matrix below the framed graph */}
                  {showMatrix && (
                    <g
                      transform={`translate(${matX}, ${matY})`}
                      fontFamily="Georgia, serif"
                      fontSize="27"
                    >
                      <text
                        x="-88"
                        y="9"
                        fill="#dce4f5"
                        fontStyle="italic"
                        style={{ textAnchor: 'end' }}
                      >
                        A =
                      </text>
                      <path
                        d="M -62 -39 L -74 -39 L -74 39 L -62 39"
                        fill="none"
                        stroke="#9ab0d4"
                        strokeWidth="2.1"
                      />
                      <path
                        d="M 80 -39 L 92 -39 L 92 39 L 80 39"
                        fill="none"
                        stroke="#9ab0d4"
                        strokeWidth="2.1"
                      />
                      <text x="-38" y="-9" fill="#f4f6ff" textAnchor="middle">
                        1
                      </text>
                      <text x="34" y="-9" fill={gold} textAnchor="middle">
                        {kText}
                      </text>
                      <text x="-38" y="27" fill="#f4f6ff" textAnchor="middle">
                        0
                      </text>
                      <text x="34" y="27" fill="#f4f6ff" textAnchor="middle">
                        1
                      </text>
                    </g>
                  )}
                </g>
              )
            })()}
          {!planeOnly && axes}
          {!planeOnly && marks}
          {!planeOnly && projections}
          {!planeOnly &&
            segmentEnd &&
            [-1, 1].map((sign) => {
              const [cx, cy] = point(scale(segmentEnd, sign))
              return (
                <circle
                  key={sign}
                  className="trace-end"
                  cx={cx}
                  cy={cy}
                  r="3.5"
                  fill={green}
                  stroke="#0c151c"
                  strokeWidth="1.25"
                />
              )
            })}
          <circle cx={o[0]} cy={o[1]} r="3" fill="#e6ecff" />
        </g>
        {!planeOnly && hits}
        {!planeOnly && <g pointerEvents="none">{labels}</g>}
        {!planeOnly && handles}
      </svg>
      {lambda !== null && !sameTip && !zeroOutput && (
        <span className="eigen-readout">
          {lambda === 0
            ? 'Ax = 0'
            : Math.abs(lambda + 1) < 1e-10
              ? 'Ax = −x'
              : 'Ax ' + (Number(lambda.toPrecision(4)) === lambda ? '= ' : '≈ ') + fmt(lambda, 4) + 'x'}
        </span>
      )}
      {!planeOnly && (!subject || presenting) && dots && left && tracedRows.length > 0 && (
        <div className="dot-readout" style={{ fontSize: Math.max(15, fontSize * 0.82) }}>
          {tracedRows.map((i) => {
            const rounded = Number(b[i].toPrecision(4))
            const value = String(rounded).replace(/e([+-]?\d+)/, '\\cdot 10^{$1}')
            return (
              <MathText
                key={i}
                tex={'r_{' + (i + 1) + '}\\cdot x' + (rounded === b[i] ? '=' : '\\approx ') + value}
              />
            )
          })}
        </div>
      )}
      {!planeOnly && outside && (
        <button className="fit-tip" onClick={fitPlots}>
          Fit plots
        </button>
      )}
      {activeAxis >= 0 && anchor ? (
        <span className="guide">
          {xyz[activeAxis]} = {fmt(anchor[activeAxis], 4)}
          {guide?.label && ' · ' + guide.label}
        </span>
      ) : (
        guide && <span className="guide">{guide.label}</span>
      )}
    </section>
  )
}
