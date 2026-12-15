import { flushSync } from 'react-dom'
import {
  useEffect,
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
  equalVectorIndices,
  snapStrength,
  sub,
  unit,
  zero,
  type Matrix,
  type Vec,
  type Snap,
} from './math'
import { MathText, fmt, subscript, type Camera, type Focus } from './shared'
type Props = {
  side: number
  projection: boolean
  projector: boolean
  autoRotate: boolean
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
  pending?: Vec
  raw?: Vec
}
const blue = '#8fa8ff',
  red = '#eb777c',
  green = '#84edb9',
  white = '#f4f6ff'
const xyz = 'xyz'
const clamp = (a: number, l: number, h: number) => Math.max(l, Math.min(a, h))
const segment = (a: Vec, b: Vec) => 'M' + a.join(' ') + 'L' + b.join(' ')
const perp = (v: Vec) => [-v[1], v[0]]
const niceStep = (v: number) => {
  const decade = 10 ** Math.floor(Math.log10(v))
  return decade * ([1, 2, 5, 10].find((i) => decade * i >= v) ?? 10)
}
function cameraAxes(d: number, { angle: a, tilt: t }: Camera) {
  if (d < 3) return [axis(d, 0), scale(axis(d, 1), -1)]
  return [
    [Math.cos(a), 0, -Math.sin(a)],
    [Math.sin(a) * Math.sin(t), -Math.cos(t), Math.cos(a) * Math.sin(t)],
  ]
}
export function Scene({
  side,
  projection,
  projector,
  autoRotate,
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
  setCam,
}: Props) {
  const scene = useRef<SVGSVGElement>(null)
  const [size, resize] = useState([0, 0])
  const drag = useRef<Drag | null>(null)
  const [selected, select] = useState<number | null>(null)
  const [activeAxis, setAxis] = useState(-1)
  const [guide, setGuide] = useState<Snap | null>(null)
  useLayoutEffect(() => {
    const el = scene.current!
    const ob = new ResizeObserver(([e]) => {
      const update = () => resize([e.contentRect.width, e.contentRect.height])
      // During a drawer transition the SVG must match its new bounds before paint.
      flushSync(update)
    })
    ob.observe(el)
    return () => ob.disconnect()
  }, [])
  // Keep the hover local. The shared highlight can also come from the other plot.
  const hoveredTarget = useRef<Element | null>(null)
  const resumeAt = useRef(0)
  const pauseOrbit = () => {
    resumeAt.current = performance.now() + 450
  }
  const advance = useEffectEvent((angle: number) => {
    setCam({ ...cam, angle: cam.angle + angle })
  })
  const spinning = autoRotate && vectors[0].length === 3
  useEffect(() => {
    if (!spinning) return
    let frameId: number
    let last = performance.now()
    resumeAt.current = last + 450
    function tick(now: number) {
      const dt = Math.min(50, now - last)
      last = now
      if (
        !drag.current &&
        !hoveredTarget.current?.isConnected &&
        now > resumeAt.current &&
        !document.hidden
      ) {
        advance(dt * 0.000075 * Math.min(1, (now - resumeAt.current) / 350))
      }
      frameId = requestAnimationFrame(tick)
    }
    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [spinning])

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
  const original = left ? x : b
  const projectedX = left && projection ? project(x, basis) : null
  const list = vectors
  const terms = left ? eye(d) : vectors
  const sums = mapping ? chain(terms, x) : []
  const o = [w / 2, h / 2],
    z = zero(d)
  const [right, down] = cameraAxes(d, cam)
  // Use the same fixed world range in both plots.
  const sceneScale = orbit ? (cam.sceneScale ?? 1) : 1
  const shortSide = Math.min(w, h) * sceneScale
  const radius = d === 1 ? w * 0.395 : shortSide * 0.395
  const displayed = [
    ...list,
    ...sums,
    ...(multiply ? [original] : []),
    ...(projectedX ? [projectedX] : []),
  ]
  const s = drag.current?.size ?? (radius / fixedRange) * cam.zoom
  // Keep the grid interval stable as the drawer changes the available height.
  const gridScale = ((0.395 * Math.min(w, window.innerHeight)) / fixedRange) * cam.zoom
  const step = niceStep(40 / gridScale),
    distance = ((d === 1 ? w : shortSide) * 0.51) / s
  const count = Math.ceil(Math.hypot(w, h) / s / step)
  const delta = (v: Vec) => [s * dot(v, right), s * dot(v, down)]
  const point = (v: Vec) => add(o, delta(v))
  const fontSize = presenting
    ? clamp(Math.min(w, h) * 0.045, 20, 34)
    : clamp(Math.min(w, h) * 0.048, 18, 22)
  const dimmed = 0.31
  const offset = (e: ReactPointer) => [e.clientX, e.clientY]
  const target = (i: number): Focus => (i === -1 ? { x: true } : !left ? { col: i } : { row: i })
  const linked = (i: number) =>
    !!focus.changed?.includes(i) && (left ? focus.col !== undefined : focus.row !== undefined)
  const picked = (i: number) =>
    i === -1 ? !!focus.x : !left ? focus.col === i : focus.row === i || !!focus.rows?.includes(i)
  const rowFocus = focus.row !== undefined || !!focus.rows?.length
  const tracing = rowFocus || focus.col !== undefined || !!focus.x
  const hasSelection = tracing && !(focus.x && !rowFocus && focus.col === undefined)
  function begin(e: ReactPointer, i: number, lock = -1) {
    if (e.button !== 0 || !e.isPrimary) return
    e.stopPropagation()
    scene.current!.setPointerCapture(e.pointerId)
    drag.current = {
      index: i,
      lock,
      start: offset(e),
      original: i === -1 ? x : list[i],
      camera: cam,
      size: s,
      moved: false,
    }
    if (i === -2) {
      select(null)
      hover(null)
    } else {
      hover(target(i))
      if (orbit) select(i)
    }
    setAxis(lock)
  }
  function move(e: ReactPointer) {
    if (!e.isPrimary) return
    const g = drag.current
    if (!g) {
      // Only a pointer moving onto a target should stop the camera. A vector
      // rotating past a stationary pointer on the background should not catch it.
      if (spinning && e.pointerType !== 'touch') {
        hoveredTarget.current = e.target === e.currentTarget ? null : (e.target as Element)
      }
      if (orbit && selected !== null) {
        const rect = scene.current!.getBoundingClientRect()
        const pointer = [e.clientX - rect.left, e.clientY - rect.top]
        if (norm(sub(pointer, point(selected === -1 ? x : list[selected]))) > 78) select(null)
      }
      return
    }
    const diff = sub(offset(e), g.start)
    if (norm(diff) < 3 && !g.moved) return
    g.moved = true
    const { index: i, lock } = g
    if (i === -2) {
      if (orbit)
        setCam({
          ...cam,
          angle: g.camera.angle - diff[0] * 0.009,
          tilt: clamp(g.camera.tilt + diff[1] * 0.009, -1.56, 1.56),
        })
      return
    }
    const a = axis(d, lock),
      u = delta(a)
    const v =
      lock < 0
        ? scale(add(scale(right, diff[0]), scale(down, diff[1])), 1 / s)
        : scale(a, dot(diff, u) / Math.max(dot(u, u), norm(u) * s * 0.25, 0.0001))
    const next = add(g.original, v)
    const others = vectors.filter((_, k) => k !== i)
    const strength = snapStrength(norm(diff))
    const snapping = !e.shiftKey && strength > 0
    const { hit, preview } =
      orbit && snapping && lock < 0
        ? freeDrag3D(
            next,
            others,
            delta,
            s,
            guide?.label === 'Parallel' || guide?.label === 'Axis',
            strength,
          )
        : {
            hit: snap(
              next,
              others,
              snapping ? strength * Math.min(9 / Math.max(1, lock < 0 ? s : norm(u)), 0.23) : 0,
              lock,
              Math.min(step, 1),
            ),
            preview: false,
          }
    g.raw = next
    g.pending = preview ? hit.value : undefined
    setGuide(hit.label ? hit : null)
    const value = preview ? next : hit.value
    change(i, value)
    const changed = changedCoordinates(g.original, value)
    const outputChanged =
      i === -1 || (left ? dot(sub(value, g.original), x) !== 0 : x[i] !== 0 && changed.length > 0)
    hover({ ...target(i), changed, outputChanged })
  }
  function end(e: ReactPointer) {
    if (!e.isPrimary) return
    const g = drag.current
    if (!g) return
    const i = g.index
    if (g.moved && i !== -2 && e.type !== 'pointercancel') {
      if (e.shiftKey && g.raw) change(i, g.raw)
      else if (g.pending) change(i, g.pending)
    }
    if (!g.moved && e.type !== 'pointercancel') {
      if (i === -2) {
        pin(null)
        select(null)
      } else {
        pin(target(i))
        if (orbit) select(i)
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
  const anchor = selected === null ? null : selected === -1 ? x : list[selected]
  const handles: ReactNode[] = []
  const shafts = displayed.map(delta)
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
  if (anchor && selected !== null && orbit && (selected !== -1 || multiply)) {
    const p = point(anchor)
    eye(d).forEach((a, i) => {
      const active = activeAxis === i
      if (drag.current?.moved && !active) return
      let dir = unit(delta(a))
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
    p: Vec,
    text: string,
    color: string,
    dir: Vec,
    events = {},
    priority = false,
    opacity = 1,
    members?: number[],
  ) {
    const v = norm(dir) > 0 ? unit(dir) : [0, -1]
    if (p[0] < 0 || p[0] > w || p[1] < 0 || p[1] > h) return
    const width = Math.max(22, text.length * (members ? 11 : 10)) * (fontSize / 21)
    let q = p
    {
      const inset = fontSize * 0.65
      const angles = [0, 0.88, -0.88, 1.57, -1.57, 2.4, -2.4]
      const key = text + '/' + labels.length
      const previousAngle = orbit && w > 1 && h > 1 ? lastDirections.current.get(key) : undefined
      if (previousAngle !== undefined && previousAngle !== 0) angles.unshift(previousAngle)
      let best = Infinity
      outer: for (const radius of [25, 37, 50, 64]) {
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
            const dx = (tw + width) / 2 + 5 - Math.abs(px - tx)
            const dy = (tw === 6 ? inset + 5 : fontSize + 2) - Math.abs(py - ty)
            if (dx > 0 && dy > 0) penalty += 10 + Math.min(dx, dy) * 2
          }
          // Test the nearest point of each visible shaft, not just its tip.
          for (const [dx, dy] of shafts) {
            const t = clamp(((px - o[0]) * dx + (py - o[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1)
            const gap = Math.hypot((px - o[0] - t * dx) / (width / 2 + 3), (py - o[1] - t * dy) / inset)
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
        key={labels.length}
        pointerEvents={spinning ? 'auto' : undefined}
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
  function surface(bas: Matrix, color: string, key: string) {
    const dim = bas.length
    if (!dim) {
      marks.push(
        <circle key={key} cx={o[0]} cy={o[1]} r="7" stroke={color} strokeWidth="2" fill="#121720" />,
      )
      label(o, '{0}', color, [-1, 1])
    } else if (dim === 1 && orbit) {
      // Project a finite, two-sided segment. Near end-on it shrinks to a point.
      const u = scale(bas[0], distance * 0.82)
      const ends = [point(u), point(scale(u, -1))]
      marks.push(
        <g key={key} className="space-line" opacity={tracing ? 0.3 : 0.88}>
          {line(scale(u, -1), u, color, 1.8)}
          {ends.map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="2.6" fill={color} />
          ))}
        </g>,
      )
    } else if (dim === 1) {
      const u = scale(bas[0], distance * 6)
      lines.push(
        <g key={key}>
          {line(scale(u, -1), u, color, 9, '', 0.12)}
          {line(scale(u, -1), u, color, 2.2, '', 0.9)}
        </g>,
      )
    } else if (dim === 2 && d === 3) {
      // Use the horizontal intersection as a stable reference for the grid.
      const [a, b] = bas
      const u = Math.hypot(a[1], b[1]) < 1e-8 ? a : unit(sub(scale(a, b[1]), scale(b, a[1])))
      const v = add(scale(b, dot(a, u)), scale(a, -dot(b, u)))
      const n = 5,
        k = (distance * 0.88) / n
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([i, j]) => point(scale(add(scale(u, i), scale(v, j)), n * k)))
      lines.push(
        <g key={key}>
          <polygon
            points={corners.map((p) => p.join(',')).join(' ')}
            fill={color}
            fillOpacity=".18"
            stroke={color}
            strokeOpacity=".6"
          />
          <path d={grid(u, v, n, k)} fill="none" stroke={color} strokeOpacity=".43" strokeWidth=".85" />
        </g>,
      )
    } else {
      lines.push(<rect key={key} width={w} height={h} fill={color} opacity=".072" />)
    }
  }
  const tint =
    visible[0] && basis.length === d ? blue : visible[1] && complement.length === d ? red : null
  // The floor continues beyond the diagram. Allow for foreshortening at a low tilt.
  const pulledBack = sceneScale < 1
  const floorOpacity = pulledBack ? 0.052 : 0.075
  const floorExtent = pulledBack
    ? Math.hypot(w, h / Math.max(0.12, Math.abs(Math.sin(cam.tilt)))) / (2 * s)
    : distance * 1.6
  if (d >= 2)
    lines.push(
      <path
        key="grid"
        d={grid(axis(d, 0), axis(d, orbit ? 2 : 1), orbit ? Math.ceil(floorExtent / step) : count, step)}
        stroke={tint ?? '#9db4ff'}
        opacity={tint ? (!orbit ? 0.17 : 0.22) : orbit ? floorOpacity : 0.11}
        fill="none"
        strokeWidth=".85"
      />,
    )
  if (visible[0]) surface(basis, blue, 'basis')
  if (visible[1]) surface(complement, red, 'null')
  // On short stacked plots, allow room beyond each arrow for its axis label.
  const orbitLength = Math.min(shortSide * 0.438, Math.max(12, shortSide / 2 - 25))
  const verticalInset = clamp((h - 360) * 0.3, 29, 76)
  const axes = eye(d).map((u, i) => {
    const projectedAxis = delta(u)
    const dir = unit(projectedAxis)
    // Keep tick count and world-space endpoints independent of camera angle.
    const foreshortening = orbit ? norm(projectedAxis) / s : 1
    const l = orbit
      ? orbitLength * foreshortening
      : i
        ? Math.max(12, h / 2 - verticalInset)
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
    const unitLength = orbit ? s : norm(projectedAxis)
    const tickStep = step * Math.max(1, Math.ceil(29 / (unitLength * step || 1)))
    const nt = clamp(Math.floor(((orbit ? orbitLength : l) - 6) / (unitLength * tickStep || 1)), 0, 60)
    const fade = clamp((l - 10) / 26, 0, 1)
    return (
      <g
        key={i}
        className="context"
        opacity={fade * (tracing && !(mapping && left && focus.col === i) ? 0.44 : 1)}
      >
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
        <text
          {...(left && mapping ? trace({ col: i }) : {})}
          className={'axis-label ' + (left && mapping && i === focus.col ? 'matched' : '')}
          style={{ fontSize: fontSize * 0.8 }}
          x={axisText[0]}
          y={axisText[1]}
        >
          {left && mapping ? 'e' + subscript(i) : xyz[i]}
        </text>
        {range(2 * nt + 1).map((k) => {
          const t = (k - nt) * tickStep
          if (!t) return null
          const p = point(scale(u, t))
          return (
            <g key={k} opacity={orbit ? clamp((norm(projectedAxis) * tickStep - 4) / 8, 0, 1) : 1}>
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
  const vectorName = (index: number) => (left ? 'r' : 'c') + subscript(index)
  const zeroOutput = multiply && b.every((value) => value === 0)
  const outputName = zeroOutput ? 'Ax = 0' : 'Ax'
  const projections: ReactNode[] = []
  if (projectedX) {
    const p = projectedX
    const tip = point(p)
    const residual = sub(x, p)
    const size = Math.min(10 / s, norm(residual) / 3, norm(p) / 3)
    const along = scale(unit(p), -size)
    const normal = scale(unit(residual), size)
    const corner = add(add(p, along), normal)
    const opacity = hasSelection ? dimmed : 1
    projections.push(
      <g
        key="row-projection"
        className="projection"
        opacity={opacity}
        pointerEvents={spinning ? 'auto' : undefined}
      >
        {line(z, p, green, 2.4)}
        {line(x, p, '#05070d', 4, '', 0.6)}
        <g strokeLinecap="round">{line(x, p, green, 2.7, '.1 6')}</g>
        {line(add(p, along), corner, green, 1.6)}
        {line(add(p, normal), corner, green, 1.6)}
        <circle cx={tip[0]} cy={tip[1]} r="4" fill="#08131a" stroke={green} strokeWidth="2" />
      </g>,
    )
    label(tip, projector ? outputName : 'p', green, delta(p), {}, false, opacity)
  }
  if (dots) {
    if (left)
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
        const traced = matched.some(picked)
        const color = green
        const size = Math.min(10 / s, norm(rel) / 3, norm(v) / 3)
        const dx = scale(unit(v), size),
          dy = scale(unit(rel), size)
        marks.push(
          <g key={'proj' + i} opacity={hasSelection && !traced ? dimmed : 0.58}>
            {line(z, p, green, 2)}
          </g>,
        )
        projections.push(
          <g className="projection" key={'foot' + i} opacity={hasSelection && !traced ? 0.24 : 1}>
            {traced && line(z, p, green, 3.2)}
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
    else
      b.forEach((k, i) => {
        if (focus.row !== i && !focus.rows?.includes(i)) return
        const p = scale(axis(d, i), k)
        marks.push(
          <g key={'measure' + i}>
            {line(b, p, green, 1.5, '3 4')}
            {line(z, p, green, 3)}
          </g>,
        )
        const direction = scale(
          perp(unit(delta(axis(d, i)))),
          i === 0 ? Math.sign(b[1]) || -1 : -(Math.sign(b[0]) || 1),
        )
        label(point(p), fmt(k, 4), green, direction)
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
  ) {
    const a = point(tail),
      p = point(tip),
      v = sub(p, a),
      l = norm(v),
      u = unit(v)
    const size = Math.min(13, l * 0.48),
      bottom = sub(p, scale(u, size)),
      side = scale(perp(u), size * 0.38)
    const isDrag = kind === 'vector'
    const movingTogether = isDrag && linked(i)
    const f = kind === 'sum' ? { col: i } : target(i),
      on = kind === 'sum' ? focus.col === i || (!left && linked(i)) : picked(i)
    const related =
      on ||
      movingTogether ||
      (i === -1 && (focus.x || (dots && rowFocus) || (!left && focus.outputChanged)))
    let opacity = 1
    if (tracing) opacity = related ? 1 : dimmed
    else if (kind === 'sum') opacity = left && dots ? 0.39 : 0.82
    else if (i >= 0 && multiply && (!left || !dots)) opacity = 0.48
    const attrs = isDrag ? dragEvents(i) : trace(f)
    const isPinned =
      isDrag &&
      pinned &&
      (i === -1 ? pinned.x : left ? pinned.row === i || pinned.rows?.includes(i) : pinned.col === i)
    const held = isDrag && drag.current?.index === i
    const resultant = mapping && i === -1
    const key = kind + i + (kind === 'sum' || resultant ? '/' + replay : '')
    marks.push(
      <g
        key={key}
        pointerEvents={spinning && kind === 'result' ? 'auto' : undefined}
        className={'arrow ' + (kind === 'sum' ? 'addition' : resultant ? 'resultant' : '')}
        style={{
          transformOrigin: a[0] + 'px ' + a[1] + 'px',
          animationDelay: kind === 'sum' ? i * 0.38 + 's' : undefined,
          animationDuration: resultant ? x.length * 0.38 + 0.42 + 's' : undefined,
        }}
        opacity={opacity}
      >
        {l >= 2 && (
          <>
            <path
              d={segment(a, sub(p, scale(u, size * 0.72)))}
              stroke={color}
              strokeWidth={weight}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={kind === 'sum' ? '6 4' : ''}
            />
            <polygon
              points={[p, add(bottom, side), sub(bottom, side)].map((q) => q.join(',')).join(' ')}
              fill={color}
            />
          </>
        )}
        {movingTogether && <circle cx={p[0]} cy={p[1]} r="13" fill={color} opacity=".13" />}
        {isPinned && <circle cx={p[0]} cy={p[1]} r="11" fill="none" stroke={color} opacity=".68" />}
        {(l < 2 || isDrag) && (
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
    if (kind !== 'result') {
      // Give draggable vectors precedence where a dashed path covers them.
      const place = kind === 'sum' ? hits.unshift.bind(hits) : hits.push.bind(hits)
      place(
        <g key={key} {...attrs} data-target={text}>
          <path
            d={segment(add(a, scale(u, Math.min(12, l))), p)}
            stroke="transparent"
            strokeWidth="13"
          />
          <circle
            cx={p[0]}
            cy={p[1]}
            r={isDrag ? 17 : 13}
            className={isDrag ? 'grab-tip' : undefined}
            fill="transparent"
            onPointerEnter={() => {
              if (isDrag && orbit && !drag.current) select(i)
            }}
          />
        </g>,
      )
    }
    if (text) {
      // Keep short vector labels off a longer arrow sharing the same shaft.
      const sharedLine =
        i >= 0 &&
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
      label(
        p,
        text,
        color,
        direction,
        kind !== 'result' && !members ? attrs : {},
        on || movingTogether,
        opacity,
        members,
      )
    }
  }
  list.forEach((v, i) => {
    const equal = equalVectorIndices(list, i)
    if (i !== equal[0]) return
    const active = equal.find((k) => picked(k) || linked(k))
    const primary = active ?? equal[0]
    const on = active !== undefined
    const name = equal.map(vectorName).join(' = ')
    const ink = linked(primary) ? blue : on ? (dots && left ? green : white) : '#e6ecff'
    // The shaft follows the selected vector. Each name can be dragged separately.
    arrow(z, v, primary, name, ink, on ? 3.2 : 2.2, 'vector', equal.length > 1 ? equal : undefined)
  })
  if (mapping && left && focus.col !== undefined) {
    const u = axis(d, focus.col)
    const p = point(u)
    marks.push(
      <g key="unit">
        {line(z, u, blue, 2.4)}
        <circle cx={p[0]} cy={p[1]} r="4" fill={blue} />
      </g>,
    )
  }
  if (mapping)
    terms.forEach((_, i) => {
      if (!x[i]) return
      const active = focus.col === i
      arrow(sums[i], sums[i + 1], i, '', active ? white : '#bdc8e3', active ? 3.5 : 2, 'sum')
    })
  if (multiply) {
    arrow(z, original, -1, left ? 'x' : outputName, white, 3.6, left ? 'vector' : 'result')
    if (zeroOutput && !left)
      marks.push(
        <circle key="zero" cx={o[0]} cy={o[1]} r="8" fill="none" stroke={white} strokeWidth="1.5" />,
      )
  }
  const tracedRows = focus.rows ?? (focus.row !== undefined ? [focus.row] : [])
  const outside =
    !transitioning &&
    displayed.some((v) => {
      // Warn for the whole turn instead of flickering as the tip passes an edge.
      if (orbit) return norm(v) * s > Math.min(w, h) / 2
      const [px, py] = point(v)
      return px < 0 || px > w || py < 0 || py > h
    })
  const title = left ? 'Row' : 'Column'
  return (
    <section className="scene" aria-label={title + ' space'}>
      <svg
        ref={scene}
        className={'plot ' + (orbit ? 'orbit' : '')}
        style={{ '--label-size': fontSize + 'px' } as React.CSSProperties}
        role="img"
        aria-label={
          title +
          ' vectors in ' +
          d +
          (d === 1 ? ' dimension. ' : ' dimensions. ') +
          list.map((v) => '(' + v.map((a) => fmt(a, 4)).join(', ') + ')').join(', ')
        }
        onPointerDownCapture={pauseOrbit}
        onPointerDown={(e) => begin(e, -2)}
        onPointerOut={() => {
          if (hoveredTarget.current) resumeAt.current = Math.max(performance.now(), resumeAt.current)
          hoveredTarget.current = null
        }}
        onPointerLeave={() => {
          if (!drag.current) {
            select(null)
            setAxis(-1)
          }
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onDoubleClick={fitPlots}
      >
        <defs>
          {/* Keep the recorded fade proportional to the plane in every aspect ratio. */}
          <radialGradient
            id={'fade' + side}
            gradientUnits={pulledBack ? 'userSpaceOnUse' : 'objectBoundingBox'}
            cx={pulledBack ? o[0] : '50%'}
            cy={pulledBack ? o[1] : '50%'}
            r={pulledBack ? shortSide * 0.75 : '50%'}
          >
            <stop offset="40%" stopColor="white" />
            <stop offset="100%" stopColor="white" stopOpacity={pulledBack ? 0.12 : 0} />
          </radialGradient>
          <mask id={'mask' + side} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h}>
            <rect width={w} height={h} fill={'url(#fade' + side + ')'} />
          </mask>
        </defs>
        <g pointerEvents="none">
          <g className="context" opacity={tracing ? 0.38 : 1} mask={'url(#mask' + side + ')'}>
            {lines}
          </g>
          {axes}
          {marks}
          {projections}
          <circle cx={o[0]} cy={o[1]} r="3" fill="#e6ecff" />
        </g>
        {hits}
        <g pointerEvents="none">{labels}</g>
        {handles}
        {drag.current?.pending && (
          <circle
            pointerEvents="none"
            cx={point(drag.current.pending)[0]}
            cy={point(drag.current.pending)[1]}
            r="7"
            stroke={blue}
            fill="#111a33"
            strokeWidth="2"
          />
        )}
      </svg>
      {dots && left && tracedRows.length > 0 && (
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
      {outside && (
        <button className="fit-tip" onClick={fitPlots}>
          Fit plots
        </button>
      )}
      {activeAxis >= 0 && anchor ? (
        <span className="guide">
          {xyz[activeAxis]} = {fmt(anchor[activeAxis], 4)}
        </span>
      ) : (
        guide && (
          <span className="guide">
            {guide.label}
            {drag.current?.pending && ' · release to snap'}
          </span>
        )
      )}
    </section>
  )
}
