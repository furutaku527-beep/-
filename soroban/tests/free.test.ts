import { describe, expect, it } from 'vitest'
import { DIV_OPTS, FREE_DEFAULT, type FreeOpts, MUL_OPTS, freeBoard, freeProblem } from '../src/content/free'
import { sameDigits } from '../src/logic/board'
import { checkBoard, expectedDigits, numericAnswer, planOf } from '../src/logic/problems'

/** 決まった乱数（テストを毎回同じにする） */
function seeded(seed: number) {
  let x = seed
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648
    return x / 2147483648
  }
}

function checkAll(o: FreeOpts) {
  const rng = seeded(7)
  const spec = freeBoard(o)
  for (let i = 0; i < 60; i++) {
    const p = freeProblem(o, i, rng)
    if (p.kind === 'quiz') continue
    const plan = planOf(p, spec)!
    expect(plan).not.toBeNull()
    // お手本の最後の盤面が正解の形になっていて、盤に収まっている
    const want = expectedDigits(p, spec)
    expect(sameDigits(plan.final, want)).toBe(true)
    expect(checkBoard(p, spec, want)).toBe(true)
  }
}

describe('フリー練習', () => {
  it('かけ算：どの桁数でもお手本どおりに解ける', () => {
    for (const { v } of MUL_OPTS) {
      checkAll({ ...FREE_DEFAULT, kind: 'mul', mul: v, zero: false })
      checkAll({ ...FREE_DEFAULT, kind: 'mul', mul: v, zero: true })
    }
  })
  it('かけ算：桁数どおりの問題が出る', () => {
    const rng = seeded(3)
    for (let i = 0; i < 30; i++) {
      const p = freeProblem({ ...FREE_DEFAULT, kind: 'mul', mul: '3x2' }, i, rng)
      expect(p.kind).toBe('mul')
      if (p.kind === 'mul') {
        expect(String(p.a)).toHaveLength(3)
        expect(String(p.b)).toHaveLength(2)
      }
    }
  })
  it('わり算：どの桁数でも、あまり・0ありでも解ける', () => {
    for (const { v } of DIV_OPTS)
      for (const remainder of [false, true])
        for (const zero of [false, true]) checkAll({ ...FREE_DEFAULT, kind: 'div', div: v, remainder, zero })
  })
  it('わり算：あまりなしなら割り切れる', () => {
    const rng = seeded(11)
    for (let i = 0; i < 40; i++) {
      const p = freeProblem({ ...FREE_DEFAULT, kind: 'div', div: 'mix', remainder: false }, i, rng)
      if (p.kind === 'div') expect(p.a % p.b).toBe(0)
    }
  })
  it('九九クイズ：まぜると九九とわり算九九が両方出る', () => {
    const rng = seeded(5)
    const prompts = Array.from({ length: 10 }, (_, i) => freeProblem({ ...FREE_DEFAULT, kind: 'kuku', kuku: 'mix' }, i, rng))
    expect(prompts.some((p) => p.kind === 'quiz' && p.prompt.includes('×'))).toBe(true)
    expect(prompts.some((p) => p.kind === 'quiz' && p.prompt.includes('÷'))).toBe(true)
    for (const p of prompts) expect(Number.isInteger(numericAnswer(p))).toBe(true)
  })
  it('たし算・ひき算はこれまでどおり', () => {
    checkAll({ ...FREE_DEFAULT, kind: 'calc', digits: 3, terms: 5, ops: 'mix' })
  })
})
