import { useEffect, useLayoutEffect, useRef, useState } from 'react'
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

interface Props {
  digits: Digits
  spec: BoardSpec
  /** 珠をタップしたとき（未指定なら触れない盤） */
  onTap?: (rod: number, part: Part, k: number) => void
  /** 次に動かす珠の案内 */
  hint?: Move | null
  /** 盤全体の色フラッシュ */
  flash?: 'ok' | 'ng' | null
  showPlaces?: boolean
  showValue?: boolean
  /** 1本の桁の最大幅(px) */
  maxRod?: number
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

export function Abacus({ digits, spec, onTap, hint, flash, showPlaces, showValue, maxRod = 62 }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const frame = 10
  const rw = width ? Math.min(maxRod, Math.floor((width - frame * 2) / spec.rods)) : 0
  const bw = Math.round(rw * 0.92)
  const bh = Math.round(Math.min(rw * 0.56, 34))
  const gap = 3
  const heavenH = bh * 2 + gap * 2
  const beamH = Math.max(8, Math.round(bh * 0.32))
  const earthH = bh * 5 + gap * 2
  const innerH = heavenH + beamH + earthH

  // 押した感覚のための一瞬の強調
  const [pressed, setPressed] = useState<string | null>(null)
  useEffect(() => {
    if (!pressed) return
    const t = setTimeout(() => setPressed(null), 140)
    return () => clearTimeout(t)
  }, [pressed])

  // ヒント対象の珠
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

  const tap = (rod: number, part: Part, k: number) => (ev: React.PointerEvent) => {
    if (!onTap) return
    ev.preventDefault()
    setPressed(`${rod}${part}${k}`)
    onTap(rod, part, k)
  }

  const rods = []
  for (let col = 0; col < spec.rods; col++) {
    const rod = spec.rods - 1 - col
    const d = digits[rod] ?? 0
    const h = heavenOf(d)
    const e = earthOf(d)
    const beads = []
    // 5珠
    {
      const key = `${rod}h0`
      const y = h ? heavenH - gap - bh : gap
      beads.push(
        <Bead
          key={key}
          x={(rw - bw) / 2}
          y={y}
          w={bw}
          h={bh}
          hl={hintBeads.has(key)}
          target={hintTarget === key ? hintArrow : ''}
          pressed={pressed === key}
          onDown={tap(rod, 'h', 0)}
        />,
      )
    }
    // 1珠
    for (let k = 0; k < 4; k++) {
      const key = `${rod}e${k}`
      const active = k < e
      const y = heavenH + beamH + gap + (active ? k : k + 1) * bh
      beads.push(
        <Bead
          key={key}
          x={(rw - bw) / 2}
          y={y}
          w={bw}
          h={bh}
          hl={hintBeads.has(key)}
          target={hintTarget === key ? hintArrow : ''}
          pressed={pressed === key}
          onDown={tap(rod, 'e', k)}
        />,
      )
    }
    rods.push(
      <div key={rod} className="ab-rod" style={{ width: rw, height: innerH }}>
        <div className="ab-stick" style={{ left: rw / 2 - 1.5 }} />
        {isDotRod(rod, spec.unit) && (
          <div className="ab-dot" style={{ top: heavenH + beamH / 2 - 3, left: rw / 2 - 3 }} />
        )}
        {beads}
      </div>,
    )
  }

  const finger = hint ? FINGER_NAME[fingerOf(hint)] : ''

  return (
    <div className="ab-wrap" ref={ref}>
      {showValue && (
        <div className="ab-value">{formatNumber(valueFromDigits(digits, spec.unit))}</div>
      )}
      {rw > 0 && (
        <>
          <div
            className={`ab-frame ${flash ? `flash-${flash}` : ''} ${onTap ? 'touchable' : ''}`}
            style={{ padding: frame, width: rw * spec.rods + frame * 2 }}
          >
            <div className="ab-beam" style={{ top: frame + heavenH, height: beamH }} />
            <div className="ab-rods">{rods}</div>
          </div>
          {showPlaces && (
            <div className="ab-places" style={{ width: rw * spec.rods + frame * 2, paddingInline: frame }}>
              {Array.from({ length: spec.rods }, (_, col) => {
                const rod = spec.rods - 1 - col
                const exp = rod - spec.unit
                return (
                  <span key={rod} style={{ width: rw }} className={exp === 0 ? 'unit' : ''}>
                    {exp >= 0 ? placeName(exp) : ''}
                  </span>
                )
              })}
            </div>
          )}
          {hint && <div className="ab-finger">{finger}で {hintArrow}</div>}
        </>
      )}
    </div>
  )
}

interface BeadProps {
  x: number
  y: number
  w: number
  h: number
  hl: boolean
  target: string
  pressed: boolean
  onDown: (ev: React.PointerEvent) => void
}

function Bead({ x, y, w, h, hl, target, pressed, onDown }: BeadProps) {
  return (
    <div
      className={`ab-bead ${hl ? 'hl' : ''} ${target ? 'target' : ''} ${pressed ? 'pressed' : ''}`}
      style={{ left: x, width: w, height: h, transform: `translateY(${y}px)` }}
      onPointerDown={onDown}
    >
      <div className="ab-bead-shape" />
      {target && <span className="ab-arrow">{target}</span>}
    </div>
  )
}
