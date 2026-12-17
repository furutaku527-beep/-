/**
 * 間違えたときの振り返り
 * - 盤（またはテンキー）に入れた「あなたの答え」を文字にする
 * - 珠の動きの記録とお手本の手順を見比べて、どの手順でつまずいたかを探す
 */
import { type BoardSpec, type Digits, formatNumber, sameDigits, valueFromDigits } from './board'
import { type Plan, type Step, divLayout, placeLabel, planStates } from './planner'
import type { Problem } from './problems'

/** 盤に置かれている答え（わり算は「商 あまり ○」の形） */
export function boardAnswerText(p: Problem, spec: BoardSpec, digits: Digits): string {
  if (digits.every((d) => d === 0)) return '0（何も置いていない）'
  if (p.kind === 'div') {
    const q = valueFromDigits(digits, spec.unit)
    const lay = divLayout(p.a, p.b, spec)
    // 一の位より右に残っている珠は、割られる数の位置で読む（あまり）
    const right = digits.slice(0, spec.unit)
    const rem = right.some((d) => d > 0) ? valueFromDigits(digits.map((d, r) => (r < spec.unit ? d : 0)), Math.max(0, lay.dividendUnit)) : 0
    return rem ? `${formatNumber(q)} あまり ${formatNumber(rem)}` : formatNumber(q)
  }
  return formatNumber(valueFromDigits(digits, spec.unit))
}

export interface RodChange {
  rod: number
  label: string
  from: number
  to: number
  /** この手順が終わったときの、その桁の正しい数 */
  expected: number
}

export interface Diagnosis {
  /** wrong：手順の途中でちがう珠を動かした／stopped：途中で止まっている／after：一度正解になってから動かした */
  kind: 'wrong' | 'stopped' | 'after'
  /** つまずいた手順の番号（お手本をそこから見るのに使う） */
  stepIndex: number
  step: Step | null
  changes: RodChange[]
  /** この手順で動かすはずなのに、動かしていない桁 */
  missing: RodChange[]
  /** その操作の正しいやり方（お手本の説明の1行目） */
  rule?: string
}

/**
 * 珠の動きの記録（盤面の列。最初は問題を出したときの盤）とお手本を見比べる。
 * お手本の途中の盤面と同じになったところまでは合っているとみなし、
 * 最後に合っていたところの次の操作を「つまずいたところ」とする。
 * 珠を動かす順番がちがっても、手順の区切りで同じ盤面になっていれば合っている扱い。
 */
export function diagnose(plan: Plan, history: Digits[], spec: BoardSpec): Diagnosis | null {
  if (!history.length) return null
  const states = planStates(plan)
  const label = placeLabel(spec)
  let j = -1 // 合っていたお手本の位置
  let iLast = -1 // そのときの記録の位置
  history.forEach((h, i) => {
    for (let m = Math.max(j, 0); m < states.length; m++) {
      if (sameDigits(states[m].digits, h)) {
        j = m
        iLast = i
        break
      }
    }
  })
  if (j < 0) {
    // 最初の盤面からして合っていない（ふつうは起きない）
    j = 0
    iLast = 0
  }
  const last = states.length - 1
  // 1つの操作（例：＋7）がいくつかの手順に分かれていることがあるので、同じ見出しが続くところまでをひとまとまりとする
  const stepEnd = (s: number): Digits => {
    let e = s
    while (e + 1 < plan.steps.length && plan.steps[e + 1].head === plan.steps[s].head) e++
    const k = states.findIndex((st) => st.step > e)
    return (k >= 0 ? states[k] : states[last]).digits
  }
  const diff = (a: Digits, b: Digits, expect: Digits): RodChange[] =>
    a
      .map((d, rod) => ({ rod, label: label(rod), from: d, to: b[rod], expected: expect[rod] }))
      .filter((c) => c.from !== c.to)
      .reverse() // 左（大きい位）から

  if (j === last) {
    // 一度正しい答えの形になったのに、そのあと珠を動かしている
    const after = history[history.length - 1]
    return {
      kind: 'after',
      stepIndex: plan.steps.length - 1,
      step: null,
      changes: diff(states[last].digits, after, states[last].digits),
      missing: [],
    }
  }
  const s = states[j].step
  // お手本を見るときは、その操作（同じ見出しの手順）の最初から
  let first = s
  while (first > 0 && plan.steps[first - 1].head === plan.steps[s].head) first--
  const rule = plan.steps[first].caption.split('\n')[0] || undefined
  const before = history[iLast]
  const end = stepEnd(s)
  if (iLast >= history.length - 1) {
    // 手順の途中で止まっているなら、やり残した桁を出す
    const missing = before
      .map((d, rod) => ({ rod, label: label(rod), from: d, to: d, expected: end[rod] }))
      .filter((c) => c.expected !== c.from)
      .reverse()
    const mid = states[j].move > 0 || first !== s
    return { kind: 'stopped', stepIndex: first, step: plan.steps[s], changes: [], missing: mid ? missing : [], rule }
  }
  const next = history[iLast + 1]
  const missing = before
    .map((d, rod) => ({ rod, label: label(rod), from: d, to: d, expected: end[rod] }))
    .filter((c) => c.expected !== c.from && next[c.rod] === c.from)
    .reverse()
  return { kind: 'wrong', stepIndex: first, step: plan.steps[s], changes: diff(before, next, end), missing, rule }
}

/** つまずいたところの説明文（1行目が見出し） */
export function diagnosisLines(d: Diagnosis): string[] {
  if (d.kind === 'after') {
    return [
      '一度は正しい答えになっていました！',
      ...d.changes.map((c) => `そのあと ${c.label} を ${c.from} → ${c.to} に動かしています（${c.expected} のままでOK）`),
    ]
  }
  const head = d.step ? `「${d.step.head}」` : ''
  const rule = d.rule ? [`正しくは：${d.rule}`] : []
  if (d.kind === 'stopped') {
    if (!d.missing.length) return [`${head}のところから先が、まだできていません`, ...rule]
    return [
      `${head}が、途中で終わっています`,
      ...d.missing.map((c) => `${c.label}を ${c.from} → ${c.expected} にするのを忘れています`),
      ...rule,
    ]
  }
  const lines = [`${head}のところで、ちがう動かし方になっています`]
  // 動かし忘れ（いちばん大事）→ 実際に動かしたところ の順に
  for (const c of d.missing) lines.push(`${c.label}を ${c.from} → ${c.expected} にするのを忘れています`)
  for (const c of d.changes) {
    if (c.to === c.expected) lines.push(`${c.label}：${c.from} → ${c.to}（ここは合っています）`)
    else if (c.from === c.expected)
      lines.push(`先に${c.label}を ${c.from} → ${c.to} にしています（この手順では${c.label}は ${c.from} のまま）`)
    else lines.push(`${c.label}を ${c.from} → ${c.to} にしました（正しくは ${c.expected}）`)
  }
  return [...lines, ...rule]
}
