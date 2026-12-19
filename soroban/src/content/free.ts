/**
 * フリー練習：自分で条件を決めて解く問題
 */
import type { BoardSpec } from '../logic/board'
import { type Rng, genCalc, genDiv, genDivKuku, genKuku, genMul } from '../logic/generator'
import type { Problem } from '../logic/problems'
import { ALL_TECHS } from './courseA'

const B5: BoardSpec = { rods: 5, unit: 0 }

/** 答えが入る桁数＋1本の盤（最低5本）。軸が少ないほど珠が大きく弾きやすい */
export function boardFor(digits: number, terms: number): BoardSpec {
  const max = terms * (10 ** digits - 1)
  return { rods: Math.max(5, String(max).length + 1), unit: 0 }
}

export type FreeKind = 'calc' | 'mul' | 'div' | 'kuku'

export interface FreeOpts {
  kind: FreeKind
  // たし算・ひき算
  digits: number
  terms: number
  ops: 'add' | 'mix'
  // かけ算：かけられる数×かける数の桁数（'mix' はいろいろ）
  mul: string
  // わり算：割る数の桁数・商の桁数（'mix' はいろいろ）
  div: string
  zero: boolean
  remainder: boolean
  // 九九
  kuku: 'mul' | 'div' | 'mix'
  count: number
}

export const FREE_DEFAULT: FreeOpts = {
  kind: 'calc',
  digits: 1,
  terms: 3,
  ops: 'add',
  mul: '2x1',
  div: '1-2',
  zero: false,
  remainder: false,
  kuku: 'mul',
  count: 10,
}

export const MUL_OPTS = [
  { v: '1x1', t: '1桁×1桁' },
  { v: '2x1', t: '2桁×1桁' },
  { v: '3x1', t: '3桁×1桁' },
  { v: '4x1', t: '4桁×1桁' },
  { v: '2x2', t: '2桁×2桁' },
  { v: '3x2', t: '3桁×2桁' },
  { v: '2x3', t: '2桁×3桁' },
  { v: 'mix', t: 'いろいろ' },
]
export const MUL_MIX = ['2x1', '3x1', '2x2', '3x2', '4x1', '2x3']

export const DIV_OPTS = [
  { v: '1-1', t: '÷1桁・商1桁' },
  { v: '1-2', t: '÷1桁・商2桁' },
  { v: '1-3', t: '÷1桁・商3桁' },
  { v: '2-1', t: '÷2桁・商1桁' },
  { v: '2-2', t: '÷2桁・商2桁' },
  { v: 'mix', t: 'いろいろ' },
]
export const DIV_MIX = ['1-2', '1-3', '2-1', '2-2']

const B7: BoardSpec = { rods: 7, unit: 0 }
const D9: BoardSpec = { rods: 9, unit: 3 }

export function freeTitle(o: FreeOpts): string {
  if (o.kind === 'mul') return `かけ算 ${MUL_OPTS.find((x) => x.v === o.mul)?.t ?? ''}`
  if (o.kind === 'div') return `わり算 ${DIV_OPTS.find((x) => x.v === o.div)?.t ?? ''}`
  if (o.kind === 'kuku') return o.kuku === 'mul' ? '九九' : o.kuku === 'div' ? 'わり算九九' : '九九・わり算九九'
  return `${o.digits}桁・${o.terms}口・${o.ops === 'add' ? '足し算' : '加減算'}`
}

export function freeBoard(o: FreeOpts): BoardSpec {
  if (o.kind === 'mul') return B7
  if (o.kind === 'div') return D9
  if (o.kind === 'kuku') return B5
  return boardFor(o.digits, o.terms)
}

export function freeProblem(o: FreeOpts, i: number, rng: Rng = Math.random): Problem {
  switch (o.kind) {
    case 'mul': {
      const key = o.mul === 'mix' ? MUL_MIX[i % MUL_MIX.length] : o.mul
      const [a, b] = key.split('x').map(Number)
      // 1桁×1桁は0を入れようがないので、0のありなしは2桁以上のとき
      return genMul({ a, b, zero: o.zero && a + b > 2 && rng() < 0.5 }, rng)
    }
    case 'div': {
      const key = o.div === 'mix' ? DIV_MIX[i % DIV_MIX.length] : o.div
      const [b, q] = key.split('-').map(Number)
      return genDiv({ b, q, zero: o.zero && q >= 2 && rng() < 0.5, remainder: o.remainder && rng() < 0.6 }, D9, rng)
    }
    case 'kuku': {
      const div = o.kuku === 'div' || (o.kuku === 'mix' && i % 2 === 1)
      return div ? genDivKuku(rng) : genKuku(rng)
    }
    default:
      return genCalc(
        {
          terms: [o.terms, o.terms],
          digits: [Math.max(1, o.digits - 1), o.digits],
          firstDigits: [o.digits, o.digits],
          ops: o.ops,
          allow: ALL_TECHS,
        },
        boardFor(o.digits, o.terms),
        rng,
      )
  }
}
