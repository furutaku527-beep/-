/**
 * 学習記録のバックアップ（引き継ぎ）
 *
 * 記録は iPhone の「そのアプリ（ホーム画面のアイコン／Safari）」ごとに保存されるので、
 * アイコンを消したり別の開き方をしたりすると見えなくなる。
 * 引き継ぎコード（文字列）やファイルに書き出しておけば、いつでも戻せる。
 * 戻すときは今の記録と「良い方」を合わせるので、古いバックアップで記録が減ることはない。
 */
import { parOfKey } from '../content/free'
import { type DayLog, type FreeRecord, convertFree, mergeDaily, mergeFree } from './growth'
import type { ExamRecord, ImageRecord, LessonProgress, TechStat } from '../store'

export interface BackupState {
  progress: Record<string, LessonProgress>
  tech: Partial<Record<string, TechStat>>
  streakDays: string[]
  lastLesson: Partial<Record<string, string>>
  exams: Record<string, ExamRecord>
  /** イメージ練習 */
  image: Partial<Record<string, ImageRecord>>
  /** 毎日の練習量 */
  daily: Record<string, DayLog>
  /** フリー練習の記録（条件ごと） */
  free: Record<string, FreeRecord>
}

export interface BackupFile {
  app: 'soroban-dojo'
  v: 1
  savedAt: string
  state: BackupState
}

const PREFIX = 'SOROBAN1:'

export function makeBackup(state: BackupState, now = new Date()): BackupFile {
  return {
    app: 'soroban-dojo',
    v: 1,
    savedAt: now.toISOString(),
    state: {
      progress: state.progress,
      tech: state.tech,
      streakDays: state.streakDays,
      lastLesson: state.lastLesson,
      exams: state.exams,
      image: state.image,
      daily: state.daily,
      free: state.free,
    },
  }
}

/** フリー練習の記録を、今のスコアの計算に直す（直してあれば何もしない） */
export function upgradeFree(free: Record<string, FreeRecord>): Record<string, FreeRecord> {
  return Object.fromEntries(Object.entries(free).map(([k, r]) => [k, convertFree(r, parOfKey(k))]))
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
}

function fromBase64(b64: string): string {
  const bin = atob(b64)
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

/** コピーして貼り付けられる引き継ぎコード */
export function encodeBackup(b: BackupFile): string {
  return PREFIX + toBase64(JSON.stringify(b))
}

/** 引き継ぎコード、またはバックアップファイルの中身（JSON）を読む */
export function decodeBackup(text: string): BackupFile {
  // iPhone で貼り付けると、先頭が小文字（soroban1:）になったり、コロンが全角（：）になったり、
  // 前後に別の文字や見えない文字が付いたりすることがあるので、ゆるく読む（中身の英数字はそのまま）
  const cleaned = text.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
  const m = cleaned.match(/soroban1\s*[:：]\s*([A-Za-z0-9+/=\s]+)/i)
  let json: string
  if (m) {
    try {
      json = fromBase64(m[1].replace(/\s+/g, ''))
    } catch {
      throw new Error('引き継ぎコードが途中で切れているか、まちがっています')
    }
  } else if (text.trim().startsWith('{')) {
    json = text.trim()
  } else {
    throw new Error('そろばん道場の引き継ぎコード（SOROBAN1: で始まる文字）ではありません')
  }
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    throw new Error('バックアップの中身が読めませんでした')
  }
  const b = data as Partial<BackupFile>
  if (b?.app !== 'soroban-dojo' || !b.state || typeof b.state !== 'object') {
    throw new Error('そろばん道場のバックアップではありません')
  }
  const s = b.state as Partial<BackupState>
  return {
    app: 'soroban-dojo',
    v: 1,
    savedAt: String(b.savedAt ?? ''),
    state: {
      progress: s.progress ?? {},
      tech: s.tech ?? {},
      streakDays: Array.isArray(s.streakDays) ? s.streakDays : [],
      lastLesson: s.lastLesson ?? {},
      exams: s.exams ?? {},
      // 前のバージョンのバックアップには入っていない
      image: s.image ?? {},
      daily: s.daily ?? {},
      free: upgradeFree(s.free ?? {}),
    },
  }
}

function mergeLesson(a: LessonProgress | undefined, b: LessonProgress): LessonProgress {
  if (!a) return b
  const times = [a.bestTimeMs, b.bestTimeMs].filter((x): x is number => typeof x === 'number')
  return {
    explained: a.explained || b.explained,
    guided: Math.max(a.guided, b.guided),
    practiced: Math.max(a.practiced, b.practiced),
    passed: a.passed || b.passed,
    stars: Math.max(a.stars, b.stars),
    bestScore: Math.max(a.bestScore, b.bestScore),
    bestTimeMs: times.length ? Math.min(...times) : null,
  }
}

function gradeRank(name: string | null): number {
  if (!name) return 999
  const n = parseInt(name, 10)
  return Number.isFinite(n) ? n : 999
}

function mergeExam(a: ExamRecord | undefined, b: ExamRecord): ExamRecord {
  if (!a) return b
  const better = b.bestScore > a.bestScore || (b.bestScore === a.bestScore && (a.bestTimeMs ?? Infinity) > (b.bestTimeMs ?? Infinity))
  const recent = [...a.recent, ...b.recent]
    .filter((r, i, arr) => arr.findIndex((x) => x.date === r.date && x.score === r.score && x.timed === r.timed) === i)
    .slice(0, 10)
  return {
    attempts: Math.max(a.attempts, b.attempts),
    bestScore: better ? b.bestScore : a.bestScore,
    bestTimeMs: better ? b.bestTimeMs : a.bestTimeMs,
    passed: gradeRank(b.passed) < gradeRank(a.passed) ? b.passed : a.passed,
    recent,
  }
}

/** 今の記録とバックアップを合わせる（どちらか良い方を残す） */
export function mergeBackup(cur: BackupState, bk: BackupState): BackupState {
  const progress = { ...cur.progress }
  for (const [id, p] of Object.entries(bk.progress)) progress[id] = mergeLesson(progress[id], p)
  const tech = { ...cur.tech }
  for (const [k, t] of Object.entries(bk.tech)) {
    if (!t) continue
    const c = tech[k]
    tech[k] = !c || t.ok + t.ng > c.ok + c.ng ? t : c
  }
  const streakDays = [...new Set([...cur.streakDays, ...bk.streakDays])].slice(-400)
  const exams = { ...cur.exams }
  for (const [k, e] of Object.entries(bk.exams)) exams[k] = mergeExam(exams[k], e)
  const image = { ...cur.image }
  for (const [k, r] of Object.entries(bk.image)) {
    if (!r) continue
    const c = image[k]
    // 今のレベルはたくさん練習したほう、最高レベルは高いほう
    image[k] = c ? { ...(r.played > c.played ? r : c), best: Math.max(c.best, r.best) } : r
  }
  const free = { ...cur.free }
  for (const [k, r] of Object.entries(bk.free)) free[k] = mergeFree(free[k], r)
  return {
    progress,
    tech,
    streakDays,
    lastLesson: { ...bk.lastLesson, ...cur.lastLesson },
    exams,
    image,
    daily: mergeDaily(cur.daily, bk.daily),
    free,
  }
}

/** 記録がどのくらいあるか（確認表示用） */
export function summarize(s: BackupState): { lessons: number; passed: number; stars: number; days: number } {
  const list = Object.values(s.progress)
  return {
    lessons: list.filter((p) => p.explained || p.guided > 0 || p.practiced > 0 || p.bestScore > 0).length,
    passed: list.filter((p) => p.passed).length,
    stars: list.reduce((a, p) => a + (p.stars || 0), 0),
    days: s.streakDays.length,
  }
}
