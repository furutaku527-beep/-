import { useEffect, useMemo, useRef, useState } from 'react'
import type { Nav } from '../App'
import { Abacus } from '../components/Abacus'
import { Keypad } from '../components/Keypad'
import { useSolveClock } from '../components/useSolveClock'
import { useTapGuard } from '../components/useTapGuard'
import { useViewport } from '../components/useViewport'
import {
  type ImageKind,
  type ImageProblem,
  type LevelState,
  DOWN_AFTER,
  IMAGE_BOARD,
  IMAGE_COUNT,
  IMAGE_KINDS,
  UP_AFTER,
  clampLevel,
  levelCount,
  levelText,
  makeImageProblem,
  stepLevel,
} from '../content/image'
import { type Digits, type Part, beadAction, digitsFromValue, emptyDigits, formatNumber, valueFromDigits } from '../logic/board'
import { type Diagnosis, diagnose, diagnosisLines } from '../logic/mistake'
import { planOf } from '../logic/problems'
import { playBeadChange, playClear, playFanfare, playFlash, playNg, playOk, unlockAudio } from '../sfx'
import { EMPTY_IMAGE, useStore } from '../store'
import { Bar } from './Tools'

const INFO: Record<ImageKind, { icon: string; name: string; desc: string }> = {
  read: {
    icon: '⚡',
    name: '瞬間読み',
    desc: '盤が一瞬だけ見えます。珠を1つずつ数えずに、形のまま数を読もう。',
  },
  calc: {
    icon: '💭',
    name: '消える盤',
    desc: '盤を見たあと、珠が消えます。頭の中の盤で珠を動かして、答えを入力しよう。',
  },
  blind: {
    icon: '🫥',
    name: '透明そろばん',
    desc: '珠がうすい（見えない）そろばんで計算します。今の形を頭の中に描きながら弾こう。',
  },
}

const signed = (v: number) => `${v < 0 ? '−' : '＋'}${formatNumber(Math.abs(v))}`

function termsText(terms: number[]): string {
  return terms.map((t, i) => (i === 0 ? formatNumber(t) : signed(t))).join(' ')
}

export function ImageTraining({ nav }: { nav: Nav }) {
  const image = useStore((s) => s.image)
  const setImageLevel = useStore((s) => s.setImageLevel)
  const [run, setRun] = useState<{ kind: ImageKind; n: number } | null>(null)

  if (run)
    return (
      <ImageRun
        key={run.n}
        kind={run.kind}
        onRetry={() => setRun({ kind: run.kind, n: run.n + 1 })}
        onExit={() => setRun(null)}
      />
    )

  return (
    <div className="screen">
      <Bar nav={nav} title="イメージ練習" sub="そろばんの形を頭の中に描く" />
      <div className="scroll">
        <p className="tip">
          指ではなく「目」でそろばんを覚える練習です。1回{IMAGE_COUNT}問。続けて{UP_AFTER}問正解するとレベルが上がり、続けて{DOWN_AFTER}
          問間違えると1つ戻ります。上から順番に進めるのがおすすめです。
        </p>
        {IMAGE_KINDS.map((k) => {
          const r = image[k] ?? EMPTY_IMAGE
          const level = clampLevel(k, r.level)
          return (
            <div key={k} className="image-card" data-kind={k}>
              <div className="image-name">
                {INFO[k].icon} {INFO[k].name}
              </div>
              <div className="setting-desc">{INFO[k].desc}</div>
              <div className="image-level">
                <button
                  className="btn small"
                  aria-label="レベルを下げる"
                  disabled={level <= 1}
                  onClick={() => setImageLevel(k, level - 1)}
                >
                  −
                </button>
                <div className="image-level-text">
                  <strong>
                    レベル {level}
                    <span className="dim"> / {levelCount(k)}</span>
                  </strong>
                  <div className="setting-desc">{levelText(k, level)}</div>
                </div>
                <button
                  className="btn small"
                  aria-label="レベルを上げる"
                  disabled={level >= levelCount(k)}
                  onClick={() => setImageLevel(k, level + 1)}
                >
                  ＋
                </button>
              </div>
              <button
                className="btn primary"
                onClick={() => {
                  unlockAudio()
                  setRun({ kind: k, n: 1 })
                }}
              >
                スタート
              </button>
              {r.played > 0 && (
                <div className="setting-desc">
                  これまで {r.played}問・正解 {Math.round((r.correct / r.played) * 100)}%
                  {r.best > 0 && `・最高レベル ${r.best}`}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** ready：始まる前の間／board：盤が見えている／ops：足す・引く数が出ている／answer：答える／done：判定 */
type Phase = 'ready' | 'board' | 'ops' | 'answer' | 'done'

interface Row {
  problem: ImageProblem
  given: number
  ok: boolean
}

function ImageRun({ kind, onRetry, onExit }: { kind: ImageKind; onRetry: () => void; onExit: () => void }) {
  const recordImage = useStore((s) => s.recordImage)
  const recordDaily = useStore((s) => s.recordDaily)
  const [state, setState] = useState<LevelState>(() => ({
    level: clampLevel(kind, (useStore.getState().image[kind] ?? EMPTY_IMAGE).level),
    streak: 0,
  }))
  const startLevel = useRef(state.level)
  const [level, setLevel] = useState(state.level) // 今の問題のレベル
  const [problem, setProblem] = useState(() => makeImageProblem(kind, state.level))
  const [rows, setRows] = useState<Row[]>([])
  const [idx, setIdx] = useState(0)

  if (idx >= IMAGE_COUNT)
    return <ImageResult kind={kind} rows={rows} from={startLevel.current} to={state.level} onRetry={onRetry} onExit={onExit} />

  return (
    <div className="screen session">
      <header className="bar">
        <button className="back" onClick={onExit}>
          ✕
        </button>
        <div className="bar-title">
          <div className="bar-sub">{INFO[kind].name}</div>
          <div>レベル {level}</div>
        </div>
        <div className="bar-right">
          {idx + 1}/{IMAGE_COUNT}
        </div>
      </header>
      <div className="progress-dots">
        {Array.from({ length: IMAGE_COUNT }, (_, i) => (
          <span key={i} className={i < rows.length ? (rows[i].ok ? 'ok' : 'ng') : i === idx ? 'cur' : ''} />
        ))}
      </div>
      <ImageQuestion
        key={idx}
        kind={kind}
        problem={problem}
        isLast={idx + 1 >= IMAGE_COUNT}
        onAnswered={(given, ok, helped, ms) => {
          const next = stepLevel(kind, state, ok, helped)
          setState({ level: next.level, streak: next.streak })
          setRows((r) => [...r, { problem, given, ok }])
          recordImage(kind, level, ok, helped, next.level)
          recordDaily(ok, ms)
          return next.change
        }}
        onNext={() => {
          setLevel(state.level)
          setProblem(makeImageProblem(kind, state.level, problem.answer))
          setIdx(idx + 1)
        }}
      />
    </div>
  )
}

function ImageQuestion({
  kind,
  problem,
  isLast,
  onAnswered,
  onNext,
}: {
  kind: ImageKind
  problem: ImageProblem
  isLast: boolean
  /** 判定を記録して、レベルの変化を返す */
  onAnswered: (given: number, ok: boolean, helped: boolean, ms: number) => -1 | 0 | 1
  onNext: () => void
}) {
  const vp = useViewport()
  const places = useStore((s) => s.prefs.placeLabels)
  const blind = kind === 'blind'
  const { terms, answer } = problem

  const [phase, setPhase] = useState<Phase>(blind ? 'answer' : 'ready')
  // ops：何番目の数か／数が見えているか（同じ数が続いても切れ目がわかるように、間に少し消す）
  const [op, setOp] = useState(1)
  const [opOn, setOpOn] = useState(true)
  const [helped, setHelped] = useState(false)
  const [input, setInput] = useState('')
  const [result, setResult] = useState<{ given: number; ok: boolean; change: -1 | 0 | 1; diag: Diagnosis | null } | null>(null)
  // 透明そろばん
  const [digits, setDigits] = useState<Digits>(() => emptyDigits(IMAGE_BOARD.rods))
  const history = useRef<Digits[]>([digits])
  const [touched, setTouched] = useState(false)
  const [peek, setPeek] = useState(false)
  const nexted = useRef(false)

  const { guard, arm } = useTapGuard(400)
  const clock = useSolveClock()

  const first = useMemo(() => digitsFromValue(terms[0], IMAGE_BOARD), [terms])
  const final = useMemo(() => digitsFromValue(answer, IMAGE_BOARD), [answer])

  useEffect(() => {
    if (phase === 'ready') {
      const t = setTimeout(() => {
        playFlash()
        setPhase('board')
      }, 900)
      return () => clearTimeout(t)
    }
    if (phase === 'board') {
      const t = setTimeout(() => {
        if (kind === 'calc') {
          setOp(1)
          setOpOn(false)
          setPhase('ops')
        } else setPhase('answer')
      }, problem.ms)
      return () => clearTimeout(t)
    }
  }, [phase, kind, problem.ms])

  useEffect(() => {
    if (phase !== 'ops') return
    if (!opOn) {
      const t = setTimeout(() => {
        playFlash()
        setOpOn(true)
      }, 350)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => {
      if (op + 1 >= terms.length) setPhase('answer')
      else {
        setOp(op + 1)
        setOpOn(false)
      }
    }, problem.stepMs)
    return () => clearTimeout(t)
  }, [phase, op, opOn, terms.length, problem.stepMs])

  useEffect(() => {
    if (!peek) return
    const t = setTimeout(() => setPeek(false), 1000)
    return () => clearTimeout(t)
  }, [peek])

  const submit = () => {
    if (result) return
    unlockAudio()
    const given = blind ? valueFromDigits(digits, IMAGE_BOARD.unit) : Number(input)
    const ok = given === answer
    const plan = blind && !ok ? planOf({ kind: 'calc', terms }, IMAGE_BOARD) : null
    const change = onAnswered(given, ok, helped, clock())
    setResult({ given, ok, change, diag: plan ? diagnose(plan, history.current, IMAGE_BOARD) : null })
    setPeek(false)
    setPhase('done')
    arm(600)
    ;(ok ? playOk : playNg)()
  }

  const again = () => {
    setHelped(true)
    setInput('')
    setPhase('ready')
  }

  const onTap = (rod: number, part: Part, k: number, dir?: 'up' | 'down') => {
    unlockAudio()
    const nd = beadAction(digits[rod], part, k, dir)
    if (nd === digits[rod]) return
    const next = digits.slice()
    next[rod] = nd
    playBeadChange(digits[rod], nd)
    setDigits(next)
    history.current.push(next)
    setTouched(true)
  }

  // 盤に出す珠：判定のあとは、答えの形を見せて覚える（透明そろばんは自分が弾いた盤）
  const shown = blind ? digits : result ? final : first
  const opacity = result || phase === 'board' || peek ? 1 : blind ? problem.opacity : 0

  let head: React.ReactNode
  if (blind) {
    head = (
      <div className="terms">
        {terms.map((t, i) => (
          <span key={i} className="term">
            {i === 0 ? formatNumber(t) : signed(t)}
          </span>
        ))}
        <span className={`term eq ${result ? `ans ${result.ok ? 'ok' : 'ng'}` : ''}`}>＝{result ? formatNumber(answer) : '？'}</span>
      </div>
    )
  } else if (result) {
    head = <div className="pv-text">{kind === 'calc' ? `${termsText(terms)} ＝ ${formatNumber(answer)}` : formatNumber(answer)}</div>
  } else if (phase === 'ops') {
    head = <div className="image-op">{opOn ? signed(terms[op]) : ''}</div>
  } else {
    const text =
      phase === 'answer' ? (kind === 'calc' ? '答えは？' : 'いくつだった？') : kind === 'calc' ? '盤の形を覚えよう' : '盤をよく見て…'
    head = <div className="pv-text">{text}</div>
  }

  return (
    <div className="pv image-pv">
      <div className="pv-problem">{head}</div>
      <Abacus
        // 見せるたびに作り直す（珠が動くアニメーションで数がわかったり、見える時間が減ったりしないように）
        key={blind ? 'blind' : `${result ? 'final' : 'first'}`}
        digits={shown}
        spec={IMAGE_BOARD}
        onTap={blind && !result && !peek ? onTap : undefined}
        flash={null}
        showPlaces={places}
        beadOpacity={opacity}
        maxRod={vp.landscape ? 84 : blind ? (vp.h < 700 ? 54 : 66) : vp.h < 760 ? 40 : 50}
        maxHeight={vp.landscape ? vp.h - 74 : undefined}
      />
      {result ? (
        <div className={`feedback ${result.ok ? 'ok' : 'ng'}`}>
          <div className="fb-mark">{result.ok ? '⭕ 正解！' : '❌ ざんねん'}</div>
          {!result.ok && (
            <div className="fb-answer">
              <div className="fb-pair">
                <span>
                  あなた：<strong className="given">{formatNumber(result.given)}</strong>
                </span>
                <span>
                  正解：<strong>{formatNumber(answer)}</strong>
                </span>
              </div>
            </div>
          )}
          {result.change !== 0 && (
            <div className="fb-note center image-change">
              {result.change > 0 ? '⬆ 次からレベルアップ！' : '⬇ 次から1つ前のレベルに戻します'}
            </div>
          )}
          {result.ok && helped && <div className="fb-note center">もう一度見て正解。見ないで正解するとレベルアップに近づきます</div>}
          <div className="fb-buttons">
            <button
              className="btn primary"
              onClick={guard(() => {
                if (nexted.current) return
                nexted.current = true
                unlockAudio()
                onNext()
              })}
            >
              {isLast ? '結果を見る' : '次へ'}
            </button>
          </div>
          {result.diag && (
            <div className="fb-diag">
              {diagnosisLines(result.diag).map((l, i) => (
                <div key={i} className={i === 0 ? 'fd-head' : 'fd-line'}>
                  {i === 0 ? `📍 ${l}` : l}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : blind ? (
        <div className="pv-controls">
          <button
            className="btn"
            onClick={guard(() => {
              unlockAudio()
              playClear()
              const empty = emptyDigits(IMAGE_BOARD.rods)
              setDigits(empty)
              history.current = [empty]
            })}
          >
            ご破算
          </button>
          <button
            className="btn"
            disabled={peek}
            onClick={guard(() => {
              setHelped(true)
              setPeek(true)
            })}
          >
            👁️ ちらっと
          </button>
          <button className="btn primary" onClick={guard(submit)} disabled={!touched}>
            答え合わせ
          </button>
        </div>
      ) : (
        <div className="pv-input pv-read">
          <div className="read-head">
            <span>{phase === 'answer' ? '思い出して入力' : ''}</span>
            <button className="btn small" disabled={phase !== 'answer'} onClick={guard(again)}>
              ↻ もう一度見る
            </button>
          </div>
          <Keypad value={input} onChange={guard(setInput)} onSubmit={guard(submit)} disabled={phase !== 'answer'} />
        </div>
      )}
    </div>
  )
}

function ImageResult({
  kind,
  rows,
  from,
  to,
  onRetry,
  onExit,
}: {
  kind: ImageKind
  rows: Row[]
  from: number
  to: number
  onRetry: () => void
  onExit: () => void
}) {
  const score = rows.filter((r) => r.ok).length
  useEffect(() => {
    const t = setTimeout(() => playFanfare(to > from ? 2 : 0), 150)
    return () => clearTimeout(t)
  }, [from, to])
  // 直前の「結果を見る」の連打でボタンが押されないように
  const { guard } = useTapGuard(800)
  return (
    <div className="screen result">
      <div className="result-card">
        <div className="result-mode">イメージ練習</div>
        <div className="result-title">{INFO[kind].name}</div>
        <div className="result-score">
          {score}
          <span>/{rows.length}</span>
        </div>
        <div className="result-msg ok">
          {to > from ? `レベル ${from} → ${to} にアップ！` : to < from ? `レベル ${from} → ${to}。ここで固めてからまた上がろう` : `レベル ${to}`}
        </div>
        <div className="result-tip">次は：{levelText(kind, to)}</div>
      </div>
      <div className="result-list">
        {rows.map((r, i) => (
          <div key={i} className={`result-row ${r.ok ? 'ok' : 'ng'}`}>
            <span className="rr-mark">{r.ok ? '⭕' : '❌'}</span>
            <span className="rr-q">{kind === 'read' ? '盤を読む' : termsText(r.problem.terms)}</span>
            <span className="rr-a">
              {formatNumber(r.problem.answer)}
              {!r.ok && <span className="rr-given">あなた：{formatNumber(r.given)}</span>}
            </span>
          </div>
        ))}
      </div>
      <div className="result-buttons">
        <button
          className="btn big primary"
          onClick={guard(() => {
            unlockAudio()
            onRetry()
          })}
        >
          もう1回（レベル {to} から）
        </button>
        <button className="btn big" onClick={guard(onExit)}>
          もどる
        </button>
      </div>
    </div>
  )
}
