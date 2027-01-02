/**
 * 成長の記録
 *
 * - 毎日の練習量（どの練習でも、1問答えるごとに足す）
 * - フリー練習の条件ごとのハイスコアと、日ごとの成績
 *
 * 何年分でも残せるように、1日1行の短い配列で持つ
 */

/** 1日の練習：[問題数, 正解数, 解いていた秒数] */
export type DayLog = [n: number, ok: number, sec: number]

/** フリー練習の1回 */
export interface FreeRun {
  /** 終わった時刻 */
  at: number
  score: number
  /** 問題を解いていた時間（解説を読んでいる時間は入らない） */
  ms: number
  ok: number
  n: number
  /** 💡ヒントを使った */
  hint?: boolean
}

/** フリー練習の1日：[日付, その日の最高スコア, 正解数, 問題数, 解いていた秒数, 回数] */
export type FreeDay = [d: string, best: number, ok: number, n: number, sec: number, runs: number]

export interface FreeRecord {
  /** スコアの計算のしかた（2：全体のタイムで速さボーナスを決める） */
  v?: 2
  label: string
  plays: number
  bestScore: number
  /** 全問正解（ヒントなし）のときの最速タイム */
  bestTimeMs: number | null
  /** スコアの上位5回 */
  top: FreeRun[]
  /** 直近20回（古い順） */
  recent: FreeRun[]
  days: FreeDay[]
}

/** ヒントを使って正解した問題の点数 */
export const HINT_SCORE = 50

const TOP = 5
const RECENT = 20

// ───────────────────────── スコア ─────────────────────────

export interface ScoredAnswer {
  ok: boolean
  ms: number
  hinted: boolean
}

export interface FreeScore {
  score: number
  /** 正解の点（1問100点、ヒントを使った正解は50点） */
  base: number
  /** 速さボーナス */
  bonus: number
}

/** 速さボーナス：1問の平均が目安の時間ちょうどなら、正解（ヒントなし）1問につき100点。速いほど増えて上限なし */
function speedBonus(clean: number, n: number, ms: number, parMs: number): number {
  return Math.round((clean * 100 * parMs * n) / Math.max(500 * n, ms))
}

/**
 * フリー練習1回のスコア＝正解の点＋速さボーナス。
 * ボーナスは全体のタイムで決める（1問ごとに計算して足すと、数問だけ極端に速い回のほうが、
 * 合計タイムの速い回より高くなってしまう）。正解数が同じなら、タイムが速いほうが必ず高い
 */
export function freeScore(answers: ScoredAnswer[], parMs: number): FreeScore {
  const clean = answers.filter((a) => a.ok && !a.hinted).length
  const hinted = answers.filter((a) => a.ok && a.hinted).length
  const base = clean * 100 + hinted * HINT_SCORE
  const bonus = speedBonus(clean, answers.length, answers.reduce((t, a) => t + a.ms, 0), parMs)
  return { score: base + bonus, base, bonus }
}

/** 前の計算（1問ごとの速さボーナス）で付けたスコアを、今の計算に直す */
export function convertFree(r: FreeRecord, parMs: number): FreeRecord {
  if (r.v === 2) return r
  const fix = (x: FreeRun): FreeRun => {
    const now = x.ok * 100 + speedBonus(x.ok, x.n, x.ms, parMs)
    // 前の計算では、全問正解でヒントなしなら必ず今の計算以上になる。下回るのはヒントを使った回
    // （使った数は残っていないので、スコアはそのままにする）
    const hint = x.ok === x.n && x.score + x.n < now
    return { ...x, score: Math.min(x.score, now), ...(hint ? { hint: true } : {}) }
  }
  const top = r.top.map(fix)
  const recent = r.recent.map(fix)
  const runs = uniqRuns([...top, ...recent])
  const newTop = topOf(runs)
  const best = newTop[0]?.score ?? 0
  const days = r.days.map((d): FreeDay => {
    const old = [...r.top, ...r.recent].filter((x) => dateKey(new Date(x.at)) === d[0])
    const same = runs.filter((x) => dateKey(new Date(x.at)) === d[0]).map((x) => x.score)
    // その日のいちばんの回が残っていれば直せる。残っていない古い日は、そのまま（ハイスコアは超えない）
    const known = old.some((x) => x.score === d[1])
    return [d[0], known ? Math.max(...same) : Math.min(d[1], best), d[2], d[3], d[4], d[5]]
  })
  return { ...r, v: 2, bestScore: best, top: newTop, recent, days }
}

export interface FreeOutcome {
  run: FreeRun
  /** 前のハイスコア（はじめてなら null） */
  prevBest: number | null
  newBest: boolean
  prevTimeMs: number | null
  newTime: boolean
}

export function addRun(
  prev: FreeRecord | undefined,
  run: FreeRun,
  label: string,
  /** 全問正解でヒントも使っていない */
  perfect: boolean,
): { record: FreeRecord; outcome: FreeOutcome } {
  const r: FreeRecord = prev ?? { v: 2, label, plays: 0, bestScore: 0, bestTimeMs: null, top: [], recent: [], days: [] }
  const newTime = perfect && (r.bestTimeMs === null || run.ms < r.bestTimeMs)
  const d = dateKey(new Date(run.at))
  const sec = Math.round(run.ms / 1000)
  const i = r.days.findIndex((x) => x[0] === d)
  const days = r.days.slice()
  if (i < 0) days.push([d, run.score, run.ok, run.n, sec, 1])
  else {
    const [, best, ok, n, s, runs] = days[i]
    days[i] = [d, Math.max(best, run.score), ok + run.ok, n + run.n, s + sec, runs + 1]
  }
  return {
    record: {
      v: 2,
      label,
      plays: r.plays + 1,
      bestScore: Math.max(r.bestScore, run.score),
      bestTimeMs: newTime ? run.ms : r.bestTimeMs,
      top: topOf([...r.top, run]),
      recent: [...r.recent, run].slice(-RECENT),
      days,
    },
    outcome: {
      run,
      prevBest: prev ? r.bestScore : null,
      newBest: run.score > r.bestScore,
      prevTimeMs: r.bestTimeMs,
      newTime,
    },
  }
}

function topOf(runs: FreeRun[]): FreeRun[] {
  return runs
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.ms - b.ms || a.at - b.at)
    .slice(0, TOP)
}

// ───────────────────────── バックアップと合わせる ─────────────────────────

function uniqRuns(runs: FreeRun[]): FreeRun[] {
  return [...new Map(runs.map((r) => [r.at, r])).values()]
}

/** どちらも今の計算のスコアになっていること（convertFree） */
export function mergeFree(a: FreeRecord | undefined, b: FreeRecord): FreeRecord {
  if (!a) return b
  const days = new Map(a.days.map((d) => [d[0], d]))
  for (const d of b.days) {
    const c = days.get(d[0])
    // 同じ日は、たくさん練習したほうの記録に、良いほうのスコア（足すと二重に数えてしまう）
    if (!c) days.set(d[0], d)
    else {
      const [, , ok, n, sec, runs] = d[5] > c[5] ? d : c
      days.set(d[0], [d[0], Math.max(c[1], d[1]), ok, n, sec, runs])
    }
  }
  const times = [a.bestTimeMs, b.bestTimeMs].filter((x): x is number => x !== null)
  return {
    v: 2,
    label: a.label,
    plays: Math.max(a.plays, b.plays),
    bestScore: Math.max(a.bestScore, b.bestScore),
    bestTimeMs: times.length ? Math.min(...times) : null,
    top: topOf(uniqRuns([...a.top, ...b.top])),
    recent: uniqRuns([...a.recent, ...b.recent])
      .sort((x, y) => x.at - y.at)
      .slice(-RECENT),
    days: [...days.values()].sort((x, y) => (x[0] < y[0] ? -1 : 1)),
  }
}

export function mergeDaily(a: Record<string, DayLog>, b: Record<string, DayLog>): Record<string, DayLog> {
  const out = { ...a }
  for (const [d, l] of Object.entries(b)) if (!out[d] || l[0] > out[d][0]) out[d] = l
  return out
}

// ───────────────────────── 日付とグラフの区切り ─────────────────────────

const pad = (n: number) => String(n).padStart(2, '0')

/** 端末の日付（2026-12-03） */
export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 日付を通し番号に（夏時間などの影響を受けないように UTC で数える） */
export function dayNo(key: string): number {
  const [y, m, d] = key.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86400000)
}

function parts(no: number): { y: number; m: number; d: number; w: number } {
  const t = new Date(no * 86400000)
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), w: t.getUTCDay() }
}

export type Period = '1m' | '3m' | '1y' | 'all'

export interface Bucket {
  /** 日の通し番号（from 以上 to 以下） */
  from: number
  to: number
  /** 軸の短い表示 */
  tick: string
  /** くわしい表示 */
  label: string
}

type Unit = 'day' | 'week' | 'month'

/** 期間を区切る。1か月は1日ごと、3か月は1週ごと、1年は1か月ごと。全期間は長さに合わせる */
export function bucketsOf(period: Period, today: string, first?: string): { unit: Unit; buckets: Bucket[] } {
  const end = dayNo(today)
  let start = end - 29
  let unit: Unit = 'day'
  if (period === '3m') {
    start = end - 90
    unit = 'week'
  } else if (period === '1y') {
    const p = parts(end)
    start = Math.round(Date.UTC(p.y, p.m - 12, 1) / 86400000)
    unit = 'month'
  } else if (period === 'all') {
    start = Math.min(first ? dayNo(first) : end, end - 13)
    const span = end - start + 1
    unit = span <= 31 ? 'day' : span <= 182 ? 'week' : 'month'
  }
  const buckets: Bucket[] = []
  if (unit === 'day') {
    for (let n = start; n <= end; n++) {
      const p = parts(n)
      buckets.push({ from: n, to: n, tick: `${p.m}/${p.d}`, label: `${p.m}/${p.d}（${'日月火水木金土'[p.w]}）` })
    }
  } else if (unit === 'week') {
    // 月曜はじまり
    for (let n = start - ((parts(start).w + 6) % 7); n <= end; n += 7) {
      const a = parts(n)
      const to = Math.min(n + 6, end)
      const b = parts(to)
      buckets.push({ from: n, to, tick: `${a.m}/${a.d}`, label: `${a.m}/${a.d}〜${b.m}/${b.d}` })
    }
  } else {
    let { y, m } = parts(start)
    for (;;) {
      const from = Math.round(Date.UTC(y, m - 1, 1) / 86400000)
      if (from > end) break
      const to = Math.round(Date.UTC(y, m, 1) / 86400000) - 1
      buckets.push({ from, to: Math.min(to, end), tick: m === 1 ? `${y}/1` : `${m}月`, label: `${y}年${m}月` })
      m++
      if (m > 12) {
        m = 1
        y++
      }
    }
  }
  return { unit, buckets }
}

export interface DailySum {
  n: number
  ok: number
  sec: number
  days: number
}

/** 毎日の練習を区切りごとに合計する */
export function sumDaily(daily: Record<string, DayLog>, buckets: Bucket[]): DailySum[] {
  const out = buckets.map(() => ({ n: 0, ok: 0, sec: 0, days: 0 }))
  for (const [d, [n, ok, sec]] of Object.entries(daily)) {
    const no = dayNo(d)
    const i = buckets.findIndex((b) => no >= b.from && no <= b.to)
    if (i < 0) continue
    out[i].n += n
    out[i].ok += ok
    out[i].sec += sec
    out[i].days += 1
  }
  return out
}

export interface FreeSum {
  best: number
  ok: number
  n: number
  sec: number
  runs: number
}

/** 条件ごとの成績を区切りごとにまとめる（練習しなかった区切りは null） */
export function sumFree(days: FreeDay[], buckets: Bucket[]): (FreeSum | null)[] {
  const out: (FreeSum | null)[] = buckets.map(() => null)
  for (const [d, best, ok, n, sec, runs] of days) {
    const no = dayNo(d)
    const i = buckets.findIndex((b) => no >= b.from && no <= b.to)
    if (i < 0) continue
    const c = out[i] ?? { best: 0, ok: 0, n: 0, sec: 0, runs: 0 }
    out[i] = { best: Math.max(c.best, best), ok: c.ok + ok, n: c.n + n, sec: c.sec + sec, runs: c.runs + runs }
  }
  return out
}

/** きりのよい目もり（3〜5本） */
export function niceTicks(min: number, max: number, minStep = 0): number[] {
  const span = Math.max(max - min, minStep || 1e-9)
  const raw = span / 3
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(minStep, [1, 2, 5, 10].map((k) => k * mag).find((s) => s >= raw - 1e-9) ?? raw)
  const ticks: number[] = []
  for (let k = Math.floor(min / step + 1e-9); ; k++) {
    ticks.push(Number((k * step).toPrecision(12)))
    if (k * step >= max - 1e-9) break
  }
  if (ticks.length < 2) ticks.push(Number((ticks[0] + step).toPrecision(12)))
  return ticks
}

/** 4:32.1（1分未満は 32.1秒） */
export function fmtMs(ms: number): string {
  const t = Math.round(ms / 100)
  const s = Math.floor(t / 10)
  if (s < 60) return `${s}.${t % 10}秒`
  return `${Math.floor(s / 60)}:${pad(s % 60)}.${t % 10}`
}

/** 1時間20分・12分・40秒 */
export function fmtSpan(sec: number): string {
  if (sec < 60) return `${Math.round(sec)}秒`
  const m = Math.round(sec / 60)
  return m < 60 ? `${m}分` : `${Math.floor(m / 60)}時間${m % 60 ? `${m % 60}分` : ''}`
}
