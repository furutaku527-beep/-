import { describe, expect, it } from 'vitest'
import { FREE_DEFAULT, type FreeOpts, freeKey, freeLabel, freePar } from '../src/content/free'
import {
  type FreeRun,
  addRun,
  bucketsOf,
  dayNo,
  fmtMs,
  fmtSpan,
  mergeDaily,
  mergeFree,
  niceTicks,
  problemScore,
  sumDaily,
  sumFree,
} from '../src/logic/growth'

const at = (d: number, h = 10) => new Date(2026, 11, d, h).getTime()
const run = (o: Partial<FreeRun> = {}): FreeRun => ({ at: at(1), score: 1500, ms: 300000, ok: 10, n: 10, ...o })

describe('スコア', () => {
  it('正解100点＋速さボーナス。速いほど高く、ヒントは50点、不正解は0点', () => {
    expect(problemScore(true, false, 30000, 30000)).toBe(200)
    expect(problemScore(true, false, 15000, 30000)).toBe(300)
    expect(problemScore(true, false, 60000, 30000)).toBe(150)
    expect(problemScore(false, false, 1000, 30000)).toBe(0)
    expect(problemScore(true, true, 1000, 30000)).toBe(50)
    expect(problemScore(false, true, 1000, 30000)).toBe(0)
    expect(Number.isFinite(problemScore(true, false, 0, 30000))).toBe(true)
  })
  it('どの条件にも目安の時間がある', () => {
    const o = (x: Partial<FreeOpts>): FreeOpts => ({ ...FREE_DEFAULT, ...x })
    expect(freePar(o({ digits: 4, terms: 5 }))).toBe(30000)
    for (const x of [o({ kind: 'mul', mul: 'mix' }), o({ kind: 'mul', mul: '1x1' }), o({ kind: 'div', div: 'mix' }), o({ kind: 'div' }), o({ kind: 'kuku' })])
      expect(freePar(x)).toBeGreaterThan(1000)
  })
})

describe('条件ごとの記録', () => {
  it('結果に関係する条件だけで分ける', () => {
    const o = { ...FREE_DEFAULT, digits: 4, terms: 5 }
    expect(freeKey(o)).not.toBe(freeKey({ ...o, count: 20 }))
    expect(freeKey(o)).not.toBe(freeKey({ ...o, ops: 'mix' }))
    // たし算のときは、かけ算・わり算用の設定が変わっても同じ
    expect(freeKey(o)).toBe(freeKey({ ...o, mul: '3x2', zero: true, remainder: true }))
    // 1桁×1桁・商1桁では0が出ないので分けない
    expect(freeKey({ ...o, kind: 'mul', mul: '1x1', zero: true })).toBe(freeKey({ ...o, kind: 'mul', mul: '1x1' }))
    expect(freeKey({ ...o, kind: 'mul', mul: '2x1', zero: true })).not.toBe(freeKey({ ...o, kind: 'mul', mul: '2x1' }))
    expect(freeLabel({ ...o, kind: 'div', div: '1-2', zero: true, remainder: true })).toBe('わり算 ÷1桁・商2桁・あまりあり・0あり・10問')
  })

  it('ハイスコアとベストタイムの更新がわかる', () => {
    const a = addRun(undefined, run(), 'x', true)
    expect(a.outcome).toMatchObject({ prevBest: null, newBest: true, newTime: true })
    const b = addRun(a.record, run({ at: at(1, 11), score: 1400, ms: 280000, ok: 9 }), 'x', false)
    expect(b.outcome).toMatchObject({ prevBest: 1500, newBest: false, newTime: false })
    expect(b.record.bestTimeMs).toBe(300000) // 間違いがあれば、速くてもベストタイムにしない
    const c = addRun(b.record, run({ at: at(2), score: 1700, ms: 270000 }), 'x', true)
    expect(c.outcome).toMatchObject({ prevBest: 1500, newBest: true, prevTimeMs: 300000, newTime: true })
    expect(c.record).toMatchObject({ plays: 3, bestScore: 1700, bestTimeMs: 270000 })
    expect(c.record.top.map((t) => t.score)).toEqual([1700, 1500, 1400])
    expect(c.record.days).toEqual([
      ['2026-12-01', 1500, 19, 20, 580, 2],
      ['2026-12-02', 1700, 10, 10, 270, 1],
    ])
  })

  it('上位は5回、直近は20回まで。日ごとの記録は消えない', () => {
    let rec = addRun(undefined, run({ at: at(1) }), 'x', true).record
    for (let i = 1; i < 400; i++) rec = addRun(rec, run({ at: at(1 + i), score: 1000 + i }), 'x', true).record
    expect([rec.top.length, rec.recent.length, rec.days.length, rec.plays]).toEqual([5, 20, 400, 400])
  })

  it('全部間違えた0点は順位に入らず、ハイスコアにもならない', () => {
    const a = addRun(undefined, run({ score: 0, ok: 0 }), 'x', false)
    expect(a.outcome.newBest).toBe(false)
    expect(a.record.top).toEqual([])
  })
})

describe('バックアップと合わせる', () => {
  it('同じものを何度戻しても二重に数えない。良いほうが残る', () => {
    const a = addRun(undefined, run(), 'x', true).record
    expect(mergeFree(a, a)).toEqual(a)
    const b = addRun(a, run({ at: at(1, 12), score: 1900, ms: 200000 }), 'x', true).record
    expect(mergeFree(a, b)).toEqual(b)
    expect(mergeFree(b, a)).toEqual(b)
    expect(mergeDaily({ d: [5, 4, 60] }, { d: [9, 8, 90], e: [1, 1, 5] })).toEqual({ d: [9, 8, 90], e: [1, 1, 5] })
  })
})

describe('グラフの区切り', () => {
  const today = '2026-12-23'
  it('1か月は毎日、3か月は毎週、1年は毎月。すきまなく今日で終わる', () => {
    for (const [p, unit, n] of [['1m', 'day', 30], ['3m', 'week', 14], ['1y', 'month', 12]] as const) {
      const r = bucketsOf(p, today)
      expect(r.unit).toBe(unit)
      expect(r.buckets.length).toBe(n)
      expect(r.buckets.at(-1)!.to).toBe(dayNo(today))
      for (let i = 1; i < n; i++) expect(r.buckets[i].from).toBe(r.buckets[i - 1].to + 1)
    }
    expect(bucketsOf('1y', today).buckets[0].label).toBe('2026年1月')
    expect(bucketsOf('1m', today).buckets.at(-1)!.label).toBe('12/23（水）')
  })
  it('全期間は最初の記録から、長さに合わせて区切る', () => {
    expect(bucketsOf('all', today, today).buckets.length).toBe(14)
    expect(bucketsOf('all', today, '2026-10-01').unit).toBe('week')
    const long = bucketsOf('all', today, '2024-03-15')
    expect(long.unit).toBe('month')
    expect(long.buckets.length).toBe(34)
    expect(long.buckets[0].label).toBe('2024年3月')
  })
  it('区切りごとにまとめる', () => {
    const { buckets } = bucketsOf('1y', today)
    const s = sumDaily({ '2026-12-01': [10, 9, 100], '2026-12-23': [5, 5, 50], '2026-01-31': [1, 0, 9], '2025-12-31': [99, 99, 9] }, buckets)
    expect(s[11]).toEqual({ n: 15, ok: 14, sec: 150, days: 2 })
    expect(s[0].n).toBe(1)
    const f = sumFree([['2026-12-01', 1500, 9, 10, 300, 1], ['2026-12-02', 1400, 10, 10, 200, 1]], buckets)
    expect(f[11]).toEqual({ best: 1500, ok: 19, n: 20, sec: 500, runs: 2 })
    expect(f[5]).toBe(null)
  })
  it('目もりは記録の範囲をおおう', () => {
    for (const [a, b] of [[0, 1], [0, 37], [1480, 2310], [12.4, 12.4], [97, 100], [0, 0.4]]) {
      const t = niceTicks(a, b)
      expect(t[0]).toBeLessThanOrEqual(a)
      expect(t.at(-1)!).toBeGreaterThanOrEqual(b - 1e-6)
      expect(t.length).toBeGreaterThanOrEqual(2)
      expect(t.length).toBeLessThanOrEqual(6)
    }
  })
  it('時間の表示', () => {
    expect([fmtMs(272100), fmtMs(9960), fmtMs(59990), fmtSpan(40), fmtSpan(720), fmtSpan(4800), fmtSpan(3600)]).toEqual([
      '4:32.1', '10.0秒', '1:00.0', '40秒', '12分', '1時間20分', '1時間',
    ])
  })
})
