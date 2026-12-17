import { useEffect, useMemo, useState } from 'react'
import { type BoardSpec, type Digits, type Move, applyMove, earthOf, heavenOf } from '../logic/board'
import type { Plan } from '../logic/planner'
import { playBeadChange } from '../sfx'
import { useStore } from '../store'
import { useViewport } from './useViewport'
import { Abacus } from './Abacus'

interface Frame {
  step: number
  move: Move | null
  last: boolean
}

interface Props {
  plan: Plan
  spec: BoardSpec
  /** 見取り算の各口（表示用） */
  terms?: string[]
  autoPlay?: boolean
  onDone?: () => void
  /** この手順から見せる（間違えたところからのお手本） */
  startStep?: number
}

/** お手本の自動再生（光る珠 → 動く、をステップごとに説明つきで見せる） */
export function DemoPlayer({ plan, spec, terms, autoPlay, onDone, startStep = 0 }: Props) {
  const vp = useViewport()
  const places = useStore((s) => s.prefs.placeLabels)
  const frames = useMemo<Frame[]>(() => {
    const out: Frame[] = []
    plan.steps.forEach((s, si) => {
      if (!s.moves.length) out.push({ step: si, move: null, last: true })
      else s.moves.forEach((m, mi) => out.push({ step: si, move: m, last: mi === s.moves.length - 1 }))
    })
    return out
  }, [plan])

  // 途中から見るときの、最初のコマとそのときの盤面
  const start = useMemo(() => {
    let k = frames.findIndex((f) => f.step >= startStep)
    if (k < 0) k = 0
    let d = plan.start
    for (const f of frames.slice(0, k)) if (f.move) d = applyMove(d, f.move)
    return { frame: k, digits: d }
  }, [frames, plan, startStep])

  const [digits, setDigits] = useState<Digits>(start.digits)
  const [i, setI] = useState(start.frame)
  const [stage, setStage] = useState<'hint' | 'done'>('hint')
  const [playing, setPlaying] = useState(!!autoPlay)

  const reset = (from: { frame: number; digits: Digits } = { frame: 0, digits: plan.start }) => {
    setDigits(from.digits)
    setI(from.frame)
    setStage('hint')
  }

  useEffect(() => {
    setDigits(start.digits)
    setI(start.frame)
    setStage('hint')
    setPlaying(!!autoPlay)
  }, [start, autoPlay])

  const finished = i >= frames.length
  const frame = frames[Math.min(i, frames.length - 1)]

  const advance = () => {
    if (finished) return
    const f = frames[i]
    if (f.move) {
      const m = f.move
      const before = digits[m.rod]
      const after = applyMove(digits, m)
      setDigits(after)
      playBeadChange(before, after[m.rod])
    }
    setStage('done')
  }

  useEffect(() => {
    if (!playing) return
    if (finished) {
      setPlaying(false)
      onDone?.()
      return
    }
    const f = frames[i]
    let t: ReturnType<typeof setTimeout>
    if (stage === 'hint') {
      t = setTimeout(advance, f.move ? 650 : 2200)
    } else {
      t = setTimeout(
        () => {
          setI((x) => x + 1)
          setStage('hint')
        },
        f.last ? 900 : 350,
      )
    }
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, i, stage, finished])

  /** 1ステップ（説明1つ分）まとめて進める */
  const stepOnce = () => {
    setPlaying(false)
    if (finished) return
    let d = digits
    let k = i
    const s = frames[k].step
    const before = digits.slice()
    while (k < frames.length && frames[k].step === s) {
      const m = frames[k].move
      if (m) d = applyMove(d, m)
      k++
    }
    const changed = d.findIndex((x, r) => x !== before[r])
    if (changed >= 0) playBeadChange(before[changed], d[changed])
    setDigits(d)
    setI(k)
    setStage('hint')
  }

  const step = plan.steps[frame?.step ?? 0]
  let hint: Move | null = null
  if (!finished && stage === 'hint' && frame?.move) {
    const cur = digits[frame.move.rod]
    hint = { ...frame.move, from: frame.move.part === 'h' ? heavenOf(cur) : earthOf(cur) }
  }

  return (
    <div className="demo">
      {terms && (
        <div className="demo-terms">
          {terms.map((t, k) => (
            <span key={k} className={!finished && step?.term === k ? 'cur' : ''}>
              {t}
            </span>
          ))}
        </div>
      )}
      <Abacus
        digits={digits}
        spec={spec}
        hint={hint}
        showPlaces={places}
        showValue
        maxHeight={vp.landscape ? vp.h - (terms ? 150 : 120) : undefined}
        maxRod={vp.landscape ? 80 : undefined}
      />
      <div className="demo-caption">
        {finished ? (
          <div className="demo-head">おしまい！</div>
        ) : (
          step && (
            <>
              <div className="demo-head">{step.head}</div>
              {step.caption.split('\n').map((l, k) => (
                <div key={k} className="demo-line">
                  {l}
                </div>
              ))}
            </>
          )
        )}
      </div>
      <div className="demo-controls">
        <button className="btn small" onClick={() => reset()}>
          ⟲ 最初
        </button>
        {finished ? (
          <button
            className="btn small primary"
            onClick={() => {
              reset(start)
              setPlaying(true)
            }}
          >
            ▶ もう一度
          </button>
        ) : (
          <button className="btn small primary" onClick={() => setPlaying((p) => !p)}>
            {playing ? '⏸ 止める' : '▶ 再生'}
          </button>
        )}
        <button className="btn small" onClick={stepOnce} disabled={finished}>
          ⏭ 進む
        </button>
      </div>
    </div>
  )
}
