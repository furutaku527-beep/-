import { useLayoutEffect, useRef, useState } from 'react'
import { niceTicks } from '../logic/growth'

export interface Slot {
  /** 軸の表示 */
  tick: string
  /** くわしい表示（選んだとき・表） */
  label: string
  /** null は記録なし */
  v: number | null
}

const H = 190
const TOP = 12
const BOTTOM = 24
const RIGHT = 10

/** 成長のグラフ。さわる（なぞる）と、その日の数が上に出る */
export function TrendChart({
  kind,
  slots,
  fmt,
  fmtTick = fmt,
  minStep,
  maxValue,
  name,
  view = '',
}: {
  kind: 'bar' | 'line'
  slots: Slot[]
  fmt: (v: number) => string
  fmtTick?: (v: number) => string
  /** 目もりの最小の間隔 */
  minStep?: number
  /** これより上に目もりを出さない（正解率の100%など） */
  maxValue?: number
  /** 何のグラフか（読み上げ） */
  name: string
  /** 表示の切り替え（期間・条件など）。変わったら、選んでいた点を最新に戻す */
  view?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(0)
  const [sel, setSel] = useState<number | null>(null)
  // key で作り直すと、一瞬グラフが消えてページが短くなり、画面が上に戻ってしまうので、中身だけ入れかえる
  const [shown, setShown] = useState(view)
  if (shown !== view) {
    setShown(view)
    setSel(null)
  }
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const on = () => setW(el.clientWidth)
    on()
    const ro = new ResizeObserver(on)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const has = slots.map((s, i) => (s.v === null ? -1 : i)).filter((i) => i >= 0)
  const vals = has.map((i) => slots[i].v as number)
  const hi = Math.max(...vals, 0)
  const lo = kind === 'bar' ? 0 : Math.min(...vals)
  // 線は変化が見えるように、0からではなく記録の近くから描く
  const spread = Math.max(hi - lo, hi * 0.1)
  let ticks = niceTicks(kind === 'bar' ? 0 : Math.max(0, lo - spread * 0.1), kind === 'bar' ? Math.max(hi, minStep ?? 1e-6) : hi + spread * 0.05, minStep)
  if (maxValue !== undefined) ticks = ticks.filter((t) => t <= maxValue)
  const y0 = ticks[0]
  const y1 = Math.max(ticks[ticks.length - 1], hi)
  const left = 12 + Math.max(...ticks.map((t) => fmtTick(t).length)) * 7
  const pw = Math.max(0, W - left - RIGHT)
  const band = pw / Math.max(1, slots.length)
  const x = (i: number) => left + band * (i + 0.5)
  const y = (v: number) => TOP + (H - TOP - BOTTOM) * (1 - (v - y0) / (y1 - y0 || 1))

  // 選んでいなければ、いちばん新しい記録
  const cur = sel !== null && slots[sel] ? sel : (has[has.length - 1] ?? null)
  const every = Math.max(1, Math.ceil(slots.length / Math.max(2, Math.floor(pw / 52))))

  const pick = (ev: React.PointerEvent<SVGSVGElement>) => {
    const px = ev.clientX - ev.currentTarget.getBoundingClientRect().left
    let i = Math.min(slots.length - 1, Math.max(0, Math.floor((px - left) / band)))
    // 線は記録のある、いちばん近いところに合わせる
    if (kind === 'line' && has.length) i = has.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a))
    setSel(i)
  }
  const onKey = (ev: React.KeyboardEvent) => {
    const d = ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : 0
    if (!d || cur === null) return
    ev.preventDefault()
    let i = cur + d
    if (kind === 'line') while (i >= 0 && i < slots.length && slots[i].v === null) i += d
    if (i >= 0 && i < slots.length) setSel(i)
  }

  const barW = Math.max(2, Math.min(24, band - 2))
  const line = has.map((i, k) => `${k ? 'L' : 'M'} ${x(i)} ${y(slots[i].v as number)}`).join(' ')
  const dots = has.length <= 31 && pw / Math.max(1, has.length) >= 9

  return (
    <div className="chart" ref={ref}>
      <div className="chart-read" aria-live="polite">
        {cur !== null && (
          <>
            <strong>{slots[cur].v === null ? '記録なし' : fmt(slots[cur].v as number)}</strong> {slots[cur].label}
          </>
        )}
      </div>
      {W > 0 && (
        <svg
          width={W}
          height={H}
          tabIndex={0}
          role="img"
          aria-label={`${name}のグラフ`}
          onPointerDown={pick}
          onPointerMove={(ev) => (ev.pointerType === 'mouse' || ev.buttons > 0) && pick(ev)}
          onKeyDown={onKey}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={W - RIGHT} y1={y(t)} y2={y(t)} className="chart-grid" />
              <text x={left - 6} y={y(t) + 4} textAnchor="end" className="chart-tick">
                {fmtTick(t)}
              </text>
            </g>
          ))}
          {slots.map((s, i) => {
            // 右端（今日）から数えて等間隔に
            if ((slots.length - 1 - i) % every) return null
            const w = s.tick.length * 3.2
            return (
              <text key={i} x={Math.min(W - w - 1, Math.max(w, x(i)))} y={H - 7} textAnchor="middle" className="chart-tick">
                {s.tick}
              </text>
            )
          })}
          {cur !== null && kind === 'line' && (
            <line x1={x(cur)} x2={x(cur)} y1={TOP} y2={H - BOTTOM} className="chart-cross" />
          )}
          {kind === 'bar' &&
            slots.map((s, i) => {
              if (!s.v) return null
              const h = y(0) - y(s.v)
              const r = Math.min(4, barW / 2, h)
              const l = x(i) - barW / 2
              return (
                <path
                  key={i}
                  className={`chart-bar ${i === cur ? 'on' : ''}`}
                  d={`M ${l} ${y(0)} v ${-(h - r)} q 0 ${-r} ${r} ${-r} h ${barW - 2 * r} q ${r} 0 ${r} ${r} v ${h - r} Z`}
                />
              )
            })}
          {kind === 'line' && <path d={line} className="chart-line" />}
          {kind === 'line' &&
            has.map((i) =>
              dots || i === cur || i === has[has.length - 1] ? (
                <circle
                  key={i}
                  cx={x(i)}
                  cy={y(slots[i].v as number)}
                  r={i === cur ? 6 : 4}
                  className="chart-dot"
                />
              ) : null,
            )}
        </svg>
      )}
    </div>
  )
}
