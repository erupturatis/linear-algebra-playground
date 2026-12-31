// Presentation only. Never change panel sizes, plot geometry or hit testing.
export async function overlay(page, plan) {
  const VIEW_W = 1440,
    VIEW_H = 810
  const serif = plan.captionStyle === 'serif'
  await page.addStyleTag({
    content: `
    .controls-drawer,.pane-expand {opacity:var(--show-controls,1)}
      #film-veil {
        position: fixed; inset: 0; z-index: 9996; pointer-events: none;
        background: #060913; opacity: 0;
      }
      #film-breather {
        position: fixed; inset: 0; z-index: 9997; pointer-events: none;
        display: flex; align-items: center; justify-content: center;
        font-family: 'Inter Variable', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        font-weight: 400; font-size: 38px; letter-spacing: -0.02em; color: #f0f4ff;
        opacity: 0;
      }
      #film-caption, .film-split-label {
        position: fixed; bottom: 22px; z-index: 9998; pointer-events: none;
        font-family: 'Inter Variable', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        font-weight: 400; font-size: 29px; line-height: 1.3; letter-spacing: -0.018em;
        color: #eef3ff; text-align: center; white-space: nowrap;
        padding: 9px 24px; border-radius: 999px;
        background: rgba(6, 9, 19, 0.78); backdrop-filter: blur(10px);
        text-shadow: 0 2px 12px rgba(0, 0, 0, 0.72); opacity: 0;
      }
      #film-caption { left: 50%; transform: translateX(-50%); }
      #film-split-left { left: 25%; transform: translateX(-50%); }
      #film-split-right { left: 75%; transform: translateX(-50%); }
      #film-endcard {
        position: fixed; inset: 0; z-index: 9998; pointer-events: none;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        text-align: center; gap: 10px; opacity: 0;
      }
      #film-endcard .end-title {
        font-family: 'Inter Variable', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        font-weight: 500; letter-spacing: -0.022em; font-size: 42px; color: #f5f8ff;
      }
      #film-endcard .end-url {
        font-family: 'Inter Variable', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        font-weight: 400; font-size: 22px; letter-spacing: -0.005em; color: #9db4ff;
      }
      #film-cursor-layer {
        position: fixed; inset: 0; z-index: 9999; pointer-events: none; overflow: visible;
      }
    ${
      serif
        ? `
    #matrix-playground :is(.controls-drawer,.pane-expand,.legend,.notice,.drag-hint) {opacity:var(--show-controls,1)}
    #matrix-playground .drag-hint {visibility:hidden}
    #film-caption, .film-split-label, #film-endcard .end-title {font-family: Georgia, serif;letter-spacing:0}
    #film-caption, .film-split-label {font-size:42px; line-height:1.2; background:rgba(0,0,0,.62); border-radius:14px; padding: 12px 25px; backdrop-filter:none; bottom:30px}
    #film-endcard .end-title {font-size:68px}
    #film-endcard .end-url {font-size:34px}
    `
        : ''
    }
    `,
  })

  await page.evaluate(
    ({ w, h }) => {
      const mk = (tag, id, cls, html) => {
        const el = document.createElement(tag)
        el.id = id
        if (cls) el.className = cls
        if (html) el.innerHTML = html
        document.body.appendChild(el)
        return el
      }
      mk('div', 'film-veil')
      mk('div', 'film-breather', '', ``)
      mk('div', 'film-caption')
      mk('div', 'film-split-left', 'film-split-label')
      mk('div', 'film-split-right', 'film-split-label')
      mk('div', 'film-endcard', '', `<div class="end-title"></div><div class="end-url"></div>`)
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.id = 'film-cursor-layer'
      svg.setAttribute('width', String(w))
      svg.setAttribute('height', String(h))
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
      svg.innerHTML = `
        <defs>
          <filter id="cshadow" x="-40%" y="-40%" width="200%" height="200%">
            <feDropShadow dx="0" dy="5" stdDeviation="6" flood-color="#000000" flood-opacity="0.72"/>
          </filter>
        </defs>
        <g id="film-pairs"></g>
        <circle id="cursor-ring" cx="0" cy="0" r="18" fill="rgba(140, 196, 255, 0.22)" stroke="#ffffff" stroke-width="2.4" opacity="0"/>
        <g id="cursor-g" opacity="0" filter="url(#cshadow)">
          <g transform="scale(1.3)">
            <path d="M0 0 L0 21 L5.5 16.3 L9.2 24.4 L12.4 22.9 L8.7 14.8 L15.5 14.8 Z"
              fill="#ffffff" stroke="#080c18" stroke-width="1.35" stroke-linejoin="round"/>
          </g>
        </g>
      `
      document.body.appendChild(svg)
    },
    { w: VIEW_W, h: VIEW_H },
  )

  return async (tick, pointer) => {
    const t = tick / 60
    const clip = plan.shots.find((c) => t >= c.start && t < c.start + c.dur)
    const cap = plan.captions.find((c) => t >= c.start && t < c.start + c.dur)
    const ease = (v) => {
      const u = Math.max(0, Math.min(1, v))
      return u * u * (3 - 2 * u)
    }
    const alpha = cap
      ? Math.min(ease((t - cap.start) / 0.28), ease((cap.start + cap.dur - t) / 0.28))
      : 0
    const opacity = clip?.controls === false ? 0 : clip?.hideAtEnd ? ease((clip.start+clip.dur-t)/.8) : 1
    const card = clip?.card === 'end' && cap !== plan.captions.at(-1) ? null : clip?.card
    const since = clip ? t - clip.start : 0
    const veil = Math.max(
      serif ? 0 : 1 - ease(t / 0.45),
      clip?.fadeIn ? 1 - ease(since / clip.fadeIn) : 0,
      clip?.fadeOut ? 1 - ease((clip.dur - since) / clip.fadeOut) : 0,
      1 - ease((plan.ticks / 60 - t) / (serif ? 0.55 : 1.2)),
      card === 'interlude'
        ? Math.min(ease(since / 0.45), ease((clip.dur - since) / 0.35))
        : card === 'end' && cap
          ? 0.92 * ease((t - cap.start) / 0.55)
          : 0,
    )
    const samples = clip?.samples ? Math.min(ease(since / 0.45), ease((clip.dur - since) / 0.5)) : 0
    await page.evaluate(
      ({ pointer, cap, alpha, card, opacity, veil, samples }) => {
        const byId = (id) => document.getElementById(id)
        document.documentElement.style.setProperty('--show-controls', String(opacity))
        const [x, y] = pointer.xy
        const cursor = byId('cursor-g'),
          ring = byId('cursor-ring')
        cursor.setAttribute('transform', 'translate(' + x + ',' + y + ')')
        cursor.setAttribute('opacity', pointer.visible ? 1 : 0)
        ring.setAttribute('cx', x)
        ring.setAttribute('cy', y)
        ring.setAttribute('opacity', pointer.visible && pointer.down ? 0.85 : 0)
        // Corresponding samples come from the same indices on the two actual traces.
        const layer = byId('film-pairs')
        layer.replaceChildren()
        if (samples) {
          for (const curve of document.querySelectorAll('.circle-trace polyline')) {
            const matrix = curve.getScreenCTM()
            for (let i = 1; i < 10; i++) {
              const p = curve.points
                .getItem(Math.round((i * (curve.points.length - 1)) / 10))
                .matrixTransform(matrix)
              const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
              dot.setAttribute('cx', p.x)
              dot.setAttribute('cy', p.y)
              dot.setAttribute('fill', getComputedStyle(curve).stroke)
              dot.setAttribute('r', 4.4)
              dot.setAttribute('opacity', samples * (1 - i * 0.065))
              layer.appendChild(dot)
            }
          }
        }
        const title = cap?.title ?? ''
        const parts = title.split('|').map((v) => v.trim())
        const ending = card === 'end' && !!cap
        const centered = card === 'interlude'
        const show = (id, text, visible) => {
          const el = byId('film-' + id)
          el.style.opacity = visible ? alpha : 0
          if (visible && el.textContent !== text) {
            const word = cap?.emphasis
            const i = word ? text.indexOf(word) : -1
            if (i < 0) el.textContent = text
            else {
              const accent = document.createElement('em')
              accent.textContent = word
              el.replaceChildren(text.slice(0, i), accent, text.slice(i + word.length))
            }
          }
        }
        show('caption', title, !centered && !ending && parts.length === 1)
        show('split-left', parts[0], parts.length === 2)
        show('split-right', parts[1], parts.length === 2)
        show('breather', title, centered)
        const end = byId('film-endcard')
        end.style.opacity = ending ? alpha : 0
        if (ending) {
          const url = title.match(/(?:https?:\/\/)?[\w.-]+\.[a-z]+\/\S+/i)?.[0]
          end.querySelector('.end-title').textContent = url ? title.replace(url, '').trim() : title
          end.querySelector('.end-url').textContent = url || cap.description || ''
        }
        byId('film-veil').style.opacity = veil
      },
      { pointer, cap, alpha, card, opacity, veil, samples },
    )
  }
}
