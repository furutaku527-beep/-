import { describe, expect, it } from 'vitest'
import { lessonById } from '../src/content'
import { EMPTY_PROGRESS, continueLesson, isUnlocked, lessonPercent, stepStatus } from '../src/store'
import { beadAction } from '../src/logic/board'

const a4 = lessonById('a4')!

describe('レッスンの進み具合', () => {
  it('何もしていなければ0%、全部終われば100%', () => {
    expect(lessonPercent(a4, EMPTY_PROGRESS)).toBe(0)
    expect(
      lessonPercent(a4, { ...EMPTY_PROGRESS, explained: true, guided: 3, practiced: 10, passed: true, bestScore: 10 }),
    ).toBe(100)
  })
  it('段階ごとに25%ずつ、練習・テストは途中も反映', () => {
    expect(lessonPercent(a4, { ...EMPTY_PROGRESS, explained: true })).toBe(25)
    const s = stepStatus(a4, { ...EMPTY_PROGRESS, practiced: 5, bestScore: 7 })
    expect(s.practice).toBe(0.5)
    expect(s.test).toBeCloseTo(0.7)
    // 不合格のテストは満点扱いにしない
    expect(stepStatus(a4, { ...EMPTY_PROGRESS, bestScore: 10 }).test).toBeLessThan(1)
  })
  it('合格しなくても全レッスンを選べる', () => {
    expect(isUnlocked()).toBe(true)
  })
  it('つづきから：前回のレッスン、終わっていれば次', () => {
    expect(continueLesson('A', {}, undefined)?.id).toBe('a1')
    expect(continueLesson('A', {}, 'a5')?.id).toBe('a5')
    const done = { ...EMPTY_PROGRESS, explained: true, guided: 3, practiced: 10, passed: true, bestScore: 10 }
    expect(continueLesson('A', { a5: done }, 'a5')?.id).toBe('a6')
  })
})

describe('スワイプ操作', () => {
  it('上へ弾く＝入れる、下へ弾く＝払う', () => {
    expect(beadAction(0, 'e', 2, 'up')).toBe(3)
    expect(beadAction(3, 'e', 1, 'down')).toBe(1)
    expect(beadAction(3, 'e', 3, 'down')).toBe(3) // 離れている珠を下へ → 変化なし
    expect(beadAction(2, 'h', 0, 'down')).toBe(7)
    expect(beadAction(7, 'h', 0, 'up')).toBe(2)
    expect(beadAction(7, 'h', 0, 'down')).toBe(7)
  })
})
