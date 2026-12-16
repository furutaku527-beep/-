import { describe, expect, it } from 'vitest'
import { digitsFromValue } from '../src/logic/board'
import { techKeysOf, type TechKey } from '../src/logic/planner'
import { checkBoard, numericAnswer, planOf, usesBoard } from '../src/logic/problems'
import { ALL_LESSONS, lessonById } from '../src/content'
import { countOf, type Mode } from '../src/content/types'
import { planCalc } from '../src/logic/planner'

const MODES: Mode[] = ['guided', 'practice', 'test']

describe('全レッスンの問題生成', { timeout: 30000 }, () => {
  for (const lesson of ALL_LESSONS) {
    it(`${lesson.id} ${lesson.title}`, () => {
      for (let round = 0; round < 15; round++) {
        for (const mode of MODES) {
          for (let i = 0; i < countOf(lesson, mode); i++) {
            const p = lesson.gen(mode, i, Math.random)
            if (!usesBoard(p)) {
              expect(Number.isFinite(numericAnswer(p))).toBe(true)
              continue
            }
            const plan = planOf(p, lesson.board)!
            expect(plan).not.toBeNull()
            expect(checkBoard(p, lesson.board, plan.final)).toBe(true)
            if (p.kind === 'calc') expect(numericAnswer(p)).toBeGreaterThanOrEqual(0)
          }
        }
      }
    })
  }

  it('お手本（スライドのデモ）がすべて盤に収まる', () => {
    for (const lesson of ALL_LESSONS) {
      for (const s of lesson.slides) {
        if (s.demo) {
          const plan = planOf(s.demo, lesson.board)
          expect(plan, `${lesson.id} ${s.title}`).not.toBeNull()
          if (s.preset && s.demo.kind === 'calc') {
            planCalc(s.demo.terms.slice(1), lesson.board, digitsFromValue(s.demo.terms[0], lesson.board))
          }
        }
        if (s.show !== undefined) digitsFromValue(s.show, lesson.board)
      }
    }
  })
})

/** レッスンの狙いの技法が出ているか（必須）／まだ習っていない技法が出ていないか */
const TARGET: Record<string, { must: TechKey; never: TechKey[] }> = {
  a4: { must: 'add.d1', never: ['add.d5', 'add.f', 'add.t'] },
  a5: { must: 'add.d5', never: ['add.f', 'add.t'] },
  a6: { must: 'add.f', never: ['add.t', 'add.tf'] },
  a7: { must: 'add.t', never: ['add.tf', 'add.chain'] },
  a8: { must: 'add.tf', never: ['add.chain'] },
  a9: { must: 'add.chain', never: ['sub.d1'] },
  a10: { must: 'sub.d5', never: ['sub.f', 'sub.t'] },
  a11: { must: 'sub.f', never: ['sub.t'] },
  a12: { must: 'sub.t', never: ['sub.tf', 'sub.chain'] },
  a13: { must: 'sub.tf', never: ['sub.chain'] },
  a14: { must: 'sub.chain', never: ['add.d1'] },
}

describe('レッスンごとの技法', { timeout: 30000 }, () => {
  for (const [id, t] of Object.entries(TARGET)) {
    it(`${id} は ${t.must} を練習する`, () => {
      const lesson = lessonById(id)!
      let hit = 0
      let total = 0
      for (let i = 0; i < 60; i++) {
        const p = lesson.gen('test', 9, Math.random)
        if (p.kind !== 'calc') continue
        const keys = techKeysOf(planOf(p, lesson.board)!)
        total++
        if (keys.has(t.must)) hit++
        for (const n of t.never) expect(keys.has(n), `${id}: ${p.terms.join(',')}`).toBe(false)
      }
      expect(hit / total).toBeGreaterThan(0.95)
    })
  }
})
