/**
 * そろばん盤面のモデル。
 *
 * 盤面は「各桁の数字（0〜9）」の配列で表す。index 0 が一番右の桁。
 * 1つの桁の珠の状態は数字から一意に決まる：
 *   5珠（上の珠）が梁に付いている ⇔ 数字 >= 5
 *   梁に付いている1珠（下の珠）の数 = 数字 % 5
 */

export type Digits = number[]
export type Part = 'h' | 'e' // h = 5珠（heaven）, e = 1珠（earth）

export interface BoardSpec {
  /** 桁（縦の棒）の本数 */
  rods: number
  /** 一の位として使う桁（右から数えた index） */
  unit: number
}

export function emptyDigits(rods: number): Digits {
  return new Array(rods).fill(0)
}

export function heavenOf(d: number): number {
  return d >= 5 ? 1 : 0
}

export function earthOf(d: number): number {
  return d % 5
}

export function digitOf(h: number, e: number): number {
  return h * 5 + e
}

/** 数を盤面に置いた状態（一の位を unit の桁に合わせる） */
export function digitsFromValue(value: number, spec: BoardSpec, shift = 0): Digits {
  const out = emptyDigits(spec.rods)
  let v = Math.floor(Math.abs(value))
  let rod = spec.unit + shift
  while (v > 0) {
    if (rod >= spec.rods || rod < 0) throw new Error(`value ${value} does not fit on board`)
    out[rod] = v % 10
    v = Math.floor(v / 10)
    rod++
  }
  return out
}

/** 一の位（unit）より左側を整数として読む */
export function valueFromDigits(digits: Digits, unit: number): number {
  let v = 0
  for (let r = digits.length - 1; r >= unit; r--) v = v * 10 + digits[r]
  return v
}

/** unit より右の桁がすべて 0 か */
export function rightIsEmpty(digits: Digits, unit: number): boolean {
  for (let r = 0; r < unit; r++) if (digits[r] !== 0) return false
  return true
}

export function sameDigits(a: Digits, b: Digits): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

export function isZero(digits: Digits): boolean {
  return digits.every((d) => d === 0)
}

/**
 * 珠をタップしたときの新しい数字。
 * - 5珠：梁に付いていれば離す、離れていれば付ける
 * - 1珠（k = 梁に近い方から 0,1,2,3）：
 *     梁に付いている珠をタップ → その珠から下をまとめて離す（1珠の数 = k）
 *     離れている珠をタップ   → その珠までまとめて梁に寄せる（1珠の数 = k+1）
 */
export function tapBead(d: number, part: Part, k = 0): number {
  const h = heavenOf(d)
  const e = earthOf(d)
  if (part === 'h') return digitOf(h ? 0 : 1, e)
  return digitOf(h, k < e ? k : k + 1)
}

/**
 * 珠を上下に弾いたとき（スワイプ）の新しい数字。dir を省略するとタップ（tapBead）。
 * - 5珠：下へ＝入れる、上へ＝払う
 * - 1珠 k：上へ＝その珠まで入れる、下へ＝その珠から下を払う
 * すでにその向きに寄っていれば変化なし。
 */
export function beadAction(d: number, part: Part, k: number, dir?: 'up' | 'down'): number {
  if (!dir) return tapBead(d, part, k)
  const h = heavenOf(d)
  const e = earthOf(d)
  if (part === 'h') return digitOf(dir === 'down' ? 1 : 0, e)
  if (dir === 'up') return k < e ? d : digitOf(h, k + 1)
  return k < e ? digitOf(h, k) : d
}

/** 珠の移動（1つの桁の5珠 or 1珠を from → to の状態にする） */
export interface Move {
  rod: number
  part: Part
  from: number
  to: number
}

export function applyMove(digits: Digits, m: Move): Digits {
  const next = digits.slice()
  const d = next[m.rod]
  const h = heavenOf(d)
  const e = earthOf(d)
  next[m.rod] = m.part === 'h' ? digitOf(m.to, e) : digitOf(h, m.to)
  return next
}

/** 動かす指（2本指法：1珠を入れる＝親指、それ以外＝人差し指） */
export function fingerOf(m: Move): 'thumb' | 'index' {
  return m.part === 'e' && m.to > m.from ? 'thumb' : 'index'
}

export const FINGER_NAME = { thumb: '親指', index: '人差し指' } as const

const PLACE = ['一', '十', '百', '千', '万', '十万', '百万', '千万', '一億', '十億', '百億']

/** 一の位から数えた桁の名前（0 → 一の位） */
export function placeName(exp: number): string {
  return PLACE[exp] ?? `${exp + 1}桁目`
}

/** 盤面に定位点を打つ桁（一の位から3桁ごと） */
export function isDotRod(rod: number, unit: number): boolean {
  return (rod - unit) % 3 === 0
}

export function digitCount(n: number): number {
  return String(Math.floor(Math.abs(n))).length
}

export function digitsOfNumber(n: number): number[] {
  return String(Math.floor(Math.abs(n)))
    .split('')
    .map((c) => Number(c))
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

export function formatNumber(n: number): string {
  return n.toLocaleString('ja-JP')
}
