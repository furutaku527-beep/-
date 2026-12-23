import { describe, expect, it } from 'vitest'
import {
  IMAGE_BOARD,
  IMAGE_KINDS,
  clampLevel,
  hasCarry,
  levelCount,
  levelText,
  makeImageProblem,
  stepLevel,
} from '../src/content/image'
import { type BackupState, decodeBackup, encodeBackup, makeBackup, mergeBackup } from '../src/logic/backup'

describe('イメージ練習の問題', () => {
  it('どのレベルでも、途中の数が負にならず盤に収まる', () => {
    for (const kind of IMAGE_KINDS)
      for (let lv = 1; lv <= levelCount(kind); lv++)
        for (let n = 0; n < 40; n++) {
          const p = makeImageProblem(kind, lv)
          let total = 0
          for (const t of p.terms) {
            total += t
            expect(total).toBeGreaterThanOrEqual(0)
            expect(total).toBeLessThan(10 ** IMAGE_BOARD.rods)
          }
          expect(total).toBe(p.answer)
        }
  })

  it('直前と同じ答えは出ない', () => {
    for (let n = 0; n < 200; n++) expect(makeImageProblem('read', 1, 5).answer).not.toBe(5)
  })

  it('「繰り上がりなし」のレベルには繰り上がりが出ず、次のレベルには必ず出る', () => {
    for (let n = 0; n < 200; n++) {
      const [a, b] = makeImageProblem('calc', 1).terms
      expect(hasCarry(a, b)).toBe(false)
      const [c, d] = makeImageProblem('calc', 2).terms
      expect(hasCarry(c, d)).toBe(true)
    }
    expect(levelText('calc', 1)).toContain('繰り上がりなし')
  })

  it('繰り上がり・繰り下がりの判定', () => {
    expect(hasCarry(27, 5)).toBe(true)
    expect(hasCarry(24, 5)).toBe(false)
    expect(hasCarry(32, -5)).toBe(true)
    expect(hasCarry(37, -25)).toBe(false)
  })

  it('保存された値がおかしくても、あるレベルに収まる', () => {
    expect(clampLevel('read', 0)).toBe(1)
    expect(clampLevel('read', 999)).toBe(levelCount('read'))
    expect(clampLevel('read', NaN)).toBe(1)
  })
})

describe('レベルの上げ下げ', () => {
  const run = (level: number, answers: [ok: boolean, helped?: boolean][]) => {
    let s = { level, streak: 0 }
    for (const [ok, helped] of answers) s = stepLevel('read', s, ok, !!helped)
    return s.level
  }
  it('3問続けて正解で上がり、2問続けて間違えると下がる', () => {
    expect(run(3, [[true], [true]])).toBe(3)
    expect(run(3, [[true], [true], [true]])).toBe(4)
    expect(run(3, [[false]])).toBe(3)
    expect(run(3, [[false], [false]])).toBe(2)
    expect(run(3, [[true], [true], [false], [true], [true]])).toBe(3)
  })
  it('もう一度見て正解したぶんは数えないが、連続は切れない', () => {
    expect(run(3, [[true, true], [true, true], [true, true]])).toBe(3)
    expect(run(3, [[true], [true, true], [true], [true]])).toBe(4)
  })
  it('一番上と一番下からははみ出さない', () => {
    expect(run(1, [[false], [false], [false]])).toBe(1)
    expect(run(levelCount('read'), [[true], [true], [true]])).toBe(levelCount('read'))
  })
})

describe('イメージ練習の記録のバックアップ', () => {
  const base: BackupState = { progress: {}, tech: {}, streakDays: [], lastLesson: {}, exams: {}, image: {}, daily: {}, free: {} }
  const rec = { level: 5, best: 4, played: 30, correct: 24 }
  it('引き継ぎコードに入り、多く練習したほうを残して合わさる', () => {
    const back = decodeBackup(encodeBackup(makeBackup({ ...base, image: { read: rec } }))).state
    expect(back.image).toEqual({ read: rec })
    const cur = { ...base, image: { read: { level: 2, best: 6, played: 10, correct: 9 } } }
    expect(mergeBackup(cur, back).image).toEqual({ read: { ...rec, best: 6 } })
  })
  it('前のバージョンのコード（イメージ練習なし）を戻しても今の記録が消えない', () => {
    const { image: _, ...oldState } = base
    const old = decodeBackup(encodeBackup({ ...makeBackup(base), state: oldState as BackupState })).state
    expect(mergeBackup({ ...base, image: { read: rec } }, old).image).toEqual({ read: rec })
  })
})
