import { describe, expect, it } from 'vitest'
import { type Digits, applyMove, digitsFromValue, emptyDigits } from '../src/logic/board'
import { boardAnswerText, diagnose, diagnosisLines } from '../src/logic/mistake'
import { planCalc, planDiv, planStates } from '../src/logic/planner'

const B5 = { rods: 5, unit: 0 }
const D9 = { rods: 9, unit: 3 }

/** お手本どおりに k 手だけ動かしたときの盤面の記録 */
function followPlan(plan: ReturnType<typeof planCalc>, k: number): Digits[] {
  const out: Digits[] = [plan.start]
  let cur = plan.start
  let n = 0
  for (const s of plan.steps)
    for (const m of s.moves) {
      if (n++ >= k) return out
      cur = applyMove(cur, m)
      out.push(cur)
    }
  return out
}

const set = (d: Digits, rod: number, v: number) => d.map((x, r) => (r === rod ? v : x))

describe('つまずいたところの判定', () => {
  const plan = planCalc([6, 7], B5) // 6 を置いて ＋7（10の補数）
  const states = planStates(plan)
  const placed6 = digitsFromValue(6, B5)
  const firstSix = states.findIndex((s) => s.digits.every((d, r) => d === placed6[r]))

  it('＋7で一の位に直接足そうとした（10の補数を使っていない）', () => {
    const hist = followPlan(plan, firstSix)
    const wrong = set(hist[hist.length - 1], 0, 9) // 6 → 9 にしてしまう
    const d = diagnose(plan, [...hist, wrong], B5)!
    expect(d.kind).toBe('wrong')
    expect(d.step!.head).toMatch(/7/)
    expect(d.changes[0]).toMatchObject({ rod: 0, from: 6, to: 9, expected: 3 })
    expect(d.missing.map((c) => c.rod)).toContain(1) // 十の位に1を入れていない
    const lines = diagnosisLines(d)
    expect(lines.join('\n')).toMatch(/十の位/)
  })

  it('途中で止まった（繰り上がりの1を入れていない）', () => {
    const all = planStates(plan).length - 1
    const hist = followPlan(plan, all - 1) // 最後の1手（十の位に1）だけしていない
    const d = diagnose(plan, hist, B5)!
    expect(d.kind).toBe('stopped')
    expect(d.missing).toMatchObject([{ rod: 1, from: 0, expected: 1 }])
    const lines = diagnosisLines(d)
    expect(lines[0]).toMatch(/途中/)
    expect(lines[1]).toMatch(/十の位を 0 → 1 にするのを忘れています/)
  })

  it('一度正解になったあとで動かした', () => {
    const hist = followPlan(plan, 99)
    const d = diagnose(plan, [...hist, set(hist[hist.length - 1], 2, 1)], B5)!
    expect(d.kind).toBe('after')
  })

  it('珠を入れる順番がちがっても、区切りで同じなら合っている扱い', () => {
    // 6 を「1珠1つ→5珠」の順に置いてから、まちがえる
    const a = emptyDigits(5)
    const h = [a, set(a, 0, 1), set(a, 0, 6), set(a, 0, 9)]
    const d = diagnose(plan, h, B5)!
    expect(d.kind).toBe('wrong')
    expect(d.changes[0]).toMatchObject({ from: 6, to: 9 })
  })

  it('盤に置いた答えを読む（わり算のあまりも）', () => {
    const p = { kind: 'div' as const, a: 47, b: 6 }
    const plan = planDiv(47, 6, D9)
    expect(boardAnswerText(p, D9, plan.final)).toBe('7 あまり 5')
    expect(boardAnswerText({ kind: 'calc', terms: [1] }, B5, digitsFromValue(1234, B5))).toBe('1,234')
    expect(boardAnswerText({ kind: 'calc', terms: [1] }, B5, emptyDigits(5))).toMatch(/何も/)
  })
})
