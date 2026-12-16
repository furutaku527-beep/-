import { COURSES, courseOf, lessonsOf, nextLesson } from '../content'
import type { CourseId, Lesson, Mode } from '../content/types'
import { countOf, passOf } from '../content/types'
import { isUnlocked, progressOf, totalStars, useStore } from '../store'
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

// ───────────────────────── ホーム ─────────────────────────

export function Home({ nav }: { nav: Nav }) {
  const progress = useStore((s) => s.progress)
  const unlockAll = useStore((s) => s.prefs.unlockAll)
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
        const cont = list.find((l) => !progressOf(progress, l.id).passed && isUnlocked(l, progress, unlockAll))
        return (
          <div key={c.id} className={`course-card course-${c.id}`}>
            <button className="course-main" onClick={() => nav.push({ name: 'course', course: c.id })}>
              <div className="course-tag">コース{c.id}</div>
              <div className="course-title">{c.title}</div>
              <div className="course-sub">{c.subtitle}</div>
              <div className="course-bar">
                <span style={{ width: `${(passed / list.length) * 100}%` }} />
              </div>
              <div className="course-count">
                合格 {passed} / {list.length} レッスン
              </div>
            </button>
            {cont && (
              <button className="btn primary course-cont" onClick={() => nav.push({ name: 'lesson', id: cont.id })}>
                {passed === 0 && !progressOf(progress, cont.id).explained ? 'はじめる' : 'つづきから'}：{cont.no}. {cont.title}
              </button>
            )}
          </div>
        )
      })}
      {progressOf(progress, 'a1').passed === false && (
        <div className="home-note">
          はじめての人は、コースAの1から順番に進めてください。かけ算・わり算（コースB・C）は、足し算・引き算に慣れてからがおすすめです。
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
  const unlockAll = useStore((s) => s.prefs.unlockAll)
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
              const open = isUnlocked(l, progress, unlockAll)
              return (
                <button
                  key={l.id}
                  className={`lesson-row ${open ? '' : 'locked'} ${p.passed ? 'passed' : ''}`}
                  onClick={() => open && nav.push({ name: 'lesson', id: l.id })}
                >
                  <div className="lesson-no">{open ? l.no : '🔒'}</div>
                  <div className="lesson-info">
                    <div className="lesson-title">{l.title}</div>
                    <div className="lesson-goal">{l.goal}</div>
                  </div>
                  <div className="lesson-side">{p.passed ? <Stars n={p.stars} /> : open ? '›' : ''}</div>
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
  const p = progressOf(progress, lesson.id)
  const next = nextLesson(lesson)
  const step = (
    n: number,
    title: string,
    desc: string,
    done: boolean,
    onClick: () => void,
    extra?: string,
    rec?: boolean,
  ) => (
    <button className={`step-card ${done ? 'done' : ''} ${rec ? 'rec' : ''}`} onClick={onClick}>
      <div className="step-no">{done ? '✓' : n}</div>
      <div className="step-info">
        <div className="step-title">{title}</div>
        <div className="step-desc">{desc}</div>
      </div>
      {extra && <div className="step-extra">{extra}</div>}
    </button>
  )
  const go = (mode: Mode) => nav.push({ name: 'session', id: lesson.id, mode })
  const recommend = !p.explained ? 1 : p.guided === 0 ? 2 : p.practiced < 10 ? 3 : 4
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
        {step(1, '説明を読む', 'やり方をお手本アニメで学ぶ', p.explained, () => nav.push({ name: 'explain', id: lesson.id }), undefined, recommend === 1)}
        {step(
          2,
          'お手本つきで練習',
          '光る珠を動かして、手順を体で覚える',
          p.guided > 0,
          () => go('guided'),
          `${countOf(lesson, 'guided')}問`,
          recommend === 2,
        )}
        {step(
          3,
          '練習',
          '自分の力で解く（💡ヒントあり）',
          p.practiced >= 10,
          () => go('practice'),
          p.practiced ? `${p.practiced}問済` : `${countOf(lesson, 'practice')}問`,
          recommend === 3,
        )}
        {step(
          4,
          '合格テスト',
          `${countOf(lesson, 'test')}問中${passOf(lesson)}問以上で合格`,
          p.passed,
          () => go('test'),
          p.passed ? '★'.repeat(p.stars) : p.bestScore ? `最高${p.bestScore}問` : undefined,
          recommend === 4,
        )}
        {p.passed && next && (
          <button className="btn primary big" onClick={() => nav.replace({ name: 'lesson', id: next.id })}>
            次のレッスンへ：{next.no}. {next.title}
          </button>
        )}
        <div className="tip">
          練習は何回でもできます。毎回ちがう問題が出るので、テストに受かってからも「練習」で腕をみがこう。
        </div>
      </div>
    </div>
  )
}
