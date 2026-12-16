import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { ALL_LESSONS, courseOf, lessonsOf } from './content'
import type { Lesson, Mode } from './content/types'
import type { TechKey } from './logic/planner'

export interface LessonProgress {
  /** 説明を最後まで見た */
  explained: boolean
  guided: number
  practiced: number
  passed: boolean
  stars: number
  bestScore: number
  bestTimeMs: number | null
}

export interface TechStat {
  ok: number
  ng: number
}

export type BeadStyle = 'kaba' | 'tsuge'

interface Prefs {
  sound: boolean
  /** 珠の材質（見た目） */
  beadStyle: BeadStyle
  unlockAll: boolean
  /** 盤の下に位の名前を出す */
  placeLabels: boolean
}

interface Store {
  progress: Record<string, LessonProgress>
  tech: Partial<Record<TechKey, TechStat>>
  prefs: Prefs
  streakDays: string[]

  markExplained: (id: string) => void
  recordSession: (lesson: Lesson, mode: Mode, score: number, total: number, timeMs: number, stars: number, passed: boolean) => void
  recordTech: (keys: Iterable<TechKey>, ok: boolean) => void
  setPref: <K extends keyof Prefs>(k: K, v: Prefs[K]) => void
  resetAll: () => void
}

export const EMPTY_PROGRESS: LessonProgress = {
  explained: false,
  guided: 0,
  practiced: 0,
  passed: false,
  stars: 0,
  bestScore: 0,
  bestTimeMs: null,
}

function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

export const useStore = create<Store>()(
  persist(
    (set) => ({
      progress: {},
      tech: {},
      prefs: { sound: true, beadStyle: 'kaba', unlockAll: false, placeLabels: true },
      streakDays: [],

      markExplained: (id) =>
        set((s) => ({
          progress: { ...s.progress, [id]: { ...(s.progress[id] ?? EMPTY_PROGRESS), explained: true } },
        })),

      recordSession: (lesson, mode, score, total, timeMs, stars, passed) =>
        set((s) => {
          const p = { ...(s.progress[lesson.id] ?? EMPTY_PROGRESS) }
          if (mode === 'guided') p.guided += 1
          if (mode === 'practice') p.practiced += total
          if (mode === 'test') {
            p.bestScore = Math.max(p.bestScore, score)
            if (passed) {
              p.passed = true
              p.stars = Math.max(p.stars, stars)
              p.bestTimeMs = p.bestTimeMs === null ? timeMs : Math.min(p.bestTimeMs, timeMs)
            }
          }
          const d = today()
          const streakDays = s.streakDays.includes(d) ? s.streakDays : [...s.streakDays, d].slice(-400)
          return { progress: { ...s.progress, [lesson.id]: p }, streakDays }
        }),

      recordTech: (keys, ok) =>
        set((s) => {
          const tech = { ...s.tech }
          for (const k of keys) {
            const cur = tech[k] ?? { ok: 0, ng: 0 }
            tech[k] = ok ? { ...cur, ok: cur.ok + 1 } : { ...cur, ng: cur.ng + 1 }
          }
          return { tech }
        }),

      setPref: (k, v) => set((s) => ({ prefs: { ...s.prefs, [k]: v } })),

      resetAll: () => set({ progress: {}, tech: {}, streakDays: [] }),
    }),
    {
      name: 'soroban-dojo',
      version: 1,
      // 後から増えた設定項目に既定値を入れる
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Store>
        return { ...current, ...p, prefs: { ...current.prefs, ...(p.prefs ?? {}) } }
      },
    },
  ),
)

export function progressOf(progress: Record<string, LessonProgress>, id: string): LessonProgress {
  return progress[id] ?? EMPTY_PROGRESS
}

/** 前のレッスンのテストに合格していれば開く（各コースの最初は常に開いている） */
export function isUnlocked(lesson: Lesson, progress: Record<string, LessonProgress>, unlockAll: boolean): boolean {
  if (unlockAll) return true
  const list = lessonsOf(courseOf(lesson.course))
  const i = list.findIndex((l) => l.id === lesson.id)
  return i <= 0 || progressOf(progress, list[i - 1].id).passed
}

export function totalStars(progress: Record<string, LessonProgress>): number {
  return ALL_LESSONS.reduce((a, l) => a + progressOf(progress, l.id).stars, 0)
}

export const TECH_NAMES: Record<TechKey, string> = {
  'add.d1': '足し算：1珠を入れる',
  'add.d5': '足し算：5珠を使う',
  'add.f': '足し算：5の補数',
  'add.t': '足し算：10の補数（繰り上がり）',
  'add.tf': '足し算：合わせ技',
  'add.chain': '足し算：連続繰り上がり',
  'sub.d1': '引き算：1珠を払う',
  'sub.d5': '引き算：5珠を使う',
  'sub.f': '引き算：5の補数',
  'sub.t': '引き算：10の補数（繰り下がり）',
  'sub.tf': '引き算：合わせ技',
  'sub.chain': '引き算：連続繰り下がり',
}

/** 苦手な技法（間違いの割合が高い順） */
export function weakTechs(tech: Partial<Record<TechKey, TechStat>>, limit = 3): TechKey[] {
  return (Object.entries(tech) as [TechKey, TechStat][])
    .filter(([k, s]) => s.ng > 0 && s.ok + s.ng >= 3 && !k.endsWith('.d1'))
    .sort((a, b) => b[1].ng / (b[1].ok + b[1].ng) - a[1].ng / (a[1].ok + a[1].ng))
    .slice(0, limit)
    .map(([k]) => k)
}
