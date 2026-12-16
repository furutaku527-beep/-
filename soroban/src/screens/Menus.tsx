import { useEffect } from 'react'
import { COURSES, courseOf, lessonsOf, nextLesson } from '../content'
import type { CourseId, Lesson, Mode } from '../content/types'
import { countOf, passOf } from '../content/types'
import { type StepStatus, continueLesson, lessonPercent, progressOf, stepStatus, totalStars, useStore } from '../store'
import type { Nav } from '../App'

function Stars({ n }: { n: number }) {
  return (
    <span className="stars">
      {[1, 2, 3].map((i) => (
        <span key={i} className={i <= n ? 'on' : ''}>
          ★
        </span>
      ))}
    </span>
  )
}

/** 説明・お手本・練習・テストの4段の進み具合 */
function StepBar({ st, small }: { st: StepStatus; small?: boolean }) {
  const items: [string, number][] = [
    ['説明', st.explain],
    ['お手本', st.guided],
    ['練習', st.practice],
    ['テスト', st.test],
  ]
  return (
    <div className={`stepbar ${small ? 'small' : ''}`}>
      {items.map(([label, v]) => (
        <div key={label} className={`seg ${v >= 1 ? 'full' : v > 0 ? 'part' : ''}`}>
          <div className="seg-bar">
            <span style={{ width: `${Math.round(v * 100)}%` }} />
          </div>
          <div className="seg-label">{label}</div>
        </div>
      ))}
    </div>
  )
}

// ───────────────────────── ホーム ─────────────────────────

export function Home({ nav }: { nav: Nav }) {
  const progress = useStore((s) => s.progress)
  const last = useStore((s) => s.lastLesson)
  const days = useStore((s) => s.streakDays.length)
  return (
    <div className="screen home">
      <header className="home-head">
        <div className="logo">そろばん道場</div>
        <div className="home-stats">
          <span>★ {totalStars(progress)}</span>
          <span>練習した日 {days}日</span>
        </div>
      </header>

      {COURSES.map((c) => {
        const list = lessonsOf(c)
        const passed = list.filter((l) => progressOf(progress, l.id).passed).length
        const pct = Math.round(list.reduce((a, l) => a + lessonPercent(l, progressOf(progress, l.id)), 0) / list.length)
        const cont = continueLesson(c.id, progress, last?.[c.id])
        const started = list.some((l) => lessonPercent(l, progressOf(progress, l.id)) > 0)
        return (
          <div key={c.id} className={`course-card course-${c.id}`}>
            <button className="course-main" onClick={() => nav.push({ name: 'course', course: c.id })}>
              <div className="course-tag">コース{c.id}</div>
              <div className="course-title">{c.title}</div>
              <div className="course-sub">{c.subtitle}</div>
              <div className="course-bar">
                <span style={{ width: `${pct}%` }} />
              </div>
              <div className="course-count">
                進み具合 {pct}%　・　合格 {passed} / {list.length} レッスン
              </div>
            </button>
            {cont && (
              <button className="btn primary course-cont" onClick={() => nav.push({ name: 'lesson', id: cont.id })}>
                {started ? 'つづきから' : 'はじめる'}：{cont.no}. {cont.title}
              </button>
            )}
          </div>
        )
      })}
      {!progressOf(progress, 'a1').explained && (
        <div className="home-note">
          はじめての人は、コースAの1から順番に進めるのがおすすめです。どのレッスンも自由に選べて、テストに合格しなくても次に進めます。
        </div>
      )}

      <div className="tools">
        <button className="tool" onClick={() => nav.push({ name: 'board' })}>
          <span className="tool-icon">🧮</span>自由にそろばん
        </button>
        <button className="tool" onClick={() => nav.push({ name: 'free' })}>
          <span className="tool-icon">📝</span>フリー練習
        </button>
        <button className="tool" onClick={() => nav.push({ name: 'review' })}>
          <span className="tool-icon">🎯</span>苦手克服
        </button>
        <button className="tool" onClick={() => nav.push({ name: 'flash' })}>
          <span className="tool-icon">⚡</span>フラッシュ暗算
        </button>
        <button className="tool" onClick={() => nav.push({ name: 'settings' })}>
          <span className="tool-icon">⚙️</span>設定・使い方
        </button>
      </div>
    </div>
  )
}

// ───────────────────────── コース ─────────────────────────

export function CourseView({ nav, id }: { nav: Nav; id: CourseId }) {
  const course = courseOf(id)
  const progress = useStore((s) => s.progress)
  const last = useStore((s) => s.lastLesson[id])
  return (
    <div className="screen">
      <header className="bar">
        <button className="back" onClick={nav.back}>
          ‹
        </button>
        <div className="bar-title">
          <div className="bar-sub">コース{course.id}</div>
          <div>{course.title}</div>
        </div>
        <div className="bar-right" />
      </header>
      <div className="scroll">
        {course.stages.map((st) => (
          <div key={st.title} className="stage">
            <div className="stage-title">{st.title}</div>
            {st.lessons.map((l) => {
              const p = progressOf(progress, l.id)
              const pct = lessonPercent(l, p)
              return (
                <button
                  key={l.id}
                  className={`lesson-row ${p.passed ? 'passed' : ''} ${last === l.id ? 'last' : ''}`}
                  onClick={() => nav.push({ name: 'lesson', id: l.id })}
                >
                  <div className="lesson-no">{l.no}</div>
                  <div className="lesson-info">
                    <div className="lesson-title">{l.title}</div>
                    <div className="lesson-goal">{l.goal}</div>
                    {pct > 0 && <StepBar st={stepStatus(l, p)} small />}
                  </div>
                  <div className="lesson-side">
                    <div className={`pct ${pct >= 100 ? 'done' : ''}`}>{pct}%</div>
                    {p.passed ? <Stars n={p.stars} /> : last === l.id ? <div className="last-tag">前回</div> : null}
                  </div>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

// ───────────────────────── レッスン ─────────────────────────

export function LessonView({ nav, lesson }: { nav: Nav; lesson: Lesson }) {
  const progress = useStore((s) => s.progress)
  const visitLesson = useStore((s) => s.visitLesson)
  useEffect(() => visitLesson(lesson), [lesson, visitLesson])
  const p = progressOf(progress, lesson.id)
  const st = stepStatus(lesson, p)
  const pct = lessonPercent(lesson, p)
  const next = nextLesson(lesson)
  const step = (
    n: number,
    title: string,
    desc: string,
    v: number,
    onClick: () => void,
    extra?: string,
    rec?: boolean,
  ) => (
    <button className={`step-card ${v >= 1 ? 'done' : ''} ${rec ? 'rec' : ''}`} onClick={onClick}>
      <div className="step-no">{v >= 1 ? '✓' : n}</div>
      <div className="step-info">
        <div className="step-title">{title}</div>
        <div className="step-desc">{desc}</div>
        <div className="step-bar">
          <span style={{ width: `${Math.round(v * 100)}%` }} />
        </div>
      </div>
      {extra && <div className="step-extra">{extra}</div>}
    </button>
  )
  const go = (mode: Mode) => nav.push({ name: 'session', id: lesson.id, mode })
  const recommend = st.explain < 1 ? 1 : st.guided < 1 ? 2 : st.practice < 1 ? 3 : st.test < 1 ? 4 : 0
  return (
    <div className="screen">
      <header className="bar">
        <button className="back" onClick={nav.back}>
          ‹
        </button>
        <div className="bar-title">
          <div className="bar-sub">
            コース{lesson.course}　レッスン{lesson.no}
          </div>
          <div>{lesson.title}</div>
        </div>
        <div className="bar-right" />
      </header>
      <div className="scroll">
        <div className="lesson-goal-box">🎯 {lesson.goal}</div>
        <div className="lesson-progress">
          <div className="lp-head">
            <span>このレッスンの進み具合</span>
            <strong>{pct}%</strong>
          </div>
          <StepBar st={st} />
          {p.passed && (
            <div className="lp-passed">
              合格 <Stars n={p.stars} />
            </div>
          )}
        </div>
        {step(1, '説明を読む', 'やり方をお手本アニメで学ぶ', st.explain, () => nav.push({ name: 'explain', id: lesson.id }), undefined, recommend === 1)}
        {step(
          2,
          'お手本つきで練習',
          '光る珠を動かして、手順を体で覚える',
          st.guided,
          () => go('guided'),
          `${Math.min(p.guided, countOf(lesson, 'guided'))}/${countOf(lesson, 'guided')}問`,
          recommend === 2,
        )}
        {step(
          3,
          '練習',
          '自分の力で解く（💡ヒントあり）',
          st.practice,
          () => go('practice'),
          `${p.practiced}問済`,
          recommend === 3,
        )}
        {step(
          4,
          '合格テスト',
          `${countOf(lesson, 'test')}問中${passOf(lesson)}問以上で合格`,
          st.test,
          () => go('test'),
          p.passed ? '★'.repeat(p.stars) : p.bestScore ? `最高${p.bestScore}問` : undefined,
          recommend === 4,
        )}
        {next && (
          <button
            className={`btn big ${p.passed ? 'primary' : ''}`}
            onClick={() => nav.replace({ name: 'lesson', id: next.id })}
          >
            次のレッスンへ：{next.no}. {next.title}
          </button>
        )}
        <div className="tip">
          {p.passed
            ? '練習は何回でもできます。毎回ちがう問題が出るので、合格してからも「練習」で腕をみがこう。'
            : '合格しなくても次のレッスンに進めます。あとで戻ってきてテストに再挑戦しよう。'}
        </div>
      </div>
    </div>
  )
}
