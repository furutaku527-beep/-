import { describe, expect, it } from 'vitest'
import { lessonById } from '../src/content'
import { GRADES, makeExam, passedGrade } from '../src/content/kentei'
import { digitCount } from '../src/logic/board'
import { checkBoard, numericAnswer, planOf } from '../src/logic/problems'
import { digitPlan } from '../src/logic/generator'

describe('模擬検定の問題が検定の形になっている', { timeout: 30000 }, () => {
  for (const g of GRADES) {
    it(`${g.name}`, () => {
      for (let round = 0; round < 6; round++) {
        const items = makeExam(g)
        const count = (s: string) => items.filter((it) => it.section === s).length
        expect(count('mitori')).toBe(g.mitori.count)
        expect(count('mul')).toBe(g.mul.count)
        expect(count('div')).toBe(g.div?.count ?? 0)
        const total = items.reduce((a, it) => a + it.points, 0)
        expect(total).toBe(g.total)

        for (const it of items) {
          const plan = planOf(it.problem, it.board)!
          expect(plan).not.toBeNull()
          expect(checkBoard(it.problem, it.board, plan.final)).toBe(true)
          const p = it.problem
          if (p.kind === 'calc') {
            expect(p.terms.length).toBe(g.mitori.terms)
            const lens = p.terms.map((t) => digitCount(Math.abs(t)))
            for (const l of lens) {
              expect(l).toBeGreaterThanOrEqual(g.mitori.digits[0])
              expect(l).toBeLessThanOrEqual(g.mitori.digits[1])
            }
            if (g.mitori.chars) expect(lens.reduce((a, b) => a + b, 0)).toBe(g.mitori.chars)
            const minus = p.terms.filter((t) => t < 0).length
            if (it.no - 1 < g.mitori.mixedFrom) expect(minus).toBe(0)
            let run = 0
            for (const t of p.terms) {
              run += t
              expect(run).toBeGreaterThanOrEqual(0)
            }
          } else if (p.kind === 'mul') {
            const pair = [digitCount(p.a), digitCount(p.b)]
            expect(g.mul.combos.some(([a, b]) => a === pair[0] && b === pair[1])).toBe(true)
          } else if (p.kind === 'div') {
            expect(p.a % p.b).toBe(0)
            const pair = [digitCount(p.b), digitCount(numericAnswer(p))]
            expect(g.div!.combos.some(([b, q]) => b === pair[0] && q === pair[1])).toBe(true)
          } else {
            throw new Error('unexpected problem kind')
          }
        }
      }
    })
  }

  it('後半の見取算には引き算が入る', () => {
    for (const g of GRADES) {
      let withMinus = 0
      let mixed = 0
      for (let r = 0; r < 10; r++) {
        for (const it of makeExam(g)) {
          if (it.problem.kind !== 'calc' || it.no - 1 < g.mitori.mixedFrom) continue
          mixed++
          if (it.problem.terms.some((t) => t < 0)) withMinus++
        }
      }
      expect(withMinus / mixed).toBeGreaterThan(0.9)
    }
  })

  it('字数の割り振り', () => {
    for (let i = 0; i < 200; i++) {
      const lens = digitPlan({ terms: 10, digits: [2, 4], chars: 30, minus: 0 })
      expect(lens.reduce((a, b) => a + b, 0)).toBe(30)
      expect(Math.min(...lens)).toBeGreaterThanOrEqual(2)
      expect(Math.max(...lens)).toBeLessThanOrEqual(4)
    }
  })

  it('合格判定（9・10級は点数で判定）', () => {
    const g = GRADES.find((x) => x.key === '10')!
    expect(passedGrade(g, 200)).toBe('9級')
    expect(passedGrade(g, 120)).toBe('9級')
    expect(passedGrade(g, 119)).toBe('10級')
    expect(passedGrade(g, 60)).toBe('10級')
    expect(passedGrade(g, 55)).toBe(null)
    const g6 = GRADES.find((x) => x.key === '6')!
    expect(passedGrade(g6, 210)).toBe('6級')
    expect(passedGrade(g6, 205)).toBe(null)
  })

  it('準備レッスンがすべて存在する', () => {
    for (const g of GRADES) for (const id of g.prereq) expect(lessonById(id), id).toBeDefined()
  })
})
