import {
  type BoardSpec,
  type Digits,
  digitsFromValue,
  emptyDigits,
  formatNumber,
  sameDigits,
} from './board'
import { type Plan, divFinal, divLayout, planCalc, planDiv, planMul, planSet } from './planner'

export type Problem =
  | { kind: 'set'; value: number }
  | { kind: 'read'; value: number }
  | { kind: 'quiz'; prompt: string; answer: number; note?: string }
  | { kind: 'calc'; terms: number[] }
  | { kind: 'mul'; a: number; b: number }
  | { kind: 'div'; a: number; b: number }

/** そろばんを動かして答える問題か（それ以外はテンキー入力） */
export function usesBoard(p: Problem): boolean {
  return p.kind !== 'read' && p.kind !== 'quiz'
}

export function planOf(p: Problem, spec: BoardSpec): Plan | null {
  switch (p.kind) {
    case 'set':
      return planSet(p.value, spec)
    case 'calc':
      return planCalc(p.terms, spec)
    case 'mul':
      return planMul(p.a, p.b, spec)
    case 'div':
      return planDiv(p.a, p.b, spec)
    default:
      return null
  }
}

/** 盤面で答える問題の正解盤面 */
export function expectedDigits(p: Problem, spec: BoardSpec): Digits {
  switch (p.kind) {
    case 'set':
      return digitsFromValue(p.value, spec)
    case 'calc':
      return digitsFromValue(
        p.terms.reduce((a, b) => a + b, 0),
        spec,
      )
    case 'mul':
      return digitsFromValue(p.a * p.b, spec)
    case 'div':
      return divFinal(p.a, p.b, spec)
    case 'read':
      return digitsFromValue(p.value, spec)
    default:
      return emptyDigits(spec.rods)
  }
}

export function numericAnswer(p: Problem): number {
  switch (p.kind) {
    case 'set':
    case 'read':
      return p.value
    case 'quiz':
      return p.answer
    case 'calc':
      return p.terms.reduce((a, b) => a + b, 0)
    case 'mul':
      return p.a * p.b
    case 'div':
      return Math.floor(p.a / p.b)
  }
}

export function checkBoard(p: Problem, spec: BoardSpec, digits: Digits): boolean {
  return sameDigits(expectedDigits(p, spec), digits)
}

/** 正解の表示用テキスト */
export function answerText(p: Problem, spec: BoardSpec): string {
  if (p.kind === 'div') {
    const lay = divLayout(p.a, p.b, spec)
    return lay.remainder
      ? `${formatNumber(lay.quotient)} あまり ${lay.remainder}`
      : formatNumber(lay.quotient)
  }
  return formatNumber(numericAnswer(p))
}

/** 問題文（短い表示） */
export function problemText(p: Problem): string {
  switch (p.kind) {
    case 'set':
      return `${formatNumber(p.value)} を置こう`
    case 'read':
      return 'この数はいくつ？'
    case 'quiz':
      return p.prompt
    case 'calc':
      return p.terms
        .map((t, i) => (i === 0 ? formatNumber(t) : `${t >= 0 ? '＋' : '−'}${formatNumber(Math.abs(t))}`))
        .join(' ')
    case 'mul':
      return `${formatNumber(p.a)} × ${formatNumber(p.b)}`
    case 'div':
      return `${formatNumber(p.a)} ÷ ${formatNumber(p.b)}`
  }
}

export function problemKey(p: Problem): string {
  return JSON.stringify(p)
}
