import { useCallback, useEffect, useMemo, useState } from 'react'
import { lessonById, nextLesson } from './content'
import { countOf, passOf, type CourseId, type Mode } from './content/types'
import type { Rng } from './logic/generator'
import { type Problem, problemKey } from './logic/problems'
import { gradeByKey } from './content/kentei'
import { Exam } from './screens/Exam'
import { Growth } from './screens/Growth'
import { ImageTraining } from './screens/ImageTraining'
import { Explain } from './screens/Explain'
import { CourseView, Home, LessonView } from './screens/Menus'
import { Session } from './screens/Session'
import { Flash, FreeBoard, FreePractice, Review, Settings } from './screens/Tools'
import { useStore } from './store'
import type { Lesson } from './content/types'

export type Route =
  | { name: 'home' }
  | { name: 'course'; course: CourseId }
  | { name: 'lesson'; id: string }
  | { name: 'explain'; id: string }
  | { name: 'session'; id: string; mode: Mode }
  | { name: 'board' }
  | { name: 'free' }
  | { name: 'review' }
  | { name: 'flash' }
  | { name: 'image' }
  | { name: 'growth'; freeKey?: string }
  | { name: 'settings' }
  | { name: 'exam'; key: string }

export interface Nav {
  push: (r: Route) => void
  replace: (r: Route) => void
  back: () => void
}

/** 同じ問題が続かないように作る */
function makeProblems(lesson: Lesson, mode: Mode, rng: Rng = Math.random): Problem[] {
  const n = countOf(lesson, mode)
  const out: Problem[] = []
  const seen = new Set<string>()
  for (let i = 0; i < n; i++) {
    let p = lesson.gen(mode, i, rng)
    for (let t = 0; t < 20 && seen.has(problemKey(p)); t++) p = lesson.gen(mode, i, rng)
    seen.add(problemKey(p))
    out.push(p)
  }
  return out
}

function LessonSession({ nav, lesson, mode }: { nav: Nav; lesson: Lesson; mode: Mode }) {
  const [run, setRun] = useState(0)
  const problems = useMemo(() => makeProblems(lesson, mode), [lesson, mode, run])
  const recordSession = useStore((s) => s.recordSession)
  const addProgress = useStore((s) => s.addProgress)
  const next = nextLesson(lesson)
  const onNext =
    mode === 'guided'
      ? () => nav.replace({ name: 'session', id: lesson.id, mode: 'practice' })
      : mode === 'practice'
        ? () => nav.replace({ name: 'session', id: lesson.id, mode: 'test' })
        : next
          ? () => nav.replace({ name: 'lesson', id: next.id })
          : undefined
  const nextLabel =
    mode === 'guided' ? '練習へ進む' : mode === 'practice' ? '合格テストに挑戦' : next ? `次のレッスン：${next.title}` : undefined
  return (
    <Session
      key={`${lesson.id}-${mode}-${run}`}
      title={`${lesson.no}. ${lesson.title}`}
      spec={lesson.board}
      mode={mode}
      problems={problems}
      pass={passOf(lesson)}
      targetSec={lesson.targetSec}
      onRecord={(r) => recordSession(lesson, mode, r.score, r.total, r.timeMs, r.stars, r.passed)}
      onProblem={() => addProgress(lesson.id, mode)}
      onRetry={() => setRun((x) => x + 1)}
      onExit={nav.back}
      onNext={onNext}
      nextLabel={nextLabel}
    />
  )
}

export default function App() {
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }])
  const route = stack[stack.length - 1]

  const push = useCallback((r: Route) => setStack((s) => [...s, r]), [])
  const replace = useCallback((r: Route) => setStack((s) => [...s.slice(0, -1), r]), [])
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), [])
  const nav = useMemo<Nav>(() => ({ push, replace, back }), [push, replace, back])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route])

  switch (route.name) {
    case 'home':
      return <Home nav={nav} />
    case 'course':
      return <CourseView nav={nav} id={route.course} />
    case 'lesson': {
      const l = lessonById(route.id)
      return l ? <LessonView key={l.id} nav={nav} lesson={l} /> : <Home nav={nav} />
    }
    case 'explain': {
      const l = lessonById(route.id)
      return l ? <Explain key={l.id} nav={nav} lesson={l} /> : <Home nav={nav} />
    }
    case 'session': {
      const l = lessonById(route.id)
      return l ? <LessonSession key={`${l.id}-${route.mode}`} nav={nav} lesson={l} mode={route.mode} /> : <Home nav={nav} />
    }
    case 'board':
      return <FreeBoard nav={nav} />
    case 'free':
      return <FreePractice nav={nav} />
    case 'review':
      return <Review nav={nav} />
    case 'flash':
      return <Flash nav={nav} />
    case 'image':
      return <ImageTraining nav={nav} />
    case 'growth':
      return <Growth nav={nav} freeKey={route.freeKey} />
    case 'settings':
      return <Settings nav={nav} />
    case 'exam': {
      const g = gradeByKey(route.key)
      return g ? <Exam key={g.key} nav={nav} grade={g} /> : <Home nav={nav} />
    }
  }
}
