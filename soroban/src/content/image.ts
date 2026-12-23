/**
 * イメージ練習：そろばんの形を頭の中に思い浮かべる力をつける
 *
 * - read  瞬間読み：盤が一瞬だけ見える → いくつだったか答える
 * - calc  消える盤：盤を見せて珠を消し、足す・引く数だけを見せる → 答えを入力する
 * - blind 透明そろばん：うすい（見えない）珠を弾いて計算する
 *
 * 続けて正解するとレベルが上がり、続けて間違えると1つ戻る
 */
import type { BoardSpec } from '../logic/board'
import { type Rng, genCalc, pick, randInt } from '../logic/generator'
import { ALL_TECHS } from './courseA'

export type ImageKind = 'read' | 'calc' | 'blind'

export const IMAGE_KINDS: ImageKind[] = ['read', 'calc', 'blind']

export const IMAGE_BOARD: BoardSpec = { rods: 5, unit: 0 }

/** 1回の問題数 */
export const IMAGE_COUNT = 10

interface ReadLevel {
  digits: number
  /** 盤が見えている時間 */
  ms: number
}

interface MentalLevel {
  /** 最初に見せる数の桁数 */
  digits: number
  /** 足す・引く回数と、その桁数 */
  ops: number
  opDigits: number
  mix: boolean
  /** 繰り上がり・繰り下がりを入れる */
  carry: boolean
  /** 盤が見えている時間／1つの数が見えている時間 */
  ms: number
  stepMs: number
}

interface BlindLevel {
  digits: number
  terms: number
  mix: boolean
  /** 珠の濃さ（0 は完全に見えない） */
  opacity: number
}

const R = (digits: number, ms: number): ReadLevel => ({ digits, ms })

const READ: ReadLevel[] = [
  R(1, 1000),
  R(1, 500),
  R(2, 1000),
  R(2, 500),
  R(2, 300),
  R(3, 1000),
  R(3, 700),
  R(3, 400),
  R(3, 250),
  R(4, 1000),
  R(4, 700),
  R(4, 400),
  R(4, 250),
  R(5, 1000),
  R(5, 600),
  R(5, 300),
]

const M = (digits: number, ops: number, opDigits: number, mix: boolean, carry: boolean, ms: number, stepMs: number): MentalLevel => ({
  digits,
  ops,
  opDigits,
  mix,
  carry,
  ms,
  stepMs,
})

const CALC: MentalLevel[] = [
  M(1, 1, 1, false, false, 2000, 2000),
  M(1, 1, 1, false, true, 2000, 2000),
  M(2, 1, 1, false, false, 2000, 2000),
  M(2, 1, 1, false, true, 2000, 2000),
  M(2, 1, 1, true, true, 2000, 2000),
  M(2, 2, 1, true, true, 1500, 2000),
  M(2, 3, 1, true, true, 1500, 1500),
  M(2, 1, 2, false, false, 1500, 2500),
  M(2, 1, 2, true, true, 1500, 2500),
  M(2, 2, 2, true, true, 1500, 2500),
  M(2, 3, 2, true, true, 1500, 2000),
  M(3, 1, 2, true, true, 1500, 2500),
  M(3, 2, 2, true, true, 1500, 2500),
  M(3, 2, 3, true, true, 1500, 3000),
  M(3, 3, 3, true, true, 1500, 2500),
]

const B = (digits: number, terms: number, mix: boolean, opacity: number): BlindLevel => ({ digits, terms, mix, opacity })

const BLIND: BlindLevel[] = [
  B(1, 3, false, 0.3),
  B(1, 3, false, 0.12),
  B(1, 3, false, 0),
  B(2, 2, false, 0.3),
  B(2, 2, false, 0.12),
  B(2, 2, false, 0),
  B(2, 3, true, 0.12),
  B(2, 3, true, 0),
  B(2, 5, true, 0.12),
  B(2, 5, true, 0),
  B(3, 3, true, 0.12),
  B(3, 3, true, 0),
  B(3, 5, true, 0.12),
  B(3, 5, true, 0),
]

export function levelCount(kind: ImageKind): number {
  return kind === 'read' ? READ.length : kind === 'calc' ? CALC.length : BLIND.length
}

/** 保存されている値がずれていても、あるレベルに収める（1始まり） */
export function clampLevel(kind: ImageKind, level: number): number {
  return Math.min(levelCount(kind), Math.max(1, Math.round(level) || 1))
}

/** レベルの内容（表示用） */
export function levelText(kind: ImageKind, level: number): string {
  const i = clampLevel(kind, level) - 1
  if (kind === 'read') return `${READ[i].digits}桁・${READ[i].ms / 1000}秒だけ見える`
  if (kind === 'calc') {
    const l = CALC[i]
    const carry = l.carry ? '' : '・繰り上がりなし'
    return `${l.digits}桁の盤に${l.opDigits}桁を${l.ops}回${l.mix ? '足し引き' : '足す'}${carry}`
  }
  const l = BLIND[i]
  const see = l.opacity === 0 ? '珠は見えない' : l.opacity < 0.2 ? '珠はほとんど見えない' : '珠はうすく見える'
  return `${l.digits}桁・${l.terms}口・${l.mix ? '足し算と引き算' : '足し算'}・${see}`
}

export interface ImageProblem {
  /** read は1つだけ。calc は1つ目が盤に見せる数 */
  terms: number[]
  answer: number
  /** 盤が見えている時間 */
  ms: number
  /** 足す・引く数が見えている時間 */
  stepMs: number
  /** 珠の濃さ（blind） */
  opacity: number
}

function numberOf(digits: number, rng: Rng): number {
  return randInt(10 ** (digits - 1), 10 ** digits - 1, rng)
}

/** 繰り上がり・繰り下がりがあるか */
export function hasCarry(total: number, v: number): boolean {
  let a = total
  let b = Math.abs(v)
  while (b > 0) {
    if (v > 0 ? (a % 10) + (b % 10) > 9 : a % 10 < b % 10) return true
    a = Math.floor(a / 10)
    b = Math.floor(b / 10)
  }
  return false
}

function mentalTerms(l: MentalLevel, rng: Rng): number[] {
  for (;;) {
    const terms = [numberOf(l.digits, rng)]
    let total = terms[0]
    let carries = 0
    while (terms.length <= l.ops) {
      const v = numberOf(l.opDigits, rng) * (l.mix ? pick([1, -1], rng) : 1)
      if (total + v < 0) break
      if (hasCarry(total, v)) carries++
      terms.push(v)
      total += v
    }
    if (terms.length === l.ops + 1 && carries > 0 === l.carry) return terms
  }
}

/** avoid：直前の問題の答え（同じ答えが続かないように） */
export function makeImageProblem(kind: ImageKind, level: number, avoid?: number, rng: Rng = Math.random): ImageProblem {
  const i = clampLevel(kind, level) - 1
  for (;;) {
    let p: ImageProblem
    if (kind === 'read') {
      const v = numberOf(READ[i].digits, rng)
      p = { terms: [v], answer: v, ms: READ[i].ms, stepMs: 0, opacity: 1 }
    } else if (kind === 'calc') {
      const terms = mentalTerms(CALC[i], rng)
      p = { terms, answer: terms.reduce((a, b) => a + b, 0), ms: CALC[i].ms, stepMs: CALC[i].stepMs, opacity: 1 }
    } else {
      const l = BLIND[i]
      const c = genCalc(
        { terms: [l.terms, l.terms], digits: [l.digits, l.digits], ops: l.mix ? 'mix' : 'add', allow: ALL_TECHS },
        IMAGE_BOARD,
        rng,
      )
      const terms = c.kind === 'calc' ? c.terms : []
      p = { terms, answer: terms.reduce((a, b) => a + b, 0), ms: 0, stepMs: 0, opacity: l.opacity }
    }
    if (p.answer !== avoid) return p
  }
}

/** レベルを上げる連続正解数／1つ戻す連続不正解数 */
export const UP_AFTER = 3
export const DOWN_AFTER = 2

export interface LevelState {
  level: number
  /** 続けて正解した数（正）／続けて間違えた数（負） */
  streak: number
}

/**
 * 1問ごとのレベルの上げ下げ。
 * helped：もう一度見た・ちらっと見たうえでの正解は、レベルアップには数えない（連続も切らない）
 */
export function stepLevel(kind: ImageKind, s: LevelState, ok: boolean, helped: boolean): LevelState & { change: -1 | 0 | 1 } {
  if (ok && helped) return { level: s.level, streak: Math.max(0, s.streak), change: 0 }
  const streak = ok ? Math.max(0, s.streak) + 1 : Math.min(0, s.streak) - 1
  if (streak >= UP_AFTER && s.level < levelCount(kind)) return { level: s.level + 1, streak: 0, change: 1 }
  if (streak <= -DOWN_AFTER && s.level > 1) return { level: s.level - 1, streak: 0, change: -1 }
  return { level: s.level, streak, change: 0 }
}
