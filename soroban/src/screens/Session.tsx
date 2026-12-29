import { useEffect, useMemo, useRef, useState } from 'react'
import { Abacus } from '../components/Abacus'
import { DemoPlayer } from '../components/DemoPlayer'
import { Keypad } from '../components/Keypad'
import { useSolveClock } from '../components/useSolveClock'
import { useTapGuard } from '../components/useTapGuard'
import { useViewport } from '../components/useViewport'
import type { Mode } from '../content/types'
import {
  type BoardSpec,
  type Digits,
  type Move,
  type Part,
  earthOf,
  emptyDigits,
  formatNumber,
  heavenOf,
  sameDigits,
  beadAction,
  valueFromDigits,
} from '../logic/board'
import { type Diagnosis, boardAnswerText, diagnose, diagnosisLines } from '../logic/mistake'
import { type Plan, planStates, techKeysOf } from '../logic/planner'
import {
  type Problem,
  answerText,
  checkBoard,
  expectedDigits,
  numericAnswer,
  planOf,
  problemText,
  usesBoard,
} from '../logic/problems'
import { playBeadChange, playClear, playFail, playFanfare, playMiss, playNg, playOk, playStep, unlockAudio } from '../sfx'
import { useStore } from '../store'

export interface SessionResult {
  score: number
  total: number
  timeMs: number
  stars: number
  passed: boolean
  /** 1問ごとの結果 */
  answers: AnswerInfo[]
}

export interface AnswerInfo {
  ok: boolean
  /** 問題が出てから答えるまでの時間（解説を読む時間や、別のアプリを見ている時間は入らない） */
  ms: number
  /** 💡ヒントを使った */
  hinted: boolean
}

interface Props {
  title: string
  spec: BoardSpec
  mode: Mode
  problems: Problem[]
  /** テストの合格ライン */
  pass?: number
  targetSec?: number
  onRecord?: (r: SessionResult) => void
  /** 1問答えるごと（進み具合の記録用） */
  onProblem?: (ok: boolean) => void
  onRetry: () => void
  onExit: () => void
  onNext?: () => void
  nextLabel?: string
  /** 結果画面に、点数とタイムのかわりに出すもの（フリー練習のスコア） */
  resultExtra?: React.ReactNode
  /** 結果の一覧で、1問ごとに添えるもの（フリー練習の時間と点数） */
  rowNote?: (a: AnswerInfo) => React.ReactNode
  /** ヒントを使う前に確認する文（フリー練習では点数が下がるため） */
  hintConfirm?: string
}

const MODE_LABEL: Record<Mode, string> = {
  guided: 'お手本つき',
  practice: '練習',
  test: '合格テスト',
}

function fmtTime(ms: number): string {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function Session(props: Props) {
  const { spec, mode, problems } = props
  const places = useStore((s) => s.prefs.placeLabels)
  const recordTech = useStore((s) => s.recordTech)
  const recordDaily = useStore((s) => s.recordDaily)

  const [idx, setIdx] = useState(0)
  const [results, setResults] = useState<boolean[]>([])
  const [done, setDone] = useState(false)
  const startRef = useRef(Date.now())
  const [endMs, setEndMs] = useState(0)
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (mode !== 'test' || done) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [mode, done])

  const problem = problems[idx]

  const finish = (res: boolean[]) => {
    const timeMs = Date.now() - startRef.current
    const score = res.filter(Boolean).length
    const total = problems.length
    const passed = mode === 'test' ? score >= (props.pass ?? total) : true
    let stars = 0
    if (mode === 'test' && passed) {
      stars = 1
      if (score === total) stars = 2
      if (score === total && props.targetSec && timeMs <= props.targetSec * 1000) stars = 3
    }
    setEndMs(timeMs)
    setDone(true)
    props.onRecord?.({ score, total, timeMs, stars, passed, answers: answers.current })
  }

  const resultsRef = useRef<boolean[]>([])
  // 間違えた問題の「あなたの答え」
  const givens = useRef<string[]>([])
  const answers = useRef<AnswerInfo[]>([])
  const onAnswered = (given: string, info: AnswerInfo) => {
    if (resultsRef.current.length > idx) return
    const { ok } = info
    answers.current = [...answers.current, info]
    recordDaily(ok, info.ms)
    givens.current[idx] = given
    resultsRef.current = [...resultsRef.current, ok]
    setResults(resultsRef.current)
    props.onProblem?.(ok)
  }

  const next = () => {
    if (done) return
    if (idx + 1 >= problems.length) finish(resultsRef.current)
    else setIdx(idx + 1)
  }

  if (done) {
    const score = results.filter(Boolean).length
    return (
      <ResultView
        {...props}
        score={score}
        total={problems.length}
        timeMs={endMs}
        results={results}
        givens={givens.current}
        answers={answers.current}
      />
    )
  }

  return (
    <div className="screen session">
      <header className="bar">
        <button className="back" onClick={props.onExit}>
          ✕
        </button>
        <div className="bar-title">
          <div className="bar-sub">{MODE_LABEL[mode]}</div>
          <div>{props.title}</div>
        </div>
        <div className="bar-right">
          {idx + 1}/{problems.length}
          {mode === 'test' && <div className="timer">{fmtTime(now - startRef.current)}</div>}
        </div>
      </header>
      <div className="progress-dots">
        {problems.map((_, i) => (
          <span
            key={i}
            className={i < results.length ? (results[i] ? 'ok' : 'ng') : i === idx ? 'cur' : ''}
          />
        ))}
      </div>
      <ProblemView
        key={idx}
        problem={problem}
        spec={spec}
        mode={mode}
        places={places}
        isLast={idx + 1 >= problems.length}
        hintConfirm={props.hintConfirm}
        onAnswered={(ok, plan, given, info) => {
          onAnswered(given, info)
          if (plan && problem.kind === 'calc') recordTech(techKeysOf(plan), ok)
        }}
        onNext={next}
      />
    </div>
  )
}

// ───────────────────────── 1問分 ─────────────────────────

/** 画面の高さに合わせて盤の大きさを決める（テンキーと一緒に収まるように） */
function rodLimit(spec: BoardSpec, board: boolean, h: number): number {
  let max = spec.rods <= 6 ? 66 : 56
  if (!board) max = Math.min(max, h < 760 ? 40 : 50)
  else if (h < 700) max = Math.min(max, 54)
  return max
}

interface PVProps {
  problem: Problem
  spec: BoardSpec
  mode: Mode
  places: boolean
  isLast: boolean
  /** given：あなたの答え（表示用の文字） */
  onAnswered: (ok: boolean, plan: Plan | null, given: string, info: AnswerInfo) => void
  onNext: () => void
  hintConfirm?: string
  /** 模擬検定：正解・不正解をその場で見せずに次へ進む */
  blind?: boolean
  /** そろばんを使わず、数字で答える（実物のそろばんや暗算で解く） */
  keypad?: boolean
  /** 模擬検定：この問題をとばす */
  onSkip?: () => void
  /** 横画面で、上に別の帯（模擬検定のボタンなど）がある分の高さ */
  reserveH?: number
}

export function ProblemView({
  problem,
  spec,
  mode,
  places,
  isLast,
  onAnswered,
  onNext,
  hintConfirm,
  blind,
  keypad,
  onSkip,
  reserveH = 0,
}: PVProps) {
  const board = usesBoard(problem) && !keypad
  const vp = useViewport()
  const liveValue = useStore((s) => s.prefs.liveValue)
  const readBack = useStore((s) => s.prefs.readBack)
  const showsBoard = problem.kind !== 'quiz' && (board || problem.kind === 'read')
  const plan = useMemo(() => planOf(problem, spec), [problem, spec])
  const initial = useMemo<Digits>(
    () => (problem.kind === 'read' ? expectedDigits(problem, spec) : emptyDigits(spec.rods)),
    [problem, spec],
  )
  const guided = mode === 'guided' && board && !!plan
  // 答え合わせの前に、盤の数を自分で読んで入力する（設定）
  const readMode = board && readBack && !guided

  const [digits, setDigits] = useState<Digits>(initial)
  const [input, setInput] = useState('')
  const [feedback, setFeedback] = useState<null | { ok: boolean }>(null)
  const [answered, setAnswered] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [flash, setFlash] = useState<'ok' | 'ng' | null>(null)
  const [hintOn, setHintOn] = useState(false)
  const hinted = useRef(false)
  const [askHint, setAskHint] = useState(false)
  const clock = useSolveClock()
  const [demo, setDemo] = useState(false)
  // お手本をどの手順から見せるか（つまずいたところから見るとき）
  const [demoFrom, setDemoFrom] = useState(0)
  // 珠の動きの記録（盤面の列）。間違えたときに、どこでつまずいたかを調べる
  const history = useRef<Digits[]>([initial])
  // 間違えたときの「あなたの答え」と、つまずいたところ
  const [miss, setMiss] = useState<{ given: string; diag: Diagnosis | null } | null>(null)
  // お手本つきモードの進行
  const [si, setSi] = useState(0)
  const [mi, setMi] = useState(0)
  // 「次へ」の二重実行を防ぐ
  const nexted = useRef(false)
  // 問題が出た直後・答え合わせの直後は、少しの間タップを受け付けない（連打の押しまちがい防止）
  const { guard, arm } = useTapGuard(400)
  // 珠を一度も動かしていないときは答え合わせできない
  const [touched, setTouched] = useState(false)
  // 盤を読んで入力しているところ／その結果
  const [reading, setReading] = useState(false)
  const [readInput, setReadInput] = useState('')
  const [readResult, setReadResult] = useState<null | { input: number; board: number; ok: boolean }>(null)
  // 入力欄が画面の外に出る小さい画面では、テンキーが見えるところまで動かす
  const readRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (reading) readRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [reading])
  const goNext = () => {
    if (nexted.current) return
    nexted.current = true
    onNext()
  }

  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(null), 450)
    return () => clearTimeout(t)
  }, [flash])

  const steps = plan?.steps ?? []
  const step = guided ? steps[si] : undefined
  const gMove = step?.moves[mi]

  // 最初の答え（テストの採点はこれで決まる）
  const [firstOk, setFirstOk] = useState<boolean | null>(null)
  const givenText = () =>
    board ? boardAnswerText(problem, spec, digits) : input === '' ? '（空欄）' : formatNumber(Number(input))
  /** given：表示する「あなたの答え」／boardOk：盤の計算は合っている（読み間違いだけ） */
  const answer = (ok: boolean, opts: { given?: string; boardOk?: boolean } = {}) => {
    const given = ok ? answerText(problem, spec) : (opts.given ?? givenText())
    const diag = board && plan && !opts.boardOk ? diagnose(plan, history.current, spec) : null
    setMiss(ok ? null : { given, diag })
    if (!answered) {
      setAnswered(true)
      setFirstOk(ok)
      onAnswered(ok, plan, given, { ok, ms: clock(), hinted: hinted.current })
    }
    setFeedback({ ok })
    arm(600)
    setFlash(ok ? 'ok' : 'ng')
    ;(ok ? playOk : playNg)()
  }

  // お手本つき：次のステップへ
  const advanceGuided = (nextSi: number, nextMi: number) => {
    let s = nextSi
    let m = nextMi
    if (s < steps.length && m >= steps[s].moves.length && steps[s].moves.length > 0) {
      s += 1
      m = 0
    }
    setSi(s)
    setMi(m)
    if (s >= steps.length) answer(true)
    else if (s !== si) playStep()
  }

  const onTap = (rod: number, part: Part, k: number, dir?: 'up' | 'down') => {
    unlockAudio()
    if (feedback) return
    const cur = digits[rod]
    const nd = beadAction(cur, part, k, dir)
    if (nd === cur) return
    if (guided) {
      if (!gMove) return
      const curVal = part === 'h' ? heavenOf(cur) : earthOf(cur)
      const newVal = part === 'h' ? heavenOf(nd) : earthOf(nd)
      if (rod === gMove.rod && part === gMove.part) {
        const towards =
          (gMove.to > curVal && newVal > curVal && newVal <= gMove.to) ||
          (gMove.to < curVal && newVal < curVal && newVal >= gMove.to)
        if (towards) {
          const nextDigits = digits.slice()
          nextDigits[rod] = nd
          setDigits(nextDigits)
          history.current.push(nextDigits)
          setTouched(true)
          setMessage(null)
          playBeadChange(cur, nd)
          if (newVal === gMove.to) advanceGuided(si, mi + 1)
          return
        }
      }
      setMessage('そこじゃないよ！ 光っている珠を動かそう')
      setFlash('ng')
      playMiss()
      return
    }
    const nextDigits = digits.slice()
    nextDigits[rod] = nd
    setDigits(nextDigits)
    history.current.push(nextDigits)
    setTouched(true)
    playBeadChange(cur, nd)
  }

  // 練習モードのヒント（今の盤面からお手本の続きを探す）
  const hint = useMemo((): { move: Move | null; text: string } | null => {
    if (!hintOn || !plan || feedback) return null
    const states = planStates(plan)
    const j = states.findIndex((s) => sameDigits(s.digits, digits))
    if (j === states.length - 1) return { move: null, text: '盤面は正解の形になっています。「答え合わせ」を押そう！' }
    if (j < 0)
      return {
        move: null,
        text: '途中の珠がお手本とずれています。「ご破算」してやり直すか、「お手本」を見よう',
      }
    const st = states[j]
    const s = plan.steps[st.step]
    return { move: s.moves[st.move], text: `${s.head}\n${s.caption}` }
  }, [hintOn, plan, digits, feedback])

  const check = () => {
    unlockAudio()
    setAskHint(false)
    if (readMode) {
      // まず盤を読んで入力してもらう
      setReading(true)
      setReadInput('')
      setHintOn(false)
      arm(300)
      playStep()
      return
    }
    const ok = board ? checkBoard(problem, spec, digits) : Number(input) === numericAnswer(problem)
    finish(ok)
  }

  const finish = (ok: boolean, opts: { given?: string; boardOk?: boolean } = {}) => {
    if (blind) {
      if (!answered) {
        setAnswered(true)
        onAnswered(ok, plan, ok ? answerText(problem, spec) : (opts.given ?? givenText()), {
          ok,
          ms: clock(),
          hinted: hinted.current,
        })
      }
      playStep()
      goNext()
      return
    }
    answer(ok, opts)
  }

  // 盤を読んで入力した数で答え合わせ（盤の計算と読みの両方が合っていれば正解）
  const submitRead = () => {
    unlockAudio()
    const boardOk = checkBoard(problem, spec, digits)
    const value = valueFromDigits(digits, spec.unit) // わり算は商（一の位から左）
    const typed = Number(readInput)
    const readOk = typed === value
    setReading(false)
    setReadResult({ input: typed, board: value, ok: readOk })
    finish(boardOk && readOk, {
      boardOk,
      // 盤は合っていて読み間違えたときは、入力した数を「あなたの答え」にする
      given: boardOk ? formatNumber(typed) : undefined,
    })
  }

  const retry = () => {
    setReading(false)
    setReadInput('')
    setReadResult(null)
    setDigits(initial)
    history.current = [initial]
    setMiss(null)
    setTouched(false)
    setInput('')
    setFeedback(null)
    setHintOn(false)
    setMessage(null)
    setSi(0)
    setMi(0)
  }

  // 表示する案内の珠
  let shownHint: Move | null = null
  if (guided && gMove && !feedback) {
    const cur = digits[gMove.rod]
    shownHint = { ...gMove, from: gMove.part === 'h' ? heavenOf(cur) : earthOf(cur) }
  } else if (hint?.move) {
    const cur = digits[hint.move.rod]
    shownHint = { ...hint.move, from: hint.move.part === 'h' ? heavenOf(cur) : earthOf(cur) }
  }

  const termIdx = guided ? step?.term : undefined
  const showGuide = !feedback && ((guided && !!step) || !!hint || !!message)

  return (
    <div className={`pv ${showsBoard ? '' : 'no-board'}`}>
      <div className="pv-problem">
        {problem.kind === 'calc' && keypad ? (
          // 数字で答えるときは検定の用紙のようにたて書き
          <div className="terms vertical">
            {problem.terms.map((t, i) => (
              <div key={i} className="vrow">
                <span className="vno">{i + 1}</span>
                <span className="vsign">{t < 0 ? '−' : ''}</span>
                <span className="vnum">{formatNumber(Math.abs(t))}</span>
              </div>
            ))}
          </div>
        ) : problem.kind === 'calc' ? (
          <div className={`terms ${problem.terms.length >= 8 ? 'many' : ''}`}>
            {problem.terms.map((t, i) => (
              <span key={i} className={`term ${termIdx === i ? 'cur' : ''}`}>
                {i === 0 ? '' : t >= 0 ? '＋' : '−'}
                {formatNumber(Math.abs(t))}
              </span>
            ))}
            <span className={`term eq ${feedback ? `ans ${feedback.ok ? 'ok' : 'ng'}` : ''}`}>
              ＝{feedback ? answerText(problem, spec) : '？'}
            </span>
          </div>
        ) : (
          <div className="pv-text">
            {problemText(problem)}
            {(problem.kind === 'mul' || problem.kind === 'div') && (
              <span className={`eq ${feedback ? `ans ${feedback.ok ? 'ok' : 'ng'}` : ''}`}>
                ＝ {feedback ? answerText(problem, spec) : '？'}
              </span>
            )}
          </div>
        )}
        {problem.kind === 'quiz' && mode === 'guided' && problem.note && (
          <div className="pv-note">ヒント：{problem.note}</div>
        )}
      </div>

      {showsBoard && (
        <Abacus
          digits={digits}
          spec={spec}
          onTap={board && !feedback && !reading ? onTap : undefined}
          hint={shownHint}
          flash={flash}
          showPlaces={places}
          // 珠を動かすたびに盤の数を出す（形と数を結びつける）。読む問題・わり算・模擬検定では出さない
          // 盤を読んで入力する設定のときは、読む練習なので出さない
          showValue={board && liveValue && !readMode && !blind && problem.kind !== 'read' && problem.kind !== 'div'}
          live
          // 入力するときはテンキーが収まるように少し小さく
          maxRod={vp.landscape ? 84 : rodLimit(spec, board && !reading, vp.h)}
          maxHeight={vp.landscape ? vp.h - 74 - reserveH : undefined}
        />
      )}

      {/* 操作ボタン・判定はそろばんのすぐ下に */}
      {feedback ? (
        <div className={`feedback ${feedback.ok ? 'ok' : 'ng'}`}>
          <div className="fb-mark">{feedback.ok ? '⭕ 正解！' : '❌ ざんねん'}</div>
          {mode === 'test' && firstOk === false && (
            <div className="fb-note center">
              {feedback.ok
                ? '解き直しで正解！（テストの採点は×のままです）'
                : '「もう一度」で同じ問題を解き直せます（テストの採点は×のまま）'}
            </div>
          )}
          {readResult && !readResult.ok && (
            <div className="fb-read ng">
              📖 盤の読み間違い：入力 <strong>{formatNumber(readResult.input)}</strong> → 盤は{' '}
              <strong>{formatNumber(readResult.board)}</strong>
              {miss && !miss.diag && <div className="fb-note">そろばんの計算は合っています。盤をよく見て読もう</div>}
            </div>
          )}
          {readResult?.ok && <div className="fb-read ok">📖 盤の読み：⭕ {formatNumber(readResult.board)}</div>}
          {!feedback.ok && (
            <div className="fb-answer">
              <div className="fb-pair">
                <span>
                  あなた：<strong className="given">{miss?.given ?? '—'}</strong>
                </span>
                <span>
                  正解：<strong>{answerText(problem, spec)}</strong>
                </span>
              </div>
              {problem.kind === 'quiz' && problem.note && <div className="fb-note">{problem.note}</div>}
            </div>
          )}
          <div className="fb-buttons">
            {!feedback.ok && plan && miss?.diag && miss.diag.kind !== 'after' && miss.diag.stepIndex > 0 && (
              <button
                className="btn"
                onClick={guard(() => {
                  setDemoFrom(miss.diag?.stepIndex ?? 0)
                  setDemo(true)
                })}
              >
                ここからお手本
              </button>
            )}
            {!feedback.ok && plan && (
              <button
                className="btn"
                onClick={guard(() => {
                  setDemoFrom(0)
                  setDemo(true)
                })}
              >
                お手本を見る
              </button>
            )}
            {!feedback.ok && (
              <button className="btn" onClick={guard(retry)}>
                もう一度
              </button>
            )}
            {feedback.ok && guided && plan && (
              <button
                className="btn"
                onClick={guard(() => {
                  setDemoFrom(0)
                  setDemo(true)
                })}
              >
                お手本をもう一度
              </button>
            )}
            <button className="btn primary" onClick={guard(goNext)}>
              {isLast ? '結果を見る' : '次へ'}
            </button>
          </div>
          {/* つまずいたところ（ボタンはそろばんの近くに置きたいので、説明はその下） */}
          {!feedback.ok && miss?.diag && (
            <div className="fb-diag">
              {diagnosisLines(miss.diag).map((l, i) => (
                <div key={i} className={i === 0 ? 'fd-head' : 'fd-line'}>
                  {i === 0 ? `📍 ${l}` : l}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : board && reading ? (
        <div className="pv-input pv-read" ref={readRef}>
          <div className="read-head">
            <span>
              {problem.kind === 'div' ? '盤の商を読んで入力しよう' : '盤の数を読んで入力しよう'}
            </span>
            <button className="btn small" onClick={guard(() => setReading(false))}>
              ← 盤に戻る
            </button>
          </div>
          <Keypad
            value={readInput}
            onChange={guard(setReadInput)}
            onSubmit={guard(submitRead)}
            placeholder={problem.kind === 'div' ? '盤の商を入力' : '盤の数を入力'}
          />
        </div>
      ) : board ? (
        !guided && (
          <div className="pv-controls">
            <button
              className="btn"
              onClick={guard(() => {
                unlockAudio()
                playClear(digits.reduce((a, d) => a + (d >= 5 ? 1 : 0) + (d % 5), 0))
                setDigits(initial)
                history.current = [initial]
              })}
            >
              ご破算
            </button>
            {mode === 'practice' && plan && (
              <button
                className={`btn ${hintOn ? 'on' : ''}`}
                onClick={guard(() => {
                  // 点数に関わるときは、押しまちがいを防ぐために一度確認する
                  if (hintConfirm && !hinted.current && !answered) {
                    setAskHint((a) => !a)
                    return
                  }
                  hinted.current = true
                  setHintOn((h) => !h)
                })}
              >
                💡 ヒント
              </button>
            )}
            {onSkip && (
              <button className="btn" onClick={guard(onSkip)}>
                とばす
              </button>
            )}
            <button className="btn primary" onClick={guard(check)} disabled={!touched}>
              {blind ? '解答する' : '答え合わせ'}
            </button>
          </div>
        )
      ) : (
        <div className="pv-input">
          {onSkip && (
            <div className="pv-skip">
              <button className="btn small" onClick={guard(onSkip)}>
                とばす →
              </button>
            </div>
          )}
          <Keypad value={input} onChange={guard(setInput)} onSubmit={guard(check)} />
        </div>
      )}

      {askHint && !feedback && !reading && (
        <div className="pv-guide">
          <div className="guide-box hint">
            <div className="guide-line">{hintConfirm}</div>
            <div className="hint-ask">
              <button className="btn small" onClick={guard(() => setAskHint(false))}>
                使わない
              </button>
              <button
                className="btn small primary"
                onClick={guard(() => {
                  hinted.current = true
                  setAskHint(false)
                  setHintOn(true)
                })}
              >
                ヒントを見る
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 説明・メッセージ */}
      {showGuide && (
        <div className="pv-guide">
          {guided && step && !feedback && (
            <div className="guide-box">
              <div className="guide-head">{step.head}</div>
              {step.caption.split('\n').map((l, i) => (
                <div key={i} className="guide-line">
                  {l}
                </div>
              ))}
              {step.moves.length === 0 && (
                <button className="btn primary small" onClick={guard(() => advanceGuided(si + 1, 0))}>
                  わかった
                </button>
              )}
            </div>
          )}
          {hint && !feedback && (
            <div className="guide-box hint">
              {hint.text.split('\n').map((l, i) => (
                <div key={i} className={i === 0 ? 'guide-head' : 'guide-line'}>
                  {l}
                </div>
              ))}
            </div>
          )}
          {message && !feedback && <div className="pv-msg">{message}</div>}
        </div>
      )}

      {demo && plan && (
        <div className="modal" onClick={() => setDemo(false)}>
          <div className="modal-body" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">
              お手本：{problemText(problem)}
              <button className="modal-close" onClick={() => setDemo(false)}>
                ✕
              </button>
            </div>
            <DemoPlayer
              plan={plan}
              spec={spec}
              autoPlay
              startStep={demoFrom}
              terms={
                problem.kind === 'calc'
                  ? problem.terms.map((t, i) => `${i === 0 ? '' : t >= 0 ? '＋' : '−'}${formatNumber(Math.abs(t))}`)
                  : undefined
              }
            />
          </div>
        </div>
      )}
    </div>
  )
}

// ───────────────────────── 結果 ─────────────────────────

function ResultView(
  props: Props & { score: number; total: number; timeMs: number; results: boolean[]; givens: string[]; answers: AnswerInfo[] },
) {
  const { mode, score, total, timeMs, results, givens, answers, problems, spec } = props
  const pass = props.pass ?? total
  const passed = mode === 'test' ? score >= pass : true
  let stars = 0
  if (mode === 'test' && passed) {
    stars = 1
    if (score === total) stars = 2
    if (score === total && props.targetSec && timeMs <= props.targetSec * 1000) stars = 3
  }
  useEffect(() => {
    const t = setTimeout(() => {
      if (mode === 'test' && !passed) playFail()
      else playFanfare(stars)
    }, 150)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // 直前の「結果を見る」の連打でボタンが押されないように
  const { guard } = useTapGuard(800)
  return (
    <div className="screen result">
      <div className="result-card">
        <div className="result-mode">{MODE_LABEL[mode]}</div>
        <div className="result-title">{props.title}</div>
        <div className="result-score">
          {score}
          <span>/{total}</span>
        </div>
        {props.resultExtra ?? <div className="result-time">タイム {fmtTime(timeMs)}</div>}
        {mode === 'test' && (
          <>
            <div className="result-stars">
              {[1, 2, 3].map((i) => (
                <span key={i} className={i <= stars ? 'on' : ''}>
                  ★
                </span>
              ))}
            </div>
            <div className={`result-msg ${passed ? 'ok' : 'ng'}`}>
              {passed
                ? '🎉 合格！次のレッスンに進めます'
                : score >= pass - 2
                  ? `あと少し！合格は${pass}問以上です`
                  : `合格は${pass}問以上。練習でもう少し慣れてから再挑戦しよう`}
            </div>
            <div className="result-tip">
              {passed ? '' : '合格しなくても次のレッスンに進めます。あとでいつでも再挑戦できます'}
            </div>
            {passed && stars < 3 && (
              <div className="result-tip">
                {stars < 2
                  ? '全問正解で★2つ'
                  : `目標タイム ${fmtTime((props.targetSec ?? 0) * 1000)} 以内で★3つ`}
              </div>
            )}
            {!passed && <div className="result-tip">間違えた問題は「練習」の💡ヒントやお手本で確認しよう</div>}
          </>
        )}
        {mode !== 'test' && !props.resultExtra && (
          <div className="result-msg ok">
            {score === total ? 'パーフェクト！' : score >= total * 0.7 ? 'いい調子！' : 'くり返すほど上手くなるよ'}
          </div>
        )}
      </div>
      <div className="result-list">
        {problems.map((p, i) => (
          <div key={i} className={`result-row ${results[i] ? 'ok' : 'ng'}`}>
            <span className="rr-mark">{results[i] ? '⭕' : '❌'}</span>
            <span className="rr-q">{p.kind === 'read' ? '読む問題' : problemText(p)}</span>
            <span className="rr-a">
              {answerText(p, spec)}
              {!results[i] && givens[i] && <span className="rr-given">あなた：{givens[i]}</span>}
            </span>
            {props.rowNote && answers[i] && <span className="rr-note">{props.rowNote(answers[i])}</span>}
          </div>
        ))}
      </div>
      <div className="result-buttons">
        {props.onNext && (
          <button className={`btn big ${mode !== 'test' || passed ? 'primary' : ''}`} onClick={guard(props.onNext)}>
            {props.nextLabel ?? '次へ進む'}
          </button>
        )}
        <button className={`btn big ${props.resultExtra ? 'primary' : ''}`} onClick={guard(props.onRetry)}>
          もう一度
        </button>
        <button className="btn big" onClick={guard(props.onExit)}>
          もどる
        </button>
      </div>
    </div>
  )
}
