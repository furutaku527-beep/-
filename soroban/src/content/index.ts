import { courseA } from './courseA'
import { courseB } from './courseB'
import { courseC } from './courseC'
import { courseK } from './kentei'
import type { Course, CourseId, Lesson } from './types'

export const COURSES: Course[] = [courseA, courseB, courseC, courseK]

export function courseOf(id: CourseId): Course {
  return COURSES.find((c) => c.id === id)!
}

export function lessonsOf(course: Course): Lesson[] {
  return course.stages.flatMap((s) => s.lessons)
}

export const ALL_LESSONS: Lesson[] = COURSES.flatMap(lessonsOf)

export function lessonById(id: string): Lesson | undefined {
  return ALL_LESSONS.find((l) => l.id === id)
}

/** 同じコースの次のレッスン */
export function nextLesson(lesson: Lesson): Lesson | undefined {
  const list = lessonsOf(courseOf(lesson.course))
  const i = list.findIndex((l) => l.id === lesson.id)
  return list[i + 1]
}

export function prevLesson(lesson: Lesson): Lesson | undefined {
  const list = lessonsOf(courseOf(lesson.course))
  const i = list.findIndex((l) => l.id === lesson.id)
  return i > 0 ? list[i - 1] : undefined
}
