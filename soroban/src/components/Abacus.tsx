import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import woodUrl from '../assets/wood.png'
import {
  type BoardSpec,
  type Digits,
  type Move,
  type Part,
  FINGER_NAME,
  earthOf,
  fingerOf,
  formatNumber,
  heavenOf,
  isDotRod,
  placeName,
  valueFromDigits,
} from '../logic/board'
import { type BeadStyle, useStore } from '../store'

interface Props {
  digits: Digits
  spec: BoardSpec
  /** 珠をタップ（dir なし）またはスワイプ（dir あり）したとき。未指定なら触れない盤 */
  onTap?: (rod: number, part: Part, k: number, dir?: 'up' | 'down') => void
  /** 次に動かす珠の案内 */
  hint?: Move | null
  /** 盤全体の色フラッシュ */
  flash?: 'ok' | 'ng' | null
  showPlaces?: boolean
  showValue?: boolean
  /** 問題を解いている途中の数として小さく出す（「いまの盤」） */
  live?: boolean
  /** 1本の桁の最大幅(px) */
  maxRod?: number
  /** 盤（位の名前・指の案内・数の表示を含む）の高さの上限(px)。横画面で使う */
  maxHeight?: number
  /** 珠の濃さ（0 で見えない。見えなくてもさわれる） */
  beadOpacity?: number
}

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth)
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

/** そろばん珠の断面（ひし形の両円すい。中央の稜線は少し丸く、上下は軸の通る平らな面） */
function beadPath(w: number, h: number): string {
  const a = w / 2
  const b = h / 2
  const f = w * 0.15 // 上下の平らな面の半幅
  return [
    `M ${-a} 0`,
    `C ${-a} ${-b * 0.12} ${-a * 0.5} ${-b} ${-f} ${-b}`,
    `L ${f} ${-b}`,
    `C ${a * 0.5} ${-b} ${a} ${-b * 0.12} ${a} 0`,
    `C ${a} ${b * 0.12} ${a * 0.5} ${b} ${f} ${b}`,
    `L ${-f} ${b}`,
    `C ${-a * 0.5} ${b} ${-a} ${b * 0.12} ${-a} 0`,
    'Z',
  ].join(' ')
}

const BEAD_STOPS: Record<BeadStyle, [number, string][]> = {
  // 樺（かば）玉：赤みのある濃い茶色、つやあり
  kaba: [
    [0, '#2e1407'],
    [0.14, '#5a2c13'],
    [0.32, '#8e4f28'],
    [0.43, '#c88550'],
    [0.485, '#e2a874'],
    [0.5, '#5b2a10'],
    [0.56, '#43200c'],
    [0.78, '#2c1307'],
    [1, '#1a0b03'],
  ],
  // 柘植（つげ）玉：明るい黄色
  tsuge: [
    [0, '#7c5a1e'],
    [0.16, '#b48a3e'],
    [0.34, '#dcb56a'],
    [0.45, '#f3d796'],
    [0.488, '#fff0c4'],
    [0.5, '#a57b32'],
    [0.58, '#b58b43'],
    [0.82, '#8e6a2a'],
    [1, '#634616'],
  ],
}

interface Drag {
  rod: number
  part: Part
  k: number
  y0: number
  acted: boolean
  id: number
}

export function Abacus({ digits, spec, onTap, hint, flash, showPlaces, showValue, live, maxRod = 62, maxHeight, beadOpacity = 1 }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const beadStyle: BeadStyle = useStore((s) => s.prefs.beadStyle) ?? 'kaba'
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const id = (n: string) => `${uid}${n}`

  // ── 寸法（px）──
  const usable = Math.max(0, width - 4)
  // 盤の高さは桁の間隔のおよそ5倍。位の名前・指の案内・数の表示の分を引いて高さからも上限を決める
  // 指の案内は出たり消えたりするので、いつもその分を空けておく（盤の大きさが変わらないように）
  const extraH = (showPlaces ? 20 : 0) + 22 + (showValue ? (live ? 28 : 34) : 0)
  const byHeight = maxHeight ? Math.floor((maxHeight - extraH) / 5.05) : Infinity
  const p = width ? Math.max(18, Math.min(maxRod, byHeight, Math.floor(usable / (spec.rods + 0.7)))) : 0 // 桁の間隔
  const side = Math.round(p * 0.35)
  const rail = Math.round(p * 0.36)
  const bw = p * 0.95
  const bh = Math.round(p * 0.56)
  const beamH = Math.max(7, Math.round(p * 0.27))
  const slack = Math.max(2, Math.round(p * 0.05))
  const heavenH = bh * 2 + slack
  const earthH = bh * 5 + slack
  const W = side * 2 + p * spec.rods
  const H = rail * 2 + heavenH + beamH + earthH
  const beamY = rail + heavenH
  const earthTop = beamY + beamH
  const rodW = Math.max(3, p * 0.085)
  const path = beadPath(bw, bh)

  // ── 押した感覚・スワイプ ──
  const [pressed, setPressed] = useState<string | null>(null)
  useEffect(() => {
    if (!pressed) return
    const t = setTimeout(() => setPressed(null), 140)
    return () => clearTimeout(t)
  }, [pressed])
  const drag = useRef<Drag | null>(null)

  const act = (d: Drag, dir?: 'up' | 'down') => {
    setPressed(`${d.rod}${d.part}${d.k}`)
    onTap?.(d.rod, d.part, d.k, dir)
  }
  const down = (rod: number, part: Part, k: number) => (ev: React.PointerEvent) => {
    if (!onTap) return
    ev.preventDefault()
    drag.current = { rod, part, k, y0: ev.clientY, acted: false, id: ev.pointerId }
    try {
      ;(ev.currentTarget as SVGGElement).ownerSVGElement?.setPointerCapture(ev.pointerId)
    } catch {
      /* 一部ブラウザではキャプチャ不可 */
    }
  }
  const move = (ev: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.acted || d.id !== ev.pointerId) return
    const dy = ev.clientY - d.y0
    if (Math.abs(dy) >= Math.max(6, bh * 0.28)) {
      d.acted = true
      act(d, dy < 0 ? 'up' : 'down')
    }
  }
  const up = (ev: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== ev.pointerId) return
    drag.current = null
    if (!d.acted) act(d)
  }

  // ── ヒント対象の珠 ──
  const hintBeads = new Set<string>()
  let hintTarget: string | null = null
  if (hint) {
    if (hint.part === 'h') {
      hintTarget = `${hint.rod}h0`
      hintBeads.add(hintTarget)
    } else if (hint.to > hint.from) {
      for (let k = hint.from; k < hint.to; k++) hintBeads.add(`${hint.rod}e${k}`)
      hintTarget = `${hint.rod}e${hint.to - 1}`
    } else {
      for (let k = hint.to; k < hint.from; k++) hintBeads.add(`${hint.rod}e${k}`)
      hintTarget = `${hint.rod}e${hint.to}`
    }
  }
  const hintArrow = hint ? (hint.part === 'h' ? (hint.to ? '↓' : '↑') : hint.to > hint.from ? '↑' : '↓') : ''

  const beads: React.ReactNode[] = []
  const rodEls: React.ReactNode[] = []
  const dots: React.ReactNode[] = []
  for (let col = 0; col < spec.rods; col++) {
    const rod = spec.rods - 1 - col
    const cx = side + p * col + p / 2
    const d = digits[rod] ?? 0
    const h = heavenOf(d)
    const e = earthOf(d)
    rodEls.push(
      <rect key={rod} x={cx - rodW / 2} y={rail - 1} width={rodW} height={H - rail * 2 + 2} fill={`url(#${id('rod')})`} />,
    )
    if (isDotRod(rod, spec.unit))
      dots.push(
        <g key={rod}>
          <circle cx={cx} cy={beamY + beamH / 2 + 0.6} r={Math.max(2, p * 0.05)} fill="rgba(0,0,0,0.45)" />
          <circle cx={cx} cy={beamY + beamH / 2} r={Math.max(2, p * 0.05)} fill={`url(#${id('dot')})`} />
        </g>,
      )
    const pushBead = (part: Part, k: number, cy: number) => {
      const key = `${rod}${part}${k}`
      const hl = hintBeads.has(key)
      const target = hintTarget === key
      beads.push(
        <g
          key={key}
          className={`ab-bead${pressed === key ? ' pressed' : ''}`}
          style={{ transform: `translate(${cx}px, ${cy}px)` }}
          onPointerDown={down(rod, part, k)}
          data-bead={key}
          data-target={target ? '1' : undefined}
        >
          <ellipse
            cx={p * 0.04}
            cy={bh * 0.16}
            rx={bw * 0.5}
            ry={bh * 0.52}
            fill={`url(#${id('shadow')})`}
          />
          {hl && <path d={path} className="ab-glow" fill="none" stroke="#ffd23a" strokeWidth={Math.max(3, p * 0.09)} />}
          <path d={path} fill={`url(#${id('bv')})`} />
          <path d={path} fill={`url(#${id('bh')})`} />
          <ellipse cx={-bw * 0.13} cy={-bh * 0.22} rx={bw * 0.2} ry={bh * 0.08} fill={`url(#${id('spec')})`} />
          <path
            d={`M ${-bw * 0.44} ${-0.6} L ${bw * 0.44} ${-0.6}`}
            stroke="rgba(255,236,205,0.35)"
            strokeWidth={0.9}
          />
          {hl && <path d={path} fill={target ? 'rgba(255,196,30,0.62)' : 'rgba(255,196,30,0.38)'} />}
          {pressed === key && <path d={path} fill="rgba(255,255,255,0.18)" />}
          {target && (
            <text
              className="ab-arrow"
              x={0}
              y={bh * 0.17}
              textAnchor="middle"
              fontSize={Math.max(12, bh * 0.62)}
              fontWeight={900}
            >
              {hintArrow}
            </text>
          )}
          <rect x={-p / 2} y={-bh / 2} width={p} height={bh} fill="#000" fillOpacity={0} />
        </g>,
      )
    }
    // 5珠：離れていれば上枠に、入っていれば梁に付く
    pushBead('h', 0, h ? beamY - bh / 2 : rail + bh / 2)
    // 1珠：k=0 が梁に近い
    for (let k = 0; k < 4; k++) {
      const active = k < e
      pushBead('e', k, active ? earthTop + bh * k + bh / 2 : earthTop + slack + bh * (k + 1) + bh / 2)
    }
  }

  const finger = hint ? FINGER_NAME[fingerOf(hint)] : ''
  const r = Math.round(p * 0.16)
  const framePath = `M ${r} 0 H ${W - r} Q ${W} 0 ${W} ${r} V ${H - r} Q ${W} ${H} ${W - r} ${H} H ${r} Q 0 ${H} 0 ${H - r} V ${r} Q 0 0 ${r} 0 Z M ${side} ${rail} V ${H - rail} H ${W - side} V ${rail} Z`

  return (
    <div className="ab-wrap" ref={ref}>
      {showValue &&
        (live ? (
          <div className="ab-value live">
            いまの盤<strong>{formatNumber(valueFromDigits(digits, spec.unit))}</strong>
          </div>
        ) : (
          <div className="ab-value">{formatNumber(valueFromDigits(digits, spec.unit))}</div>
        ))}
      {p > 0 && (
        <>
          <div
            className={`ab-frame ${flash ? `flash-${flash}` : ''} ${onTap ? 'touchable' : ''}`}
            style={{ width: W, height: H, borderRadius: r }}
          >
            <svg
              width={W}
              height={H}
              viewBox={`0 0 ${W} ${H}`}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => (drag.current = null)}
            >
              <defs>
                <pattern id={id('wood')} patternUnits="userSpaceOnUse" width={720} height={135}>
                  <image href={woodUrl} width={720} height={135} preserveAspectRatio="none" />
                </pattern>
                <pattern
                  id={id('woodv')}
                  patternUnits="userSpaceOnUse"
                  width={720}
                  height={135}
                  patternTransform="rotate(90)"
                >
                  <image href={woodUrl} width={720} height={135} preserveAspectRatio="none" />
                </pattern>
                <linearGradient id={id('bv')} x1="0" y1="0" x2="0" y2="1">
                  {BEAD_STOPS[beadStyle].map(([o, c]) => (
                    <stop key={o} offset={o} stopColor={c} />
                  ))}
                </linearGradient>
                <linearGradient id={id('bh')} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#000" stopOpacity="0.5" />
                  <stop offset="0.2" stopColor="#000" stopOpacity="0.06" />
                  <stop offset="0.42" stopColor="#fff" stopOpacity="0.07" />
                  <stop offset="0.8" stopColor="#000" stopOpacity="0.08" />
                  <stop offset="1" stopColor="#000" stopOpacity="0.55" />
                </linearGradient>
                <radialGradient id={id('spec')}>
                  <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
                  <stop offset="1" stopColor="#fff" stopOpacity="0" />
                </radialGradient>
                <radialGradient id={id('shadow')}>
                  <stop offset="0.55" stopColor="#1a0d04" stopOpacity="0.28" />
                  <stop offset="1" stopColor="#1a0d04" stopOpacity="0" />
                </radialGradient>
                <linearGradient id={id('rod')} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#8c7448" />
                  <stop offset="0.35" stopColor="#e9d6a6" />
                  <stop offset="0.6" stopColor="#cdb27a" />
                  <stop offset="1" stopColor="#7d6438" />
                </linearGradient>
                <radialGradient id={id('dot')} cx="0.4" cy="0.35">
                  <stop offset="0" stopColor="#ffffff" />
                  <stop offset="1" stopColor="#d9d2c4" />
                </radialGradient>
                <linearGradient id={id('beamShade')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
                  <stop offset="0.18" stopColor="#fff" stopOpacity="0.05" />
                  <stop offset="0.7" stopColor="#000" stopOpacity="0.1" />
                  <stop offset="1" stopColor="#000" stopOpacity="0.45" />
                </linearGradient>
                <linearGradient id={id('frameShade')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
                  <stop offset="0.04" stopColor="#fff" stopOpacity="0.04" />
                  <stop offset="0.96" stopColor="#000" stopOpacity="0.08" />
                  <stop offset="1" stopColor="#000" stopOpacity="0.35" />
                </linearGradient>
                <linearGradient id={id('innerTop')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#2a1606" stopOpacity="0.32" />
                  <stop offset="1" stopColor="#2a1606" stopOpacity="0" />
                </linearGradient>
                <linearGradient id={id('innerLeft')} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#2a1606" stopOpacity="0.25" />
                  <stop offset="1" stopColor="#2a1606" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* 枠の内側（机が見える部分）と、枠が落とす影 */}
              <rect x={side} y={rail} width={W - side * 2} height={H - rail * 2} fill="#e3d3b6" />
              <rect x={side} y={rail} width={W - side * 2} height={p * 0.3} fill={`url(#${id('innerTop')})`} />
              <rect x={side} y={earthTop} width={W - side * 2} height={p * 0.25} fill={`url(#${id('innerTop')})`} />
              <rect x={side} y={rail} width={p * 0.25} height={H - rail * 2} fill={`url(#${id('innerLeft')})`} />

              {rodEls}
              <g opacity={beadOpacity}>{beads}</g>

              {/* 梁 */}
              <rect x={side - 1} y={beamY} width={W - side * 2 + 2} height={beamH} fill={`url(#${id('wood')})`} />
              <rect x={side - 1} y={beamY} width={W - side * 2 + 2} height={beamH} fill={`url(#${id('beamShade')})`} />
              <rect x={side} y={beamY + beamH} width={W - side * 2} height={1} fill="rgba(0,0,0,0.35)" />
              {dots}

              {/* 枠 */}
              <path d={framePath} fillRule="evenodd" fill={`url(#${id('wood')})`} />
              <rect x={0} y={rail} width={side} height={H - rail * 2} fill={`url(#${id('woodv')})`} />
              <rect x={W - side} y={rail} width={side} height={H - rail * 2} fill={`url(#${id('woodv')})`} />
              <path d={framePath} fillRule="evenodd" fill={`url(#${id('frameShade')})`} />
              <rect
                x={side - 0.5}
                y={rail - 0.5}
                width={W - side * 2 + 1}
                height={H - rail * 2 + 1}
                fill="none"
                stroke="rgba(0,0,0,0.55)"
                strokeWidth={1.2}
              />
              <path
                d={`M ${r} 1 H ${W - r}`}
                stroke="rgba(255,235,210,0.28)"
                strokeWidth={1}
              />
              {/* 枠の継ぎ目 */}
              {[
                [side, 0, side, rail],
                [W - side, 0, W - side, rail],
                [side, H - rail, side, H],
                [W - side, H - rail, W - side, H],
              ].map(([x1, y1, x2, y2], i) => (
                <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(0,0,0,0.4)" strokeWidth={1} />
              ))}
            </svg>
          </div>
          {showPlaces && (
            <div className="ab-places" style={{ width: W, paddingInline: side }}>
              {Array.from({ length: spec.rods }, (_, col) => {
                const rod = spec.rods - 1 - col
                const exp = rod - spec.unit
                return (
                  <span key={rod} style={{ width: p }} className={exp === 0 ? 'unit' : ''}>
                    {exp >= 0 ? placeName(exp) : ''}
                  </span>
                )
              })}
            </div>
          )}
          {hint && (
            <div className="ab-finger">
              {finger}で {hintArrow}
            </div>
          )}
        </>
      )}
    </div>
  )
}
