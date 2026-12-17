/**
 * 問題の自動生成。
 *
 * 見取り算は「1口ずつ、条件に合う数だけを候補にして選ぶ」構成的な方法で作る。
 * 候補の数は実際に珠の動きをプランして技法を判定するので、
 * 「5の補数だけを使う」「繰り下がりを必ず含む」などの条件を正確に守れる。
 */
import { type BoardSpec, digitCount, digitsFromValue, pad2 } from './board'
import { type TechKey, planCalc, techKeysOf, type Plan } from './planner'
import type { Problem } from './problems'

export type Rng = () => number

export function randInt(lo: number, hi: number, rng: Rng = Math.random): number {
  return lo + Math.floor(rng() * (hi - lo + 1))
}

export function pick<T>(arr: readonly T[], rng: Rng = Math.random): T {
  return arr[Math.floor(rng() * arr.length)]
}

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function rangeOf(d: [number, number]): [number, number] {
  return [d[0] === 1 ? 1 : 10 ** (d[0] - 1), 10 ** d[1] - 1]
}

export function randNumber(d: [number, number], rng: Rng = Math.random): number {
  const nd = randInt(d[0], d[1], rng)
  return randInt(nd === 1 ? 1 : 10 ** (nd - 1), 10 ** nd - 1, rng)
}

function candidates(d: [number, number], rng: Rng, limit = 240): number[] {
  const [lo, hi] = rangeOf(d)
  if (hi - lo + 1 <= limit) return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
  const s = new Set<number>()
  // 桁数ごとに均等に出るようにする
  while (s.size < limit) s.add(randNumber(d, rng))
  return [...s]
}

// ───────────────────────── 見取り算 ─────────────────────────

export interface CalcSpec {
  /** 口数（最初の数を含む）の範囲 */
  terms: [number, number]
  /** 2口目以降の桁数の範囲 */
  digits: [number, number]
  /** 最初の数の桁数の範囲（省略時は digits） */
  firstDigits?: [number, number]
  ops: 'add' | 'sub' | 'mix'
  /** 使ってよい技法 */
  allow: TechKey[]
  /** このうちどれかを必ず使う */
  require?: TechKey[]
  /** require の技法を使う口の最低数（既定1） */
  requireCount?: number
  /** 答え（途中）の最大値 */
  max?: number
}

interface Cand {
  v: number
  plan: Plan
  keys: Set<TechKey>
}

export function genCalc(spec: CalcSpec, board: BoardSpec, rng: Rng = Math.random): Problem {
  const allow = new Set(spec.allow)
  const req = spec.require ?? []
  const need = req.length ? (spec.requireCount ?? 1) : 0
  const max = spec.max ?? 10 ** (board.rods - board.unit) - 1
  const hits = (keys: Set<TechKey>) => req.some((k) => keys.has(k))

  let fallback: number[] | null = null
  for (let attempt = 0; attempt < 400; attempt++) {
    const n = randInt(spec.terms[0], spec.terms[1], rng)
    const first = randNumber(spec.firstDigits ?? spec.digits, rng)
    if (first > max) continue
    const terms = [first]
    let digits = digitsFromValue(first, board)
    let total = first
    let got = 0
    let failed = false
    for (let t = 1; t < n; t++) {
      const signs: (1 | -1)[] =
        spec.ops === 'add' ? [1] : spec.ops === 'sub' ? [-1] : shuffle([1, -1] as (1 | -1)[], rng)
      let chosen: { c: Cand; sign: 1 | -1 } | null = null
      for (const sign of signs) {
        const valid: Cand[] = []
        for (const v of candidates(spec.digits, rng)) {
          if (sign < 0 ? v > total : total + v > max) continue
          let plan: Plan
          try {
            plan = planCalc([sign * v], board, digits)
          } catch {
            continue
          }
          const keys = techKeysOf(plan)
          let ok = true
          for (const k of keys) if (!allow.has(k)) ok = false
          if (ok) valid.push({ v, plan, keys })
        }
        if (!valid.length) continue
        const pref = got < need ? valid.filter((c) => hits(c.keys)) : []
        const c = pref.length && rng() < 0.85 ? pick(pref, rng) : pick(valid, rng)
        chosen = { c, sign }
        break
      }
      if (!chosen) {
        failed = true
        break
      }
      terms.push(chosen.sign * chosen.c.v)
      digits = chosen.c.plan.final
      total += chosen.sign * chosen.c.v
      if (hits(chosen.c.keys)) got++
    }
    if (failed) continue
    if (got >= need) return { kind: 'calc', terms }
    fallback = terms
  }
  if (fallback) return { kind: 'calc', terms: fallback }
  throw new Error('genCalc: could not generate a problem')
}

// ───────────────────────── 置く・読む ─────────────────────────

export function genSet(d: [number, number], rng: Rng = Math.random): Problem {
  return { kind: 'set', value: randNumber(d, rng) }
}

export function genRead(d: [number, number], rng: Rng = Math.random): Problem {
  return { kind: 'read', value: randNumber(d, rng) }
}

/** 0〜9（0は除く場合あり）を置く */
export function genSetDigit(rng: Rng = Math.random): Problem {
  return { kind: 'set', value: randInt(1, 9, rng) }
}

// ───────────────────────── クイズ ─────────────────────────

export function genComp5(rng: Rng = Math.random): Problem {
  const n = randInt(1, 4, rng)
  return {
    kind: 'quiz',
    prompt: `${n} の「5の相棒」は？`,
    answer: 5 - n,
    note: `${n}＋${5 - n}＝5`,
  }
}

export function genComp10(rng: Rng = Math.random): Problem {
  const n = randInt(1, 9, rng)
  return {
    kind: 'quiz',
    prompt: `${n} の「10の相棒」は？`,
    answer: 10 - n,
    note: `${n}＋${10 - n}＝10`,
  }
}

export function genKuku(rng: Rng = Math.random, dan?: number[]): Problem {
  const a = dan ? pick(dan, rng) : randInt(2, 9, rng)
  const b = randInt(1, 9, rng)
  return {
    kind: 'quiz',
    prompt: `${a} × ${b} ＝ ？`,
    answer: a * b,
    note: `そろばんでは2桁で「${pad2(a * b)}」と考える`,
  }
}

export function genDivKuku(rng: Rng = Math.random): Problem {
  const b = randInt(2, 9, rng)
  const q = randInt(1, 9, rng)
  return {
    kind: 'quiz',
    prompt: `${q * b} ÷ ${b} ＝ ？`,
    answer: q,
    note: `${b}×${q}＝${q * b}`,
  }
}

/** 九九で一番近い商を見つける（あまりあり） */
export function genDivEstimate1(rng: Rng = Math.random): Problem {
  const b = randInt(2, 9, rng)
  const q = randInt(1, 9, rng)
  const r = randInt(1, b - 1, rng)
  const a = q * b + r
  return {
    kind: 'quiz',
    prompt: `${a} ÷ ${b} の商は？（あまりは無視）`,
    answer: q,
    note: `${b}×${q}＝${q * b}、あまり${r}`,
  }
}

/** 2桁で割るときの商の見当 */
export function genDivEstimate2(rng: Rng = Math.random): Problem {
  const b = randInt(12, 98, rng)
  const q = randInt(2, 9, rng)
  const r = randInt(0, b - 1, rng)
  const a = q * b + r
  return {
    kind: 'quiz',
    prompt: `${a} ÷ ${b} の商は？（あまりは無視）`,
    answer: q,
    note: `${b}×${q}＝${q * b}${r ? `、あまり${r}` : ''}`,
  }
}

// ───────────────────────── かけ算・わり算 ─────────────────────────

function numberWith(digits: number, rng: Rng, allowZero: boolean): number {
  let s = String(randInt(1, 9, rng))
  for (let i = 1; i < digits; i++) s += String(allowZero ? randInt(0, 9, rng) : randInt(1, 9, rng))
  return Number(s)
}

export interface MulSpec {
  a: number // かけられる数の桁数
  b: number // かける数の桁数
  /** 途中や末尾に0を含む問題にする */
  zero?: boolean
}

export function genMul(spec: MulSpec, rng: Rng = Math.random): Problem {
  for (let i = 0; i < 200; i++) {
    const a = numberWith(spec.a, rng, !!spec.zero)
    let b = numberWith(spec.b, rng, !!spec.zero)
    if (spec.b === 1 && b === 1) b = randInt(2, 9, rng)
    if (spec.zero && !/0/.test(`${a}${b}`)) continue
    if (a === 1) continue
    return { kind: 'mul', a, b }
  }
  return { kind: 'mul', a: spec.zero ? 305 : 23, b: 4 }
}

export interface DivSpec {
  /** 割る数の桁数 */
  b: number
  /** 商の桁数 */
  q: number
  remainder?: boolean
  /** 商の途中に0が入ってもよい */
  zero?: boolean
}

export function genDiv(spec: DivSpec, board: BoardSpec, rng: Rng = Math.random): Problem {
  for (let i = 0; i < 400; i++) {
    const b = spec.b === 1 ? randInt(2, 9, rng) : randInt(10 ** (spec.b - 1) + 1, 10 ** spec.b - 1, rng)
    if (spec.b > 1 && b % 10 === 0) continue
    const q = numberWith(spec.q, rng, !!spec.zero)
    if (spec.q === 1 && q === 1) continue
    const r = spec.remainder ? randInt(1, b - 1, rng) : 0
    const a = q * b + r
    const dividendUnit = board.unit - digitCount(b) - 1
    if (dividendUnit < 0) continue
    if (dividendUnit + digitCount(a) > board.rods) continue
    if (board.unit + digitCount(q) > board.rods) continue
    return { kind: 'div', a, b }
  }
  throw new Error('genDiv: could not generate a problem')
}

// ───────────────────────── 検定形式の見取算 ─────────────────────────

export interface MitoriSpec {
  /** 口数 */
  terms: number
  /** 1口の桁数の範囲 */
  digits: [number, number]
  /** 全体の字数（省略時は桁数をばらばらに選ぶ） */
  chars?: number
  /** 引く口の数（0なら足し算だけ） */
  minus: number
}

/** 字数がちょうど chars になるように、各口の桁数を決める */
export function digitPlan(spec: MitoriSpec, rng: Rng = Math.random): number[] {
  const [lo, hi] = spec.digits
  if (spec.chars === undefined) return Array.from({ length: spec.terms }, () => randInt(lo, hi, rng))
  const base = Math.floor(spec.chars / spec.terms)
  const lens = Array.from({ length: spec.terms }, () => base)
  let rest = spec.chars - base * spec.terms
  for (let i = 0; rest > 0 && i < 100; i++) {
    const k = randInt(0, spec.terms - 1, rng)
    if (lens[k] < hi) {
      lens[k]++
      rest--
    }
  }
  // 桁数にばらつきをつける（合計は変えない）
  for (let i = 0; i < spec.terms * 2; i++) {
    const a = randInt(0, spec.terms - 1, rng)
    const b = randInt(0, spec.terms - 1, rng)
    if (a !== b && lens[a] < hi && lens[b] > lo) {
      lens[a]++
      lens[b]--
    }
  }
  return lens
}

function numberOfLength(len: number, rng: Rng, maxValue = Infinity): number | null {
  const lo = len === 1 ? 1 : 10 ** (len - 1)
  const hi = Math.min(10 ** len - 1, maxValue)
  if (hi < lo) return null
  for (let i = 0; i < 20; i++) {
    const v = randInt(lo, hi, rng)
    // 末尾が0ばかりにならないように
    if (len === 1 || v % 10 !== 0 || rng() < 0.15) return v
  }
  return randInt(lo, hi, rng)
}

/** 検定と同じ形の見取算（口数・字数・引く口の数を指定） */
export function genMitori(spec: MitoriSpec, board: BoardSpec, rng: Rng = Math.random): Problem {
  const max = 10 ** (board.rods - board.unit) - 1
  for (let attempt = 0; attempt < 200; attempt++) {
    const lens = digitPlan(spec, rng)
    // 引く口は2口目以降。前半に偏らないよう、後ろ寄りから選ぶ
    const minusAt = new Set<number>()
    const slots = shuffle(
      Array.from({ length: spec.terms - 1 }, (_, i) => i + 1).filter((i) => i >= 2 || spec.terms <= 3),
      rng,
    )
    for (const s of slots.slice(0, spec.minus)) minusAt.add(s)
    const terms: number[] = []
    let total = 0
    let ok = true
    let minusCount = 0
    for (let i = 0; i < spec.terms; i++) {
      const len = lens[i]
      if (minusAt.has(i)) {
        const v = numberOfLength(len, rng, total)
        if (v !== null) {
          terms.push(-v)
          total -= v
          minusCount++
          continue
        }
      }
      const v = numberOfLength(len, rng, max - total)
      if (v === null) {
        ok = false
        break
      }
      terms.push(v)
      total += v
    }
    if (!ok || minusCount < spec.minus) continue
    return { kind: 'calc', terms }
  }
  // 引けなかったときは足し算だけで作る
  return genMitori({ ...spec, minus: 0 }, board, rng)
}
