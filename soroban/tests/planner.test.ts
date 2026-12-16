import { describe, expect, it } from 'vitest'
import {
  applyMove,
  digitsFromValue,
  sameDigits,
  tapBead,
  valueFromDigits,
  type BoardSpec,
} from '../src/logic/board'
import {
  divFinal,
  planCalc,
  planDiv,
  planMul,
  planSet,
  planStates,
  techKeysOf,
  type Plan,
} from '../src/logic/planner'

const B5: BoardSpec = { rods: 5, unit: 0 }
const B9: BoardSpec = { rods: 9, unit: 0 }
const D9: BoardSpec = { rods: 9, unit: 3 }

/** 各移動の from が実際の盤面と一致し、1桁の状態として正しいか */
function assertConsistent(plan: Plan) {
  let cur = plan.start.slice()
  for (const s of plan.steps) {
    for (const m of s.moves) {
      const d = cur[m.rod]
      const now = m.part === 'h' ? (d >= 5 ? 1 : 0) : d % 5
      expect(now).toBe(m.from)
      expect(m.from).not.toBe(m.to)
      if (m.part === 'h') expect([0, 1]).toContain(m.to)
      else expect(m.to).toBeGreaterThanOrEqual(0)
      if (m.part === 'e') expect(m.to).toBeLessThanOrEqual(4)
      cur = applyMove(cur, m)
    }
  }
  expect(sameDigits(cur, plan.final)).toBe(true)
}

function keys(terms: number[], spec = B5) {
  return [...techKeysOf(planCalc(terms, spec))].sort()
}

describe('珠のタップ', () => {
  it('5珠はトグル', () => {
    expect(tapBead(3, 'h')).toBe(8)
    expect(tapBead(8, 'h')).toBe(3)
  })
  it('1珠は「その珠まで」まとめて動く', () => {
    expect(tapBead(0, 'e', 2)).toBe(3) // 離れている3つ目 → 3つ入る
    expect(tapBead(3, 'e', 1)).toBe(1) // 入っている2つ目 → そこから下が離れる
    expect(tapBead(7, 'e', 0)).toBe(5)
    expect(tapBead(5, 'e', 3)).toBe(9)
  })
})

describe('技法の判定', () => {
  it('直接（1珠・5珠）', () => {
    expect(keys([1, 3])).toEqual(['add.d1'])
    expect(keys([6, 2])).toEqual(['add.d1'])
    expect(keys([2, 6])).toEqual(['add.d5'])
  })
  it('5の補数', () => {
    expect(keys([3, 4])).toEqual(['add.f'])
    expect(keys([4, 1])).toEqual(['add.f'])
    expect(keys([7, -3])).toEqual(['sub.f'])
  })
  it('10の補数', () => {
    expect(keys([9, 3])).toEqual(['add.d1', 'add.t'])
    expect(keys([12, -3])).toEqual(['sub.d1', 'sub.t'])
  })
  it('合わせ技（5と10）', () => {
    expect(keys([5, 6])).toEqual(['add.d1', 'add.tf'])
    expect(keys([13, -6])).toEqual(['sub.d1', 'sub.tf'])
  })
  it('連続繰り上がり・繰り下がり', () => {
    expect(keys([99, 1])).toContain('add.chain')
    expect(keys([100, -1])).toContain('sub.chain')
    expect(keys([84, 6])).not.toContain('add.chain')
    expect(keys([94, 6])).toContain('add.chain')
  })
  it('繰り上がりが4の桁に入ると5の補数', () => {
    expect(keys([49, 1])).toEqual(['add.f', 'add.t'])
  })
})

// ランダム検証は件数が多いので、CIの遅いマシンでも落ちないよう時間に余裕を持たせる
describe('プランの正しさ（ランダム）', { timeout: 30000 }, () => {
  it('見取り算の答えが合い、移動が矛盾しない', () => {
    for (let i = 0; i < 1000; i++) {
      const terms = [Math.floor(Math.random() * 9999)]
      let total = terms[0]
      for (let k = 0; k < 4; k++) {
        const v = Math.floor(Math.random() * 9999)
        const sign = Math.random() < 0.5 && v <= total ? -1 : 1
        terms.push(sign * v)
        total += sign * v
      }
      const plan = planCalc(terms, B9)
      assertConsistent(plan)
      expect(valueFromDigits(plan.final, 0)).toBe(total)
    }
  })
  it('置くプラン', () => {
    for (const v of [0, 7, 30205, 99999]) {
      const plan = planSet(v, B5)
      assertConsistent(plan)
      expect(valueFromDigits(plan.final, 0)).toBe(v)
    }
  })
  it('かけ算（両落とし）', () => {
    for (let i = 0; i < 800; i++) {
      const a = 1 + Math.floor(Math.random() * 999)
      const b = 1 + Math.floor(Math.random() * 99)
      const plan = planMul(a, b, B9)
      assertConsistent(plan)
      expect(valueFromDigits(plan.final, 0)).toBe(a * b)
    }
  })
  it('わり算（商除法）', () => {
    for (let i = 0; i < 800; i++) {
      const b = 2 + Math.floor(Math.random() * 97)
      const a = b + Math.floor(Math.random() * 9999)
      const plan = planDiv(a, b, D9)
      assertConsistent(plan)
      expect(sameDigits(plan.final, divFinal(a, b, D9))).toBe(true)
      expect(valueFromDigits(plan.final, 3)).toBe(Math.floor(a / b))
    }
  })
  it('商の立て方（2つ左／1つ左）', () => {
    const p1 = planDiv(84, 4, D9)
    expect(p1.steps.some((s) => s.caption.includes('2つ左'))).toBe(true)
    const p2 = planDiv(56, 7, D9)
    expect(p2.steps.some((s) => s.caption.includes('1つ左'))).toBe(true)
    expect(valueFromDigits(p2.final, 3)).toBe(8)
  })
})

describe('途中状態', () => {
  it('最後の状態は答え', () => {
    const plan = planCalc([37, 48], B5)
    const states = planStates(plan)
    expect(sameDigits(states[states.length - 1].digits, digitsFromValue(85, B5))).toBe(true)
  })
})
