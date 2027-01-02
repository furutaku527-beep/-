import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { ALL_LESSONS, courseOf, lessonsOf } from './content'
import { type CourseId, type Lesson, type Mode, countOf } from './content/types'
import { type BackupState, mergeBackup, upgradeFree } from './logic/backup'
import { type DayLog, type FreeRecord, dateKey } from './logic/growth'
import type { ImageKind } from './content/image'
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

/** 模擬検定の記録（級ごと） */
export interface ExamRecord {
  attempts: number
  /** 本番どおりの時間で解いたときの最高点 */
  bestScore: number
  bestTimeMs: number | null
  /** 合格した一番上の級（本番どおりの時間のときだけ） */
  passed: string | null
  /** 直近の点数（時間無制限も含む、新しい順に最大10回） */
  recent: { score: number; timed: boolean; date: string }[]
}

export const EMPTY_EXAM: ExamRecord = { attempts: 0, bestScore: 0, bestTimeMs: null, passed: null, recent: [] }

/** イメージ練習の記録（種類ごと） */
export interface ImageRecord {
  /** 今のレベル（次はここから） */
  level: number
  /** 正解したことのある一番上のレベル（0 はまだなし） */
  best: number
  played: number
  correct: number
}

export const EMPTY_IMAGE: ImageRecord = { level: 1, best: 0, played: 0, correct: 0 }

export type BeadStyle = 'kaba' | 'tsuge'

interface Prefs {
  sound: boolean
  /** 音量 0〜1 */
  volume: number
  /** iPhoneのマナーモード（消音）中も音を鳴らす */
  ignoreSilent: boolean
  /** 珠の材質（見た目） */
  beadStyle: BeadStyle
  /** 盤の下に位の名前を出す */
  placeLabels: boolean
  /** 問題を解いているとき、盤の上に「いまの盤」の数を出す */
  liveValue: boolean
  /** 答え合わせの前に、盤の数を自分で読んで入力する */
  readBack: boolean
}

interface Store {
  progress: Record<string, LessonProgress>
  tech: Partial<Record<TechKey, TechStat>>
  prefs: Prefs
  streakDays: string[]
  /** コースごとに最後に開いたレッスン */
  lastLesson: Partial<Record<CourseId, string>>
  exams: Record<string, ExamRecord>
  image: Partial<Record<ImageKind, ImageRecord>>
  /** 毎日の練習量（日付ごと） */
  daily: Record<string, DayLog>
  /** フリー練習の記録（条件ごと） */
  free: Record<string, FreeRecord>
  /** 最後にバックアップした日時（ISO） */
  lastBackup: string | null

  markExplained: (id: string) => void
  recordSession: (lesson: Lesson, mode: Mode, score: number, total: number, timeMs: number, stars: number, passed: boolean) => void
  /** 1問解くごとの進み具合（お手本つき・練習） */
  addProgress: (lessonId: string, mode: Mode) => void
  visitLesson: (lesson: Lesson) => void
  recordTech: (keys: Iterable<TechKey>, ok: boolean) => void
  /** 模擬検定の結果。passedName は合格した級（なければ null）、rank は級の順位（小さいほど上） */
  recordExam: (key: string, score: number, timeMs: number, timed: boolean, passedName: string | null, rankOf: (name: string) => number) => void
  /** 1問答えるごとに、今日の練習量に足す（どの練習でも） */
  recordDaily: (ok: boolean, ms: number) => void
  saveFree: (key: string, r: FreeRecord) => void
  /** イメージ練習のレベルを自分で選ぶ */
  setImageLevel: (kind: ImageKind, level: number) => void
  /** イメージ練習の1問の結果。level は解いたレベル、next は次のレベル。helped はもう一度見たとき */
  recordImage: (kind: ImageKind, level: number, ok: boolean, helped: boolean, next: number) => void
  /** バックアップした日時を記録 */
  markBackup: () => void
  /** バックアップから戻す（今の記録と良い方を合わせる） */
  restoreBackup: (s: BackupState, savedAt?: string) => void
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
      prefs: { sound: true, volume: 0.8, ignoreSilent: true, beadStyle: 'kaba', placeLabels: true, liveValue: true, readBack: false },
      streakDays: [],
      lastLesson: {},
      exams: {},
      image: {},
      daily: {},
      free: {},
      lastBackup: null,

      markExplained: (id) =>
        set((s) => ({
          progress: { ...s.progress, [id]: { ...(s.progress[id] ?? EMPTY_PROGRESS), explained: true } },
        })),

      recordSession: (lesson, mode, score, _total, timeMs, stars, passed) =>
        set((s) => {
          const p = { ...(s.progress[lesson.id] ?? EMPTY_PROGRESS) }
          // お手本つき・練習の問題数は1問ごとに addProgress で数える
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

      addProgress: (lessonId, mode) =>
        set((s) => {
          if (mode === 'test') return {}
          const p = { ...(s.progress[lessonId] ?? EMPTY_PROGRESS) }
          if (mode === 'guided') p.guided += 1
          else p.practiced += 1
          return { progress: { ...s.progress, [lessonId]: p } }
        }),

      visitLesson: (lesson) =>
        set((s) =>
          s.lastLesson[lesson.course] === lesson.id
            ? {}
            : { lastLesson: { ...s.lastLesson, [lesson.course]: lesson.id } },
        ),

      recordTech: (keys, ok) =>
        set((s) => {
          const tech = { ...s.tech }
          for (const k of keys) {
            const cur = tech[k] ?? { ok: 0, ng: 0 }
            tech[k] = ok ? { ...cur, ok: cur.ok + 1 } : { ...cur, ng: cur.ng + 1 }
          }
          return { tech }
        }),

      recordExam: (key, score, timeMs, timed, passedName, rankOf) =>
        set((s) => {
          const r = { ...(s.exams[key] ?? EMPTY_EXAM) }
          r.attempts += 1
          r.recent = [{ score, timed, date: today() }, ...r.recent].slice(0, 10)
          if (timed) {
            if (score > r.bestScore || (score === r.bestScore && (r.bestTimeMs === null || timeMs < r.bestTimeMs))) {
              r.bestScore = score
              r.bestTimeMs = timeMs
            }
            if (passedName && (r.passed === null || rankOf(passedName) < rankOf(r.passed))) r.passed = passedName
          }
          const d = today()
          const streakDays = s.streakDays.includes(d) ? s.streakDays : [...s.streakDays, d].slice(-400)
          return { exams: { ...s.exams, [key]: r }, streakDays }
        }),

      recordDaily: (ok, ms) =>
        set((s) => {
          const k = dateKey(new Date())
          const [n, good, sec] = s.daily[k] ?? [0, 0, 0]
          // 置きっぱなしにした問題で時間がふくらまないように、1問10分まで
          const add = Math.min(600, ms / 1000)
          const d = today()
          return {
            daily: { ...s.daily, [k]: [n + 1, good + (ok ? 1 : 0), Math.round((sec + add) * 10) / 10] },
            streakDays: s.streakDays.includes(d) ? s.streakDays : [...s.streakDays, d].slice(-400),
          }
        }),

      saveFree: (key, r) => set((s) => ({ free: { ...s.free, [key]: r } })),

      setImageLevel: (kind, level) =>
        set((s) => ({ image: { ...s.image, [kind]: { ...(s.image[kind] ?? EMPTY_IMAGE), level } } })),

      recordImage: (kind, level, ok, helped, next) =>
        set((s) => {
          const r = s.image[kind] ?? EMPTY_IMAGE
          const d = today()
          return {
            image: {
              ...s.image,
              [kind]: {
                level: next,
                best: ok && !helped ? Math.max(r.best, level) : r.best,
                played: r.played + 1,
                correct: r.correct + (ok ? 1 : 0),
              },
            },
            streakDays: s.streakDays.includes(d) ? s.streakDays : [...s.streakDays, d].slice(-400),
          }
        }),

      markBackup: () => set({ lastBackup: new Date().toISOString() }),

      restoreBackup: (bk, savedAt) =>
        set((s) => ({
          ...(mergeBackup(
            { progress: s.progress, tech: s.tech, streakDays: s.streakDays, lastLesson: s.lastLesson, exams: s.exams, image: s.image, daily: s.daily, free: s.free },
            bk,
          ) as Partial<Store>),
          lastBackup: savedAt && (!s.lastBackup || savedAt > s.lastBackup) ? savedAt : s.lastBackup,
        })),

      setPref: (k, v) => set((s) => ({ prefs: { ...s.prefs, [k]: v } })),

      resetAll: () => set({ progress: {}, tech: {}, streakDays: [], lastLesson: {}, exams: {}, image: {}, daily: {}, free: {} }),
    }),
    {
      name: 'soroban-dojo',
      version: 2,
      // v1 →v2：お手本つきの記録を「回数」から「問題数」に変える
      migrate: (persisted, version) => {
        const st = (persisted ?? {}) as Partial<Store>
        if (version < 2 && st.progress) {
          const progress: Record<string, LessonProgress> = {}
          for (const [id, p] of Object.entries(st.progress)) {
            const lesson = ALL_LESSONS.find((l) => l.id === id)
            progress[id] = lesson ? { ...p, guided: p.guided * countOf(lesson, 'guided') } : p
          }
          return { ...st, progress } as Store
        }
        return st as Store
      },
      // 後から増えた設定項目に既定値を入れる
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Store>
        return { ...current, ...p, exams: p.exams ?? {}, free: upgradeFree(p.free ?? {}), prefs: { ...current.prefs, ...(p.prefs ?? {}) } }
      },
    },
  ),
)

export function progressOf(progress: Record<string, LessonProgress>, id: string): LessonProgress {
  return progress[id] ?? EMPTY_PROGRESS
}

/** 練習で「やった」とみなす問題数 */
export const PRACTICE_GOAL = 10

export interface StepStatus {
  explain: number
  guided: number
  practice: number
  test: number
}

/** 4つの段階それぞれの達成度（0〜1） */
export function stepStatus(lesson: Lesson, p: LessonProgress): StepStatus {
  return {
    explain: p.explained ? 1 : 0,
    guided: Math.min(1, p.guided / countOf(lesson, 'guided')),
    practice: Math.min(1, p.practiced / PRACTICE_GOAL),
    test: p.passed ? 1 : Math.min(0.9, p.bestScore / countOf(lesson, 'test')),
  }
}

/** レッスン全体の進み具合（％）：説明・お手本つき・練習・テストを各25％ */
export function lessonPercent(lesson: Lesson, p: LessonProgress): number {
  const s = stepStatus(lesson, p)
  return Math.round(((s.explain + s.guided + s.practice + s.test) / 4) * 100)
}

/** 合格していなくても、すべてのレッスンを選べる */
export function isUnlocked(): boolean {
  return true
}

/** レッスンが終わっている（テストに合格した、または4つの段階をすべてやった） */
export function lessonDone(lesson: Lesson, p: LessonProgress): boolean {
  return p.passed || lessonPercent(lesson, p) >= 100
}

/** コースのレッスンがすべて終わっている */
export function courseComplete(courseId: CourseId, progress: Record<string, LessonProgress>): boolean {
  return lessonsOf(courseOf(courseId)).every((l) => lessonDone(l, progressOf(progress, l.id)))
}

/**
 * コースの「つづきから」：最後に開いたレッスンが終わっていなければそれ、
 * 終わっていればその先の終わっていないレッスン（なければ最初の終わっていないレッスン）。
 * すべて終わっていれば undefined（コンプリート）
 */
export function continueLesson(
  courseId: CourseId,
  progress: Record<string, LessonProgress>,
  last: string | undefined,
): Lesson | undefined {
  const list = lessonsOf(courseOf(courseId))
  const open = (l: Lesson) => !lessonDone(l, progressOf(progress, l.id))
  const i = last ? list.findIndex((l) => l.id === last) : -1
  if (i >= 0) {
    if (open(list[i])) return list[i]
    const after = list.slice(i + 1).find(open)
    if (after) return after
  }
  return list.find(open)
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

export function examOf(exams: Record<string, ExamRecord>, key: string): ExamRecord {
  return exams[key] ?? EMPTY_EXAM
}

/** 検定の準備レッスンの進み具合（0〜100）と、次にやるとよいレッスン */
export function prereqStatus(
  ids: string[],
  progress: Record<string, LessonProgress>,
): { pct: number; done: number; total: number; next?: Lesson } {
  const list = ids.map((id) => ALL_LESSONS.find((l) => l.id === id)).filter((l): l is Lesson => !!l)
  const pcts = list.map((l) => lessonPercent(l, progressOf(progress, l.id)))
  const pct = list.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / list.length) : 100
  const done = pcts.filter((v) => v >= 100).length
  const next = list.find((_, i) => pcts[i] < 100)
  return { pct, done, total: list.length, next }
}
