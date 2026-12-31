import { homeView } from './projection'
import { memo, useState, useRef } from 'react'
import { flushSync } from 'react-dom'
import katex from 'katex'
import { parseEntry, fractionLabel, range, cellStepPixels, cellStep } from './math'
export type Focus = {
  row?: number
  col?: number
  x?: boolean
  changed?: number[]
  outputs?: number[]
  rows?: number[]
}
export type Camera = {
  angle: number
  tilt: number
  zoom: number
  // Scale the entire 3D diagram, including the axes and finite plane.
  sceneScale?: number
  framing?: number
  perspective?: number
  planeOnly?: boolean
  // Reveal the right angle between Ax and the left null space.
  rightAngle?: number
  // Optional offsets from arrow tips, in em, for a scripted camera shot.
  labelOffsets?: Record<number, [number, number]>
}
export const cameraDefault: Camera = homeView
export const MathText = memo(function MathText({ tex }: { tex: string }) {
  return (
    <span
      className="math"
      dangerouslySetInnerHTML={{
        __html: katex.renderToString(tex, { throwOnError: false, output: 'htmlAndMathml' }),
      }}
    />
  )
})
export const fmt = (n: number, d = 5) => String(Number(n.toPrecision(d))).replace('-', '−')
export const subscript = (i: number) => '₁₂₃'[i]
export const coord = (d: number) => 'ℝ' + '¹²³'[d - 1]
// KaTeX_Main digits are half an em wide. Allow extra room for a minus sign.
function textWidth(text: string) {
  return (
    text.length * 0.5 +
    (text.includes('−') ? 0.3 : 0) -
    (text.includes('.') ? 0.2 : 0) -
    (text.includes('.') ? 0.2 : 0)
  )
}
function cellFont(text: string) {
  const size = `min(19px, calc((var(--cell) - 6px) / ${textWidth(text)}))`
  return `max(var(--min-digit), ${size})`
}
export function Field({
  value,
  onChange,
  label,
  active,
  measured,
  hover,
  editing,
  leave,
  pin,
}: {
  value: number
  onChange: (v: number) => void
  label: string
  active: boolean
  measured: boolean
  hover: () => void
  editing: (active: boolean) => void
  leave: () => void
  pin: () => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const drag = useRef<{ x: number; v: number; moved: boolean } | null>(null)
  const startValue = useRef(value)
  const fraction = fractionLabel(value)
  const str = draft ?? fraction?.replace('-', '−') ?? fmt(value, 4)
  return (
    <input
      type="text"
      inputMode="text"
      aria-label={label}
      aria-invalid={draft !== null && parseEntry(draft) === null}
      className={'number ' + (active ? 'active' : '') + (measured ? ' measured' : '')}
      style={{ fontSize: cellFont(str) }}
      title={
        label + ' · ' + (fraction ?? fmt(value, 4)) + ' · Drag or enter a number or fraction, e.g. 1/3'
      }
      value={str}
      onPointerEnter={hover}
      onPointerLeave={leave}
      onFocus={(e) => {
        editing(true)
        startValue.current = value
        // Replace display formatting (including the minus sign) before selecting
        // so the first keystroke or paste replaces the entire editable value.
        flushSync(() => setDraft(fraction ?? String(value)))
        e.currentTarget.select()
      }}
      onBlur={() => {
        if (draft !== null && parseEntry(draft) === null) onChange(startValue.current)
        editing(false)
        setDraft(null)
        leave()
      }}
      onChange={(e) => {
        const s = e.target.value.replace(/−/g, '-').replace(',', '.')
        setDraft(s)
        const next = parseEntry(s)
        if (next !== null) onChange(next)
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || document.activeElement === e.currentTarget) return
        // A drag on a different cell must release the previous typing focus.
        if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
        hover()
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { x: e.clientX, v: value, moved: false }
      }}
      onPointerMove={(e) => {
        const g = drag.current
        if (!g) return
        const dx = e.clientX - g.x
        if (Math.abs(dx) > 3) g.moved = true
        if (g.moved)
          onChange(Number((g.v + Math.round(dx / cellStepPixels) * cellStep(e.shiftKey)).toFixed(12)))
      }}
      onPointerCancel={() => (drag.current = null)}
      onPointerUp={(e) => {
        if (drag.current && !drag.current.moved) {
          e.currentTarget.focus()
          e.currentTarget.select()
        }
        drag.current = null
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Escape') {
          if (e.key === 'Escape') onChange(startValue.current)
          e.currentTarget.blur()
          if (e.key === 'Enter') pin()
        }
        if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
          e.preventDefault()
          setDraft(null)
          onChange(Number((value + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 0.1 : 1)).toFixed(12)))
        }
      }}
    />
  )
}
export function MatrixBox({
  data,
  name,
  focus,
  setHover,
  setEditing,
  pin,
  edit,
  fixed,
}: {
  data: number[][]
  fixed: Focus | null
  name: 'A' | 'x' | 'b'
  focus: Focus
  setHover: (f: Focus | null) => void
  setEditing: (f: Focus | null) => void
  pin: (f: Focus) => void
  edit?: (i: number, j: number, n: number) => void
}) {
  // Reserve enough room for four significant figures even on a narrow phone.
  const longest = Math.max(...data.flat().map((n) => textWidth((edit && fractionLabel(n)) || fmt(n, 4))))
  const m = data.length,
    n = data[0].length
  const activeR = (i: number) => focus.row === i || !!focus.rows?.includes(i)
  const linkedRow = (i: number) => focus.col !== undefined && focus.changed?.includes(i)
  const linkedCol = (j: number) => (focus.row !== undefined || focus.x) && focus.changed?.includes(j)
  const events = (f: Focus) => ({
    onPointerEnter: () => setHover(f),
    onPointerLeave: () => setHover(null),
    onFocus: () => setHover(f),
    onBlur: () => setHover(null),
    onClick: () => pin(f),
  })
  return (
    <div
      className={'matrix ' + name}
      data-columns={n}
      style={
        {
          gridTemplateColumns: 'repeat(' + n + ',var(--cell))',
          '--cell': `max(var(--compact-cell), ${longest} * var(--min-digit) + 6px)`,
        } as React.CSSProperties
      }
    >
      <span className="matrix-name">{name === 'b' ? 'Ax' : name}</span>
      {name === 'A' && (
        <>
          {range(m).map((i) => (
            <button
              key={i}
              style={{ top: ((i + 0.5) * 100) / m + '%' }}
              className={'row-tag ' + (activeR(i) || linkedRow(i) ? 'marked' : '')}
              aria-label={'Row ' + (i + 1)}
              aria-pressed={fixed?.row === i || !!fixed?.rows?.includes(i)}
              {...events({ row: i })}
            >
              r{subscript(i)}
            </button>
          ))}
          {range(n).map((j) => (
            <button
              key={j}
              style={{ left: ((j + 0.5) * 100) / n + '%' }}
              className={'col-tag ' + (focus.col === j || linkedCol(j) ? 'marked' : '')}
              aria-label={'Column ' + (j + 1)}
              aria-pressed={fixed?.col === j}
              {...events({ col: j })}
            >
              c{subscript(j)}
            </button>
          ))}
        </>
      )}
      {data.map((r, i) =>
        r.map((v, j) => {
          const f = name === 'A' ? { row: i, col: j } : name === 'x' ? { col: i, x: true } : { row: i }
          let active = activeR(i) || focus.col === j
          if (name === 'x') {
            active =
              focus.col === i ||
              (!!focus.x && focus.col === undefined && (focus.changed?.includes(i) ?? true))
          } else if (name === 'b') {
            active = focus.outputs?.includes(i) ?? activeR(i)
          } else if (focus.changed) {
            active = focus.x
              ? focus.changed.includes(j)
              : !!((focus.row === i && linkedCol(j)) || (focus.col === j && linkedRow(i)))
          }
          const label = name === 'A' ? 'A ' + (i + 1) + ', ' + (j + 1) : name + ' ' + (i + 1)
          return edit ? (
            <Field
              key={label}
              label={label}
              active={!!active}
              measured={!!active && activeR(i) && name === 'A'}
              hover={() => setHover(f)}
              editing={(active) => setEditing(active ? f : null)}
              leave={() => setHover(null)}
              pin={() => pin(f)}
              value={v}
              onChange={(n) => edit(i, j, n)}
            />
          ) : (
            <button
              className={'result ' + (active ? 'active' : '')}
              key={i}
              aria-label={'Output ' + (i + 1) + ', value ' + fmt(v, 4)}
              aria-pressed={fixed?.row === i || !!fixed?.rows?.includes(i)}
              title={fmt(v, 4)}
              {...events(f)}
              style={{ fontSize: cellFont(fmt(v, 4)) }}
            >
              {fmt(v, 4)}
            </button>
          )
        }),
      )}
    </div>
  )
}
