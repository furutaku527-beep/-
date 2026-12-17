import type { BoardSpec } from '../logic/board'
import type { Rng } from '../logic/generator'
import type { Problem } from '../logic/problems'

export type Mode = 'guided' | 'practice' | 'test'
export type CourseId = 'A' | 'B' | 'C' | 'K'

export interface Slide {
  title: string
  /** 本文。改行で段落、**太字** が使える */
  body: string
  /** お手本アニメーション */
  demo?: Problem
  /** 見取り算のお手本で、最初の数を置いた状態から始める */
  preset?: boolean
  /** 静止した盤面に数を表示する */
  show?: number
  /** 自由に触れる盤面（数字表示つき） */
  play?: boolean
  /** 表（1行目が見出し） */
  table?: string[][]
  /** 表を小さめの文字・せまい余白で出す（列が多いとき） */
  compact?: boolean
}

export interface Lesson {
  id: string
  course: CourseId
  no: number
  title: string
  /** 一覧に出す短い説明 */
  goal: string
  board: BoardSpec
  slides: Slide[]
  gen: (mode: Mode, index: number, rng: Rng) => Problem
  counts?: Partial<Record<Mode, number>>
  /** 合格に必要な正解数（既定9/10） */
  pass?: number
  /** テストで星3つになる目標タイム（秒） */
  targetSec: number
}

export interface Stage {
  title: string
  lessons: Lesson[]
  /** 検定対策：このステージの模擬検定（GradeDef の key） */
  exam?: string
  /** 検定対策：先に終えておきたいレッスン */
  prereq?: string[]
}

export interface Course {
  id: CourseId
  title: string
  subtitle: string
  stages: Stage[]
}

export const DEFAULT_COUNTS: Record<Mode, number> = { guided: 3, practice: 10, test: 10 }

export function countOf(lesson: Lesson, mode: Mode): number {
  return lesson.counts?.[mode] ?? DEFAULT_COUNTS[mode]
}

export function passOf(lesson: Lesson): number {
  return lesson.pass ?? Math.ceil(countOf(lesson, 'test') * 0.9)
}
