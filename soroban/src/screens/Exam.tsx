import { useEffect, useMemo, useRef, useState } from 'react'
import type { Nav } from '../App'
import {
  type ExamItem,
  type GradeDef,
  SECTION_NAME,
  type SectionKind,
  makeExam,
  passedGrade,
} from '../content/kentei'
import { answerText, problemText } from '../logic/problems'
import { playFail, playFanfare, unlockAudio } from '../sfx'
import { examOf, prereqStatus, useStore } from '../store'
import { useTapGuard } from '../components/useTapGuard'
import { type AnswerInfo, ProblemView } from './Session'

function fmtTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** 級の順位（小さいほど上の級） */
function rankOf(name: string): number {
  const n = parseInt(name, 10)
  return Number.isFinite(n) ? n : 99
}

type Input = 'board' | 'keypad'

interface Options {
  input: Input
  timed: boolean
}

export function Exam({ nav, grade }: { nav: Nav; grade: GradeDef }) {
  const [phase, setPhase] = useState<'setup' | 'run'>('setup')
  const [opts, setOpts] = useState<Options>({ input: 'board', timed: true })
  const [run, setRun] = useState(0)
  if (phase === 'setup') {
    return (
      <ExamSetup
        nav={nav}
        grade={grade}
        opts={opts}
        setOpts={setOpts}
        onStart={() => {
          unlockAudio()
          setRun((r) => r + 1)
          setPhase('run')
        }}
      />
    )
  }
  return (
    <ExamRun
      key={run}
      grade={grade}
      opts={opts}
      onExit={() => setPhase('setup')}
      onRetry={() => setRun((r) => r + 1)}
    />
  )
}

// ───────────────────────── 説明と設定 ─────────────────────────

function ExamSetup({
  nav,
  grade,
  opts,
  setOpts,
  onStart,
}: {
  nav: Nav
  grade: GradeDef
  opts: Options
  setOpts: (o: Options) => void
  onStart: () => void
}) {
  const progress = useStore((s) => s.progress)
  const rec = examOf(
    useStore((s) => s.exams),
    grade.key,
  )
  const prep = prereqStatus(grade.prereq, progress)
  const rows: [string, string, string][] = [
    ['見取算', `${grade.mitori.count}題`, grade.mitori.chars ? `${grade.mitori.terms}口${grade.mitori.chars}字` : `2けた${grade.mitori.terms}口`],
    ['かけ算', `${grade.mul.count}題`, grade.mul.label],
  ]
  if (grade.div) rows.push(['わり算', `${grade.div.count}題`, grade.div.label])
  return (
    <div className="screen">
      <header className="bar">
        <button className="back" onClick={nav.back}>
          ‹
        </button>
        <div className="bar-title">
          <div className="bar-sub">珠算検定 対策</div>
          <div>{grade.name} 模擬検定</div>
        </div>
        <div className="bar-right" />
      </header>
      <div className="scroll">
        <div className="exam-card">
          <table className="exam-table">
            <tbody>
              {rows.map(([a, b, c]) => (
                <tr key={a}>
                  <th>{a}</th>
                  <td className="nowrap">{b}</td>
                  <td>{c}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="exam-rule">
            制限時間 <strong>{grade.timeSec / 60}分</strong>　・　{grade.total}点満点
            <br />
            {grade.passes.map((p) => `${p.name}：${p.score}点以上`).join('　')}
            <br />
            <span className="dim">配点：見取算 各10点、かけ算・わり算 各5点。答え合わせは最後にまとめて。</span>
          </div>
        </div>

        <div className={`exam-prep ${prep.pct >= 100 ? 'ok' : ''}`}>
          <div className="lp-head">
            <span>この級の準備レッスン</span>
            <strong>{prep.pct}%</strong>
          </div>
          <div className="step-bar">
            <span style={{ width: `${prep.pct}%` }} />
          </div>
          <div className="dim small">
            コースA〜Cの {prep.total} レッスン中 {prep.done} レッスン完了
          </div>
          {prep.next && (
            <button className="btn small" onClick={() => nav.push({ name: 'lesson', id: prep.next!.id })}>
              次にやるレッスン：コース{prep.next.course}-{prep.next.no} {prep.next.title}
            </button>
          )}
        </div>

        <div className="choice">
          <div className="choice-label">答えの入れ方</div>
          <div className="choice-opts">
            <button className={`chip ${opts.input === 'board' ? 'on' : ''}`} onClick={() => setOpts({ ...opts, input: 'board' })}>
              アプリのそろばん
            </button>
            <button className={`chip ${opts.input === 'keypad' ? 'on' : ''}`} onClick={() => setOpts({ ...opts, input: 'keypad' })}>
              数字で入力
            </button>
          </div>
          <div className="dim small">
            {opts.input === 'board'
              ? '盤に置いた答えで採点します。'
              : '実物のそろばんや紙で解いて、答えを数字で入れます（本番に近い形）。'}
          </div>
        </div>
        <div className="choice">
          <div className="choice-label">時間</div>
          <div className="choice-opts">
            <button className={`chip ${opts.timed ? 'on' : ''}`} onClick={() => setOpts({ ...opts, timed: true })}>
              本番どおり {grade.timeSec / 60}分
            </button>
            <button className={`chip ${!opts.timed ? 'on' : ''}`} onClick={() => setOpts({ ...opts, timed: false })}>
              時間無制限
            </button>
          </div>
          <div className="dim small">合格の記録は「本番どおり」で解いたときだけ残ります。</div>
        </div>

        {rec.attempts > 0 && (
          <div className="exam-best">
            {rec.passed ? <div className="exam-passed">🎉 {rec.passed} 合格ライン達成</div> : null}
            <div>
              本番どおりの最高点：<strong>{rec.bestScore}</strong> / {grade.total}点
              {rec.bestTimeMs !== null && rec.bestScore > 0 ? `（${fmtTime(rec.bestTimeMs)}）` : ''}
            </div>
            <div className="dim small">
              最近：{rec.recent.map((r) => `${r.score}${r.timed ? '' : '*'}`).join('、')}点
              {rec.recent.some((r) => !r.timed) ? '（*は時間無制限）' : ''}
            </div>
          </div>
        )}

        <button className="btn big primary" onClick={onStart}>
          はじめる
        </button>
        <div className="tip">
          本番は紙の問題を実物のそろばんで解きます。アプリのそろばんは実物より時間がかかるので、時間内に終わらなくても大丈夫。まずは「時間無制限」で正確に解けるかを確かめ、慣れてきたら本番どおりの時間で挑戦しよう。
          <br />
          ※ 出題の形は日本珠算連盟の公開情報をもとにした目安です。受験前に最新の要項も確認してください。
        </div>
      </div>
    </div>
  )
}

// ───────────────────────── 試験 ─────────────────────────

/** null：まだ／'skip'：とばした／true・false：解答済み */
type Answer = null | 'skip' | boolean

function ExamRun({
  grade,
  opts,
  onExit,
  onRetry,
}: {
  grade: GradeDef
  opts: Options
  onExit: () => void
  onRetry: () => void
}) {
  const items = useMemo(() => makeExam(grade), [grade])
  const places = useStore((s) => s.prefs.placeLabels)
  const recordExam = useStore((s) => s.recordExam)
  const recordDaily = useStore((s) => s.recordDaily)
  const [idx, setIdx] = useState(0)
  const [answers, setAnswers] = useState<Answer[]>(() => items.map(() => null))
  const answersRef = useRef(answers)
  const spent = useRef<number[]>(items.map(() => 0))
  const shownAt = useRef(Date.now())
  const startRef = useRef(Date.now())
  const [now, setNow] = useState(Date.now())
  const [done, setDone] = useState<null | { timeMs: number; timeUp: boolean }>(null)
  const [showList, setShowList] = useState(false)

  const limitMs = grade.timeSec * 1000
  const elapsed = now - startRef.current

  const finish = (timeUp: boolean) => {
    if (done) return
    const timeMs = Math.min(Date.now() - startRef.current, opts.timed ? limitMs : Infinity)
    spent.current[idx] += Date.now() - shownAt.current
    const score = items.reduce((a, it, i) => a + (answersRef.current[i] === true ? it.points : 0), 0)
    const name = passedGrade(grade, score)
    recordExam(grade.key, score, timeMs, opts.timed, name, rankOf)
    setDone({ timeMs, timeUp })
  }

  useEffect(() => {
    if (done) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [done])

  useEffect(() => {
    if (!done && opts.timed && elapsed >= limitMs) finish(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed])

  /** idx の次の、まだ答えていない問題（とばした問題も含む） */
  const nextOpen = (from: number, list: Answer[]): number => {
    for (let k = 1; k <= list.length; k++) {
      const j = (from + k) % list.length
      if (list[j] === null || list[j] === 'skip') return j
    }
    return -1
  }

  const goTo = (j: number) => {
    spent.current[idx] += Date.now() - shownAt.current
    shownAt.current = Date.now()
    setIdx(j)
    setShowList(false)
  }

  const setAnswer = (a: Answer) => {
    const list = answersRef.current.slice()
    if (list[idx] === true || list[idx] === false) return list
    list[idx] = a
    answersRef.current = list
    setAnswers(list)
    return list
  }

  // 間違えた問題の「あなたの答え」
  const givens = useRef<string[]>([])
  const onAnswered = (ok: boolean, _plan: unknown, given: string, info: AnswerInfo) => {
    if (answersRef.current[idx] !== true && answersRef.current[idx] !== false) {
      givens.current[idx] = given
      recordDaily(ok, info.ms)
    }
    setAnswer(ok)
  }

  const onNext = () => {
    const list = answersRef.current
    // 先に「まだ」の問題を順に、なくなったら「とばした」問題へ
    const fresh = list.findIndex((a, j) => j > idx && a === null)
    const j = fresh >= 0 ? fresh : nextOpen(idx, list)
    if (j < 0) finish(false)
    else goTo(j)
  }

  const onSkip = () => {
    const list = setAnswer('skip')
    const fresh = list.findIndex((a, j) => j > idx && a === null)
    const j = fresh >= 0 ? fresh : nextOpen(idx, list)
    if (j < 0 || j === idx) {
      setShowList(true)
      return
    }
    goTo(j)
  }

  if (done) {
    return (
      <ExamResult
        grade={grade}
        items={items}
        answers={answers}
        givens={givens.current}
        spent={spent.current}
        timeMs={done.timeMs}
        timeUp={done.timeUp}
        timed={opts.timed}
        onRetry={onRetry}
        onExit={onExit}
      />
    )
  }

  const item = items[idx]
  const remaining = limitMs - elapsed
  const answeredCount = answers.filter((a) => a === true || a === false).length
  const sectionCount = items.filter((it) => it.section === item.section).length

  return (
    <div className="screen session">
      <header className="bar">
        <button
          className="back"
          onClick={() => {
            if (window.confirm('模擬検定をやめますか？（記録は残りません）')) onExit()
          }}
        >
          ✕
        </button>
        <div className="bar-title">
          <div className="bar-sub">{grade.name} 模擬検定</div>
          <div>
            {SECTION_NAME[item.section]} {item.no}/{sectionCount}
          </div>
        </div>
        <div className="bar-right">
          {answeredCount}/{items.length}
          <div className={`timer ${opts.timed && remaining < 60000 ? 'warn' : ''}`}>
            {opts.timed ? `残り ${fmtTime(remaining)}` : fmtTime(elapsed)}
          </div>
        </div>
      </header>
      <div className="exam-tools">
        <button className="btn small" onClick={() => setShowList(true)}>
          📋 問題一覧
        </button>
        <button
          className="btn small"
          onClick={() => {
            const left = items.length - answeredCount
            if (window.confirm(left ? `まだ${left}題残っています。採点しますか？` : '採点しますか？')) finish(false)
          }}
        >
          採点する
        </button>
      </div>
      <ProblemView
        key={idx}
        problem={item.problem}
        spec={item.board}
        mode="test"
        places={places}
        isLast={false}
        blind
        keypad={opts.input === 'keypad'}
        onAnswered={onAnswered}
        onNext={onNext}
        onSkip={onSkip}
        reserveH={40}
      />
      {showList && (
        <div className="modal" onClick={() => setShowList(false)}>
          <div className="modal-body" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">
              問題一覧
              <button className="modal-close" onClick={() => setShowList(false)}>
                ✕
              </button>
            </div>
            <ExamGrid items={items} answers={answers} current={idx} onPick={(j) => goTo(j)} />
            <div className="dim small">青：解答済み（直せません）／黄：とばした問題／白：まだ。番号を押すとその問題へ。</div>
            <button className="btn primary" onClick={() => finish(false)}>
              採点する
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function ExamGrid({
  items,
  answers,
  current,
  onPick,
}: {
  items: ExamItem[]
  answers: Answer[]
  current: number
  onPick: (i: number) => void
}) {
  const sections = [...new Set(items.map((it) => it.section))] as SectionKind[]
  return (
    <div className="exam-grid">
      {sections.map((sec) => (
        <div key={sec} className="exam-grid-sec">
          <div className="exam-grid-title">{SECTION_NAME[sec]}</div>
          <div className="exam-grid-cells">
            {items.map((it, i) =>
              it.section !== sec ? null : (
                <button
                  key={i}
                  className={`cell ${answers[i] === 'skip' ? 'skip' : answers[i] === null ? '' : 'done'} ${i === current ? 'cur' : ''}`}
                  disabled={answers[i] === true || answers[i] === false}
                  onClick={() => onPick(i)}
                >
                  {it.no}
                </button>
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

// ───────────────────────── 結果 ─────────────────────────

function ExamResult({
  grade,
  items,
  answers,
  givens,
  spent,
  timeMs,
  timeUp,
  timed,
  onRetry,
  onExit,
}: {
  grade: GradeDef
  items: ExamItem[]
  answers: Answer[]
  givens: string[]
  spent: number[]
  timeMs: number
  timeUp: boolean
  timed: boolean
  onRetry: () => void
  onExit: () => void
}) {
  const score = items.reduce((a, it, i) => a + (answers[i] === true ? it.points : 0), 0)
  const passed = passedGrade(grade, score)
  const top = grade.passes[0]
  const sections = [...new Set(items.map((it) => it.section))] as SectionKind[]
  const pace: Record<SectionKind, number> = {
    mitori: grade.mitori.pace,
    mul: grade.mul.pace,
    div: grade.div?.pace ?? 0,
  }
  const weak = sections.filter((sec) => {
    const ids = items.map((it, i) => (it.section === sec ? i : -1)).filter((i) => i >= 0)
    return ids.filter((i) => answers[i] !== true).length >= Math.ceil(ids.length / 3)
  })
  const advice = weak.length
    ? weak.map((sec) => `${SECTION_NAME[sec]}は「${grade.name} ${SECTION_NAME[sec]}」のレッスンで練習しよう`)
    : [timed ? 'この調子！本番でも落ち着いて解こう' : 'この調子！慣れてきたら本番どおりの時間で挑戦しよう']
  useEffect(() => {
    const t = setTimeout(() => (passed ? playFanfare(passed === top.name ? 3 : 1) : playFail()), 150)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const { guard } = useTapGuard(800)

  return (
    <div className="screen result">
      <div className="result-card">
        <div className="result-mode">{grade.name} 模擬検定</div>
        <div className="result-score">
          {score}
          <span>/{grade.total}点</span>
        </div>
        <div className="result-time">
          {timeUp ? '⏰ 時間切れ' : `タイム ${fmtTime(timeMs)}`}
          {timed ? `（制限 ${grade.timeSec / 60}分）` : '（時間無制限）'}
        </div>
        <div className={`result-msg ${passed ? 'ok' : 'ng'}`}>
          {passed
            ? `🎉 ${passed} 合格ライン！${timed ? '' : '（時間無制限なので記録には残りません）'}`
            : `${top.name}の合格は${top.score}点以上。あと${top.score - score}点！`}
        </div>
        <table className="exam-table result-sec">
          <thead>
            <tr>
              <th>種目</th>
              <th>正解</th>
              <th>点</th>
              <th>1題の平均</th>
            </tr>
          </thead>
          <tbody>
            {sections.map((sec) => {
              const ids = items.map((it, i) => (it.section === sec ? i : -1)).filter((i) => i >= 0)
              const ok = ids.filter((i) => answers[i] === true).length
              const tried = ids.filter((i) => answers[i] === true || answers[i] === false)
              const avg = tried.length ? Math.round(tried.reduce((a, i) => a + spent[i], 0) / tried.length / 1000) : null
              return (
                <tr key={sec}>
                  <th>{SECTION_NAME[sec]}</th>
                  <td>
                    {ok}/{ids.length}
                  </td>
                  <td>{ok * items[ids[0]].points}</td>
                  <td className={avg !== null && avg > pace[sec] ? 'slow' : ''}>
                    {avg !== null ? `${avg}秒` : '—'}
                    <span className="dim">（目安{pace[sec]}秒）</span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {advice.map((t) => (
          <div key={t} className="result-tip">
            {t}
          </div>
        ))}
      </div>
      <div className="result-list">
        {items.map((it, i) => (
          <div key={i} className={`result-row ${answers[i] === true ? 'ok' : 'ng'}`}>
            <span className="rr-mark">{answers[i] === true ? '⭕' : answers[i] === false ? '❌' : '—'}</span>
            <span className="rr-q">
              <span className="dim">
                {SECTION_NAME[it.section]}
                {it.no}{' '}
              </span>
              {problemText(it.problem)}
            </span>
            <span className="rr-a">
              {answerText(it.problem, it.board)}
              {answers[i] === false && givens[i] && <span className="rr-given">あなた：{givens[i]}</span>}
            </span>
          </div>
        ))}
      </div>
      <div className="result-buttons">
        <button className="btn big primary" onClick={guard(onRetry)}>
          新しい問題でもう一度
        </button>
        <button className="btn big" onClick={guard(onExit)}>
          もどる
        </button>
      </div>
    </div>
  )
}
