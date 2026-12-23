import { useEffect } from 'react'
import { COURSES, courseOf, lessonsOf, nextLesson } from '../content'
import type { CourseId, Lesson, Mode } from '../content/types'
import { countOf, passOf } from '../content/types'
import { gradeByKey } from '../content/kentei'
import {
  type StepStatus,
  continueLesson,
  courseComplete,
  examOf,
  lessonPercent,
  prereqStatus,
  progressOf,
  stepStatus,
  totalStars,
  useStore,
} from '../store'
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
  const exams = useStore((s) => s.exams)
  const lastBackup = useStore((s) => s.lastBackup)
  const hasRecord = Object.keys(progress).length > 0 || days > 0
  const backupOld = hasRecord && (!lastBackup || Date.now() - new Date(lastBackup).getTime() > 7 * 24 * 3600 * 1000)
  const bestGrade = Object.values(exams)
    .map((r) => r.passed)
    .filter((n): n is string => !!n)
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10))[0]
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
        const complete = courseComplete(c.id, progress)
        const started = list.some((l) => lessonPercent(l, progressOf(progress, l.id)) > 0)
        return (
          <div key={c.id} className={`course-card course-${c.id} ${complete ? 'complete' : ''}`}>
            <button className="course-main" onClick={() => nav.push({ name: 'course', course: c.id })}>
              <div className="course-tag">{c.id === 'K' ? '検定' : `コース${c.id}`}</div>
              <div className="course-title">{c.title}</div>
              <div className="course-sub">{c.subtitle}</div>
              <div className="course-bar">
                <span style={{ width: `${pct}%` }} />
              </div>
              <div className="course-count">
                進み具合 {pct}%　・　合格 {passed} / {list.length} レッスン
              </div>
              {c.id === 'K' && (
                <div className="course-count">模擬検定：{bestGrade ? `${bestGrade} 合格ライン達成 🎉` : 'まだ合格ラインに届いていません'}</div>
              )}
            </button>
            {complete && (
              <div className="course-complete">🎉 コンプリート！ 好きなレッスンをいつでも復習できます</div>
            )}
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

      {!hasRecord && (
        <button className="home-backup" onClick={() => nav.push({ name: 'settings' })}>
          📥 Safari など別の開き方で使っていた記録は、引き継ぎコードで戻せます（設定 › 記録のバックアップ）
        </button>
      )}

      {backupOld && (
        <button className="home-backup" onClick={() => nav.push({ name: 'settings' })}>
          💾 {lastBackup ? '最後のバックアップから1週間たちました' : '記録のバックアップをしておこう'}（設定 › 記録のバックアップ）
        </button>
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
        <button className="tool" onClick={() => nav.push({ name: 'image' })}>
          <span className="tool-icon">👁️</span>イメージ練習
        </button>
        <button className="tool" onClick={() => nav.push({ name: 'growth' })}>
          <span className="tool-icon">📈</span>成長の記録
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
  const exams = useStore((s) => s.exams)
  return (
    <div className="screen">
      <header className="bar">
        <button className="back" onClick={nav.back}>
          ‹
        </button>
        <div className="bar-title">
          <div className="bar-sub">{course.id === 'K' ? '検定対策' : `コース${course.id}`}</div>
          <div>{course.title}</div>
        </div>
        <div className="bar-right" />
      </header>
      <div className="scroll">
        {courseComplete(id, progress) && (
          <div className="course-complete big">
            🎉 {course.id === 'K' ? 'すべてのレッスン' : `コース${course.id}`}をコンプリートしました！
            <div className="dim">どのレッスンも、何度でもやり直せます</div>
          </div>
        )}
        {course.id === 'K' && (
          <div className="tip">
            日商・日珠連の「珠算能力検定」と同じ形の問題で練習します。各級の「準備」にあるコースA〜Cのレッスンを先に進めておくと安心です。仕上げに本番と同じ題数・制限時間の<strong>模擬検定</strong>で力試し！
          </div>
        )}
        {course.stages.map((st) => (
          <div key={st.title} className="stage">
            <div className="stage-title">{st.title}</div>
            {st.prereq && <PrereqRow nav={nav} ids={st.prereq} />}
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
            {st.exam && <ExamRow nav={nav} gradeKey={st.exam} best={examOf(exams, st.exam)} />}
          </div>
        ))}
      </div>
    </div>
  )
}

function PrereqRow({ nav, ids }: { nav: Nav; ids: string[] }) {
  const progress = useStore((s) => s.progress)
  const prep = prereqStatus(ids, progress)
  return (
    <button
      className={`prereq-row ${prep.pct >= 100 ? 'ok' : ''}`}
      onClick={() => prep.next && nav.push({ name: 'lesson', id: prep.next.id })}
      disabled={!prep.next}
    >
      <div className="prereq-head">
        <span>準備：コースA〜Cの {prep.total} レッスン</span>
        <strong>{prep.pct}%</strong>
      </div>
      <div className="step-bar">
        <span style={{ width: `${prep.pct}%` }} />
      </div>
      {prep.next && (
        <div className="prereq-next">
          次：コース{prep.next.course}-{prep.next.no} {prep.next.title} ›
        </div>
      )}
    </button>
  )
}

function ExamRow({ nav, gradeKey, best }: { nav: Nav; gradeKey: string; best: ReturnType<typeof examOf> }) {
  const g = gradeByKey(gradeKey)!
  return (
    <button className={`lesson-row exam-row ${best.passed ? 'passed' : ''}`} onClick={() => nav.push({ name: 'exam', key: gradeKey })}>
      <div className="lesson-no">📝</div>
      <div className="lesson-info">
        <div className="lesson-title">{g.name} 模擬検定</div>
        <div className="lesson-goal">
          本番と同じ{g.mitori.count + g.mul.count + (g.div?.count ?? 0)}題・{g.timeSec / 60}分
        </div>
      </div>
      <div className="lesson-side">
        {best.bestScore > 0 ? (
          <div className={`pct ${best.passed ? 'done' : ''}`}>
            {best.bestScore}
            <span className="dim">/{g.total}</span>
          </div>
        ) : (
          <div className="pct">{best.attempts > 0 ? <span className="dim small">{best.attempts}回</span> : '—'}</div>
        )}
        {best.passed && <div className="last-tag ok">{best.passed}合格</div>}
      </div>
    </button>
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
            {lesson.course === 'K' ? '検定対策' : `コース${lesson.course}`}　レッスン{lesson.no}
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
