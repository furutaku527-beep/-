/**
 * 「お手本の珠の動かし方」を組み立てるプランナー。
 *
 * 足し算・引き算を1桁ずつ、そろばん教室で教わる標準の手順（大きい位から、
 * 5の補数・10の補数）で珠の移動列に分解する。
 * かけ算（両落とし）・わり算（商除法）も、九九の答えを足す／引く操作の
 * 組み合わせとして同じ仕組みで分解する。
 *
 * 各操作は使った技法（Tech）で分類され、問題の自動生成で
 * 「5の補数を必ず使う問題」のような条件付けに使う。
 */
import {
  type BoardSpec,
  type Digits,
  type Move,
  applyMove,
  digitCount,
  digitsFromValue,
  digitsOfNumber,
  earthOf,
  emptyDigits,
  formatNumber,
  heavenOf,
  pad2,
  placeName,
} from './board'

/**
 * 技法
 * d1 = 1珠だけ（直接）, d5 = 5珠を使う（直接）, f = 5の補数,
 * t = 10の補数, tf = 10の補数＋5の補数（合わせ技）
 */
export type Tech = 'd1' | 'd5' | 'f' | 't' | 'tf'
export type TechKey = `${'add' | 'sub'}.${Tech | 'chain'}`

export interface OpInfo {
  kind: 'add' | 'sub'
  tech: Tech
  /** 繰り上がり／繰り下がりが連続した（99+1 や 100-1 のような）操作 */
  chain: boolean
}

export interface Step {
  /** 何をしているところか（例：「＋48：十の位の4をたす」） */
  head: string
  /** 珠の動かし方の説明（改行区切り） */
  caption: string
  /** 珠の移動。空なら説明だけのステップ */
  moves: Move[]
  /** 見取り算で何口目の数を計算中か */
  term?: number
}

export interface Plan {
  start: Digits
  final: Digits
  steps: Step[]
  ops: OpInfo[]
}

type Label = (rod: number) => string

export function placeLabel(spec: BoardSpec): Label {
  return (rod) =>
    rod >= spec.unit ? `${placeName(rod - spec.unit)}の位` : `左から${spec.rods - rod}本目`
}

export function rodLabel(spec: BoardSpec): Label {
  return (rod) => `左から${spec.rods - rod}本目`
}

type LocalTech = 'd1' | 'd5' | 'f'

export class Planner {
  digits: Digits
  steps: Step[] = []
  ops: OpInfo[] = []
  head = ''
  term: number | undefined
  private readonly start: Digits

  constructor(
    start: Digits,
    private readonly label: Label,
  ) {
    this.digits = start.slice()
    this.start = start.slice()
  }

  plan(): Plan {
    return { start: this.start, final: this.digits.slice(), steps: this.steps, ops: this.ops }
  }

  info(head: string, caption: string): void {
    this.steps.push({ head, caption, moves: [], term: this.term })
  }

  private push(lines: string[], moves: Move[]): void {
    const real = moves.filter((m) => m.from !== m.to)
    for (const m of real) this.digits = applyMove(this.digits, m)
    this.steps.push({ head: this.head, caption: lines.join('\n'), moves: real, term: this.term })
  }

  private check(rod: number): void {
    if (rod < 0 || rod >= this.digits.length) throw new Error(`rod ${rod} is out of board`)
  }

  /** その桁だけで d を入れる（繰り上がりなし：cur + d <= 9 が前提） */
  addLocal(rod: number, d: number, lines: string[]): LocalTech {
    this.check(rod)
    const cur = this.digits[rod]
    if (cur + d > 9) throw new Error('addLocal overflow')
    const h = heavenOf(cur)
    const e = earthOf(cur)
    if (d < 5 && e + d <= 4) {
      this.push([...lines, `1珠を${d}つ入れる（親指で上げる）`], [
        { rod, part: 'e', from: e, to: e + d },
      ])
      return 'd1'
    }
    if (d < 5) {
      const c = 5 - d
      this.push(
        [...lines, `1珠が足りない → 5の補数「5を入れて${c}を払う」`],
        [
          { rod, part: 'h', from: h, to: 1 },
          { rod, part: 'e', from: e, to: e - c },
        ],
      )
      return 'f'
    }
    const how =
      d === 5
        ? '5珠を入れる（人差し指で下ろす）'
        : `5珠と1珠${d - 5}つを同時に入れる（5珠は人差し指・1珠は親指）`
    this.push([...lines, how], [
      { rod, part: 'h', from: h, to: 1 },
      { rod, part: 'e', from: e, to: e + d - 5 },
    ])
    return 'd5'
  }

  /** その桁だけで d を払う（繰り下がりなし：cur >= d が前提） */
  subLocal(rod: number, d: number, lines: string[]): LocalTech {
    this.check(rod)
    const cur = this.digits[rod]
    if (cur < d) throw new Error('subLocal underflow')
    const h = heavenOf(cur)
    const e = earthOf(cur)
    if (d < 5 && e >= d) {
      this.push([...lines, `1珠を${d}つ払う（人差し指で下げる）`], [
        { rod, part: 'e', from: e, to: e - d },
      ])
      return 'd1'
    }
    if (d < 5) {
      const c = 5 - d
      this.push(
        [...lines, `払う1珠が足りない → 5の補数「${c}を入れて5を払う」`],
        [
          { rod, part: 'e', from: e, to: e + c },
          { rod, part: 'h', from: h, to: 0 },
        ],
      )
      return 'f'
    }
    const how =
      d === 5 ? '5珠を払う（人差し指で上げる）' : `5珠と1珠${d - 5}つを同時に払う（人差し指）`
    this.push([...lines, how], [
      { rod, part: 'h', from: h, to: 0 },
      { rod, part: 'e', from: e, to: e - (d - 5) },
    ])
    return 'd5'
  }

  /** rod の桁に d（0〜9）をたす。必要なら繰り上がる */
  add(rod: number, d: number, carry = false, pre: string[] = []): void {
    if (d === 0) return
    this.check(rod)
    const L = this.label(rod)
    const cur = this.digits[rod]
    if (cur + d <= 9) {
      const tech = this.addLocal(rod, d, [
        ...pre,
        carry ? `繰り上がり：${L}に1を入れる` : `${L}に${d}を入れる`,
      ])
      this.ops.push({ kind: 'add', tech, chain: false })
      return
    }
    const c = 10 - d
    const intro = carry
      ? `繰り上がり：${L}は9なので1が入らない → 「9を払って、さらに左に1を入れる」`
      : `${L}に${d}は入らない → 10の補数「${c}を払って、左の桁に1を入れる」`
    const local = this.subLocal(rod, c, [...pre, intro, `まず${L}から${c}を払う`])
    this.ops.push({ kind: 'add', tech: local === 'f' ? 'tf' : 't', chain: carry })
    this.add(rod + 1, 1, true)
  }

  /** rod の桁から d（0〜9）をひく。必要なら繰り下がる */
  sub(rod: number, d: number, borrow = false, pre: string[] = []): void {
    if (d === 0) return
    this.check(rod)
    const L = this.label(rod)
    const cur = this.digits[rod]
    if (cur >= d) {
      const tech = this.subLocal(rod, d, [
        ...pre,
        borrow ? `繰り下がり：${L}から1を払う` : `${L}から${d}を払う`,
      ])
      this.ops.push({ kind: 'sub', tech, chain: false })
      return
    }
    const c = 10 - d
    const intro = borrow
      ? `繰り下がり：${L}は0なので1を払えない → 「さらに左から1を払って、${L}に9を入れる」`
      : `${L}から${d}はひけない → 10の補数「左の桁から1を払って、${c}を入れる」`
    this.sub(rod + 1, 1, true, [...pre, intro])
    const local = this.addLocal(rod, c, [borrow ? `${L}に9を入れる` : `${L}に相棒の${c}を入れる`])
    this.ops.push({ kind: 'sub', tech: local === 'f' ? 'tf' : 't', chain: borrow })
  }

  /** 空の桁に数を置く（大きい位から） */
  setValue(value: number, unitRod: number, headText: string): void {
    this.head = headText
    const ds = digitsOfNumber(value)
    ds.forEach((d, i) => {
      const rod = unitRod + ds.length - 1 - i
      if (d === 0) return
      if (this.digits[rod] !== 0) throw new Error('setValue on non-empty rod')
      this.addLocal(rod, d, [`${this.label(rod)}に${d}を置く`])
    })
  }

  /** 数をまるごとたす／ひく（大きい位から1桁ずつ） */
  addNumber(value: number, unitRod: number, sign: 1 | -1, headPrefix: string): void {
    const ds = digitsOfNumber(value)
    ds.forEach((d, i) => {
      if (d === 0) return
      const rod = unitRod + ds.length - 1 - i
      this.head = `${headPrefix}：${this.label(rod)}の${d}を${sign > 0 ? 'たす' : 'ひく'}`
      if (sign > 0) this.add(rod, d)
      else this.sub(rod, d)
    })
  }
}

// ───────────────────────── 問題ごとのプラン ─────────────────────────

export function planSet(value: number, spec: BoardSpec): Plan {
  const p = new Planner(emptyDigits(spec.rods), placeLabel(spec))
  p.setValue(value, spec.unit, `${formatNumber(value)} を置く`)
  return p.plan()
}

/** 見取り算（terms[0] を置いてから、残りを順にたす／ひく） */
export function planCalc(terms: number[], spec: BoardSpec, start?: Digits): Plan {
  const p = new Planner(start ?? emptyDigits(spec.rods), placeLabel(spec))
  terms.forEach((t, i) => {
    p.term = i
    if (i === 0 && !start) {
      p.setValue(t, spec.unit, `最初の数 ${formatNumber(t)} を置く`)
      return
    }
    const sign = t >= 0 ? 1 : -1
    p.addNumber(Math.abs(t), spec.unit, sign, `${sign > 0 ? '＋' : '−'}${formatNumber(Math.abs(t))}`)
  })
  return p.plan()
}

/** かけ算（両落とし）：かけられる数・かける数は置かず、九九の答えを2桁で足していく */
export function planMul(a: number, b: number, spec: BoardSpec): Plan {
  const p = new Planner(emptyDigits(spec.rods), placeLabel(spec))
  const A = digitsOfNumber(a)
  const B = digitsOfNumber(b)
  const m = A.length
  const n = B.length
  const L = placeLabel(spec)
  p.info(
    '答えを置く場所（定位）',
    `${a}×${b}：かけられる数${m}桁＋かける数${n}桁＝${m + n}桁\n最初の九九の答えは、十の位の数字を${L(spec.unit + m + n - 1)}に置く（2桁で考える）`,
  )
  A.forEach((ai, i) => {
    B.forEach((bj, j) => {
      const prod = ai * bj
      const tens = spec.unit + m + n - 1 - i - j
      p.head = `${ai}×${bj}＝${pad2(prod)}（${L(tens)}と${L(tens - 1)}へ）`
      if (prod === 0) {
        p.info(p.head, '答えは00なので、何も入れない（でも次の九九は1つ右にずれる）')
        return
      }
      const t = Math.floor(prod / 10)
      const o = prod % 10
      if (t > 0) p.add(tens, t)
      p.add(tens - 1, o)
    })
  })
  p.head = '答え'
  p.info('答え', `${a}×${b}＝${formatNumber(a * b)}（定位点の一の位から読む）`)
  return p.plan()
}

export interface DivLayout {
  /** 割られる数の一の位を置く桁 */
  dividendUnit: number
  quotient: number
  remainder: number
}

export function divLayout(a: number, b: number, spec: BoardSpec): DivLayout {
  return {
    dividendUnit: spec.unit - digitCount(b) - 1,
    quotient: Math.floor(a / b),
    remainder: a % b,
  }
}

/** わり算の答えの盤面（商は一の位から、あまりは割られる数の位置） */
export function divFinal(a: number, b: number, spec: BoardSpec): Digits {
  const lay = divLayout(a, b, spec)
  const out = digitsFromValue(lay.quotient, spec)
  const rem = digitsFromValue(lay.remainder, { rods: spec.rods, unit: lay.dividendUnit })
  return out.map((d, i) => d + rem[i])
}

/** わり算（商除法） */
export function planDiv(a: number, b: number, spec: BoardSpec): Plan {
  const label = rodLabel(spec)
  const p = new Planner(emptyDigits(spec.rods), label)
  const B = digitsOfNumber(b)
  const n = B.length
  const lay = divLayout(a, b, spec)
  p.info(
    '割られる数を置く場所（定位）',
    `割る数${b}は${n}桁 → 割られる数の一の位を、定位点（一の位）から${n + 1}つ右の桁に置く\nこうすると、商は定位点を一の位として読める`,
  )
  p.setValue(a, lay.dividendUnit, `割られる数 ${formatNumber(a)} を置く`)
  const Q = digitsOfNumber(lay.quotient)
  Q.forEach((qd, idx) => {
    const k = Q.length - 1 - idx
    if (qd === 0) return
    const qRod = spec.unit + k
    // 余り（割られる数の残り）の頭の桁
    let headRod = qRod - 1
    while (headRod >= 0 && p.digits[headRod] === 0) headRod--
    const headN = Array.from({ length: n }, (_, i) => p.digits[headRod - i] ?? 0).join('')
    let part = 0
    for (let r = headRod; r >= qRod - n - 1; r--) part = part * 10 + (p.digits[r] ?? 0)
    const two = headRod === qRod - 2
    const rule = two
      ? `頭の${n === 1 ? '数' : `${n}桁`}「${headN}」は${b}以上 → 割れるので「2つ左」に商を立てる`
      : `頭の${n === 1 ? '数' : `${n}桁`}「${headN}」は${b}より小さい → 割れないので、もう1桁使って「1つ左」に商を立てる`
    p.head = `${part}÷${b} → 商は${qd}`
    p.addLocal(qRod, qd, [rule, `${label(qRod)}に商${qd}を置く`])
    B.forEach((bj, j) => {
      const prod = qd * bj
      const tens = qRod - 1 - j
      p.head = `商${qd}×${bj}＝${pad2(prod)} をひく`
      const t = Math.floor(prod / 10)
      const o = prod % 10
      if (t > 0) p.sub(tens, t)
      if (o > 0) p.sub(tens - 1, o)
      if (prod === 0) p.info(p.head, '00なので何もひかない')
    })
  })
  p.head = '答え'
  p.info(
    '答え',
    `商 ${formatNumber(lay.quotient)}${lay.remainder ? `　あまり ${lay.remainder}` : ''}\n商は定位点の一の位から読む${lay.remainder ? '。あまりは割られる数の一の位の場所から読む' : ''}`,
  )
  return p.plan()
}

// ───────────────────────── 補助 ─────────────────────────

export function techKeysOf(plan: Plan): Set<TechKey> {
  const s = new Set<TechKey>()
  for (const op of plan.ops) {
    s.add(`${op.kind}.${op.tech}`)
    if (op.chain) s.add(`${op.kind}.chain`)
  }
  return s
}

export interface PlanState {
  digits: Digits
  /** この状態の次に行うステップ／移動 */
  step: number
  move: number
}

/** すべての途中状態（ヒント用：今の盤面がどこまで進んだ状態かを探す） */
export function planStates(plan: Plan): PlanState[] {
  const out: PlanState[] = []
  let cur = plan.start.slice()
  plan.steps.forEach((s, si) => {
    s.moves.forEach((m, mi) => {
      out.push({ digits: cur, step: si, move: mi })
      cur = applyMove(cur, m)
    })
  })
  out.push({ digits: cur, step: plan.steps.length, move: 0 })
  return out
}
