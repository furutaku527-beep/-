import { describe, expect, it } from 'vitest'
import { type BackupState, decodeBackup, encodeBackup, makeBackup, mergeBackup, summarize } from '../src/logic/backup'

const P = (o: Partial<BackupState['progress'][string]> = {}) => ({
  explained: false,
  guided: 0,
  practiced: 0,
  passed: false,
  stars: 0,
  bestScore: 0,
  bestTimeMs: null,
  ...o,
})

const sample: BackupState = {
  progress: { a1: P({ explained: true, guided: 3, practiced: 12, passed: true, stars: 2, bestScore: 10, bestTimeMs: 50000 }), a2: P({ guided: 1 }) },
  tech: { 'add.f': { ok: 5, ng: 2 } },
  streakDays: ['2026-12-1', '2026-12-2'],
  lastLesson: { A: 'a2' },
  exams: { '10': { attempts: 2, bestScore: 130, bestTimeMs: 900000, passed: '9級', recent: [{ score: 130, timed: true, date: '2026-12-2' }] } },
  image: { read: { level: 4, best: 3, played: 20, correct: 16 } },
  daily: { '2026-12-02': [20, 18, 240.5] },
  free: {
    'calc:4-5-mix:10': {
      v: 2,
      label: '4桁・5口・加減算・10問',
      plays: 1,
      bestScore: 2010,
      bestTimeMs: 297000,
      top: [{ at: 5, score: 2010, ms: 297000, ok: 10, n: 10 }],
      recent: [{ at: 5, score: 2010, ms: 297000, ok: 10, n: 10 }],
      days: [['2026-12-02', 2010, 10, 10, 297, 1]],
    },
  },
}

describe('バックアップ', () => {
  it('引き継ぎコードで書き出して読み戻せる（日本語を含む）', () => {
    const code = encodeBackup(makeBackup(sample))
    expect(code.startsWith('SOROBAN1:')).toBe(true)
    const back = decodeBackup(code)
    expect(back.state).toEqual(sample)
    // 改行や空白が混ざっても読める
    const broken = code.slice(0, 30) + '\n  ' + code.slice(30)
    expect(decodeBackup(broken).state).toEqual(sample)
  })

  it('JSONのファイルも読める／ちがう中身はエラー', () => {
    expect(decodeBackup(JSON.stringify(makeBackup(sample))).state).toEqual(sample)
    expect(() => decodeBackup('hello')).toThrow()
  })
  it('iPhone で貼り付けたときに先頭が小文字・全角コロン・前後に文字があっても読める', () => {
    const code = encodeBackup(makeBackup(sample))
    const body = code.slice('SOROBAN1:'.length)
    expect(decodeBackup('soroban1:' + body).state).toEqual(sample)
    expect(decodeBackup('Soroban1：' + body).state).toEqual(sample)
    expect(decodeBackup('引き継ぎコード\n' + code + '\n')).toBeTruthy()
    expect(decodeBackup('\u200B' + code.slice(0, 40) + '\n' + code.slice(40)).state).toEqual(sample)
    expect(() => decodeBackup('SOROBAN1:!!!')).toThrow()
    expect(() => decodeBackup('{"app":"other"}')).toThrow()
  })

  it('戻しても今の記録は減らない（良い方が残る）', () => {
    const now: BackupState = {
      progress: { a1: P({ explained: true, guided: 4, practiced: 5, stars: 1, passed: true, bestScore: 9, bestTimeMs: 40000 }), a3: P({ practiced: 2 }) },
      tech: { 'add.f': { ok: 1, ng: 0 }, 'add.t': { ok: 3, ng: 1 } },
      streakDays: ['2026-12-2', '2026-12-3'],
      lastLesson: { A: 'a3' },
      exams: {},
      image: {},
      daily: {},
      free: {},
    }
    const m = mergeBackup(now, sample)
    expect(m.progress.a1).toEqual(P({ explained: true, guided: 4, practiced: 12, passed: true, stars: 2, bestScore: 10, bestTimeMs: 40000 }))
    expect(m.progress.a2.guided).toBe(1)
    expect(m.progress.a3.practiced).toBe(2)
    expect(m.tech['add.f']).toEqual({ ok: 5, ng: 2 })
    expect(m.tech['add.t']).toEqual({ ok: 3, ng: 1 })
    expect(m.streakDays.sort()).toEqual(['2026-12-1', '2026-12-2', '2026-12-3'])
    expect(m.lastLesson.A).toBe('a3')
    expect(m.exams['10'].passed).toBe('9級')
    // 空の状態（入れ直した直後）に戻すと、そのまま復元される
    const empty: BackupState = { progress: {}, tech: {}, streakDays: [], lastLesson: {}, exams: {}, image: {}, daily: {}, free: {} }
    expect(mergeBackup(empty, sample)).toEqual(sample)
    expect(summarize(sample)).toEqual({ lessons: 2, passed: 1, stars: 2, days: 2 })
  })
})
