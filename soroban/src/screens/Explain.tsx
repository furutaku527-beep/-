import { useEffect, useMemo, useState } from 'react'
import { Abacus } from '../components/Abacus'
import { DemoPlayer } from '../components/DemoPlayer'
import { RichText } from '../components/RichText'
import type { Lesson, Slide } from '../content/types'
import { type Digits, type Part, beadAction, digitsFromValue, emptyDigits, formatNumber } from '../logic/board'
import { planCalc } from '../logic/planner'
import { planOf } from '../logic/problems'
import { playBeadChange, playClear, unlockAudio } from '../sfx'
import { useStore } from '../store'
import { useTapGuard } from '../components/useTapGuard'
import type { Nav } from '../App'

export function Explain({ nav, lesson }: { nav: Nav; lesson: Lesson }) {
  const [i, setI] = useState(0)
  const markExplained = useStore((s) => s.markExplained)
  const slide = lesson.slides[i]
  const last = i === lesson.slides.length - 1
  useEffect(() => {
    if (last) markExplained(lesson.id)
  }, [last, lesson.id, markExplained])
  // 最後のスライドでは「次へ」の場所に「お手本つき練習へ」が出るので、連打で進まないようにする
  const { guard, arm } = useTapGuard(300)
  const go = (n: number) => {
    setI(n)
    arm(n === lesson.slides.length - 1 ? 700 : 250)
  }
  return (
    <div className="screen explain">
      <header className="bar">
        <button className="back" onClick={nav.back}>
          ‹
        </button>
        <div className="bar-title">
          <div className="bar-sub">説明　{lesson.no}. {lesson.title}</div>
          <div>{slide.title}</div>
        </div>
        <div className="bar-right">
          {i + 1}/{lesson.slides.length}
        </div>
      </header>
      <div className="scroll">
        <SlideView key={`${lesson.id}-${i}`} slide={slide} lesson={lesson} />
      </div>
      <div className="slide-nav">
        <button className="btn" disabled={i === 0} onClick={guard(() => go(i - 1))}>
          ‹ 前へ
        </button>
        {last ? (
          <button
            className="btn primary"
            onClick={guard(() => nav.replace({ name: 'session', id: lesson.id, mode: 'guided' }))}
          >
            お手本つき練習へ ›
          </button>
        ) : (
          <button className="btn primary" onClick={guard(() => go(i + 1))}>
            次へ ›
          </button>
        )}
      </div>
    </div>
  )
}

function SlideView({ slide, lesson }: { slide: Slide; lesson: Lesson }) {
  const spec = lesson.board
  const places = useStore((s) => s.prefs.placeLabels)
  const demo = useMemo(() => {
    if (!slide.demo) return null
    const p = slide.demo
    if (slide.preset && p.kind === 'calc') {
      return {
        plan: planCalc(p.terms.slice(1), spec, digitsFromValue(p.terms[0], spec)),
        terms: p.terms.map((t, k) => `${k === 0 ? '' : t >= 0 ? '＋' : '−'}${formatNumber(Math.abs(t))}`),
      }
    }
    const plan = planOf(p, spec)
    return plan
      ? {
          plan,
          terms:
            p.kind === 'calc'
              ? p.terms.map((t, k) => `${k === 0 ? '' : t >= 0 ? '＋' : '−'}${formatNumber(Math.abs(t))}`)
              : undefined,
        }
      : null
  }, [slide, spec])

  return (
    <div className="slide">
      <RichText text={slide.body} />
      {slide.table && (
        <table className={`ctable ${slide.compact ? 'compact' : ''}`}>
          <thead>
            <tr>
              {slide.table[0].map((h, k) => (
                <th key={k}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slide.table.slice(1).map((r, k) => (
              <tr key={k}>
                {r.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {demo && <DemoPlayer plan={demo.plan} spec={spec} terms={demo.terms} />}
      {slide.show !== undefined && (
        <Abacus digits={digitsFromValue(slide.show, spec)} spec={spec} showPlaces={places} showValue />
      )}
      {slide.play && <PlayBoard rods={spec.rods} unit={spec.unit} />}
    </div>
  )
}

export function PlayBoard({ rods, unit }: { rods: number; unit: number }) {
  const spec = { rods, unit }
  const [digits, setDigits] = useState<Digits>(emptyDigits(rods))
  const places = useStore((s) => s.prefs.placeLabels)
  const onTap = (rod: number, part: Part, k: number, dir?: 'up' | 'down') => {
    unlockAudio()
    const next = digits.slice()
    next[rod] = beadAction(next[rod], part, k, dir)
    if (next[rod] === digits[rod]) return
    setDigits(next)
    playBeadChange(digits[rod], next[rod])
  }
  return (
    <div className="playboard">
      <Abacus digits={digits} spec={spec} onTap={onTap} showValue showPlaces={places} />
      <button
        className="btn small"
        onClick={() => {
          unlockAudio()
          playClear(digits.reduce((a, d) => a + (d >= 5 ? 1 : 0) + (d % 5), 0))
          setDigits(emptyDigits(rods))
        }}
      >
        ご破算
      </button>
    </div>
  )
}
