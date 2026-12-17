/**
 * 珠算検定（日本商工会議所・日本珠算連盟「珠算能力検定」）対策
 *
 * 出題の形（題数・口数・字数・実法／法商の桁数・制限時間・合格点）は
 * 日本珠算連盟の公開情報をもとにしています。
 *   10・9級：見取算10題（2けた5口）・かけ算20題（実法3けた）／20分／9級120点・10級60点（200点満点）
 *   8級：見取算10題（2けた8口）・かけ算10題（実法4けた）・わり算10題（法商3けた）／20分／120点
 *   7級：見取算10題（2けた10口）・かけ算10題（実法4けた）・わり算10題（法商4けた）／20分／120点
 *   6級：見取算10題（10口30字）・かけ算20題（実法5けた）・わり算20題（法商4けた）／30分／210点（300点満点）
 * 配点は見取算10点、かけ算・わり算5点。
 * 見取算の「足し算だけの題」と「引き算を含む題」の割合は公開情報で確認できなかったため目安です。
 */
import type { BoardSpec } from '../logic/board'
import { type Rng, genDiv, genMitori, genMul, randInt, type MitoriSpec } from '../logic/generator'
import type { Problem } from '../logic/problems'
import type { Course, Lesson, Mode, Slide } from './types'

const B5: BoardSpec = { rods: 5, unit: 0 }
const B6: BoardSpec = { rods: 6, unit: 0 }
const B7: BoardSpec = { rods: 7, unit: 0 }
const D9: BoardSpec = { rods: 9, unit: 3 }

export type SectionKind = 'mitori' | 'mul' | 'div'

export const SECTION_NAME: Record<SectionKind, string> = {
  mitori: '見取算',
  mul: 'かけ算',
  div: 'わり算',
}

export const SECTION_POINTS: Record<SectionKind, number> = { mitori: 10, mul: 5, div: 5 }

export const SECTION_BOARD: Record<SectionKind, BoardSpec> = { mitori: B5, mul: B7, div: D9 }

/** 見取算の盤：2けただけなら5本、3〜4けたが混ざるなら6本（珠をできるだけ大きく） */
export function mitoriBoard(g: GradeDef): BoardSpec {
  return g.mitori.digits[1] >= 3 ? B6 : B5
}

interface MitoriDef {
  count: number
  terms: number
  digits: [number, number]
  chars?: number
  /** この番号（0始まり）以降の題は引き算を含む */
  mixedFrom: number
  /** 1題の目安時間（秒） */
  pace: number
}

interface MulDivDef {
  count: number
  /** かけ算：[かけられる数, かける数] の桁数／わり算：[割る数, 商] の桁数 */
  combos: [number, number][]
  /** 0 を含む題の割合 */
  zeroRate: number
  pace: number
  /** 「実法合わせて4けた」など */
  label: string
}

export interface GradeDef {
  key: string
  name: string
  timeSec: number
  total: number
  /** 合格点（上の級から） */
  passes: { name: string; score: number }[]
  mitori: MitoriDef
  mul: MulDivDef
  div?: MulDivDef
  /** 先に終えておきたいレッスン */
  prereq: string[]
}

const A_TO = (n: number) => Array.from({ length: n }, (_, i) => `a${i + 1}`)

export const GRADES: GradeDef[] = [
  {
    key: '10',
    name: '10級・9級',
    timeSec: 20 * 60,
    total: 200,
    passes: [
      { name: '9級', score: 120 },
      { name: '10級', score: 60 },
    ],
    mitori: { count: 10, terms: 5, digits: [2, 2], mixedFrom: 7, pace: 35 },
    mul: { count: 20, combos: [[2, 1]], zeroRate: 0.1, pace: 15, label: '実法合わせて3けた（2けた×1けた）' },
    prereq: [...A_TO(17), 'b1', 'b2', 'b3'],
  },
  {
    key: '8',
    name: '8級',
    timeSec: 20 * 60,
    total: 200,
    passes: [{ name: '8級', score: 120 }],
    mitori: { count: 10, terms: 8, digits: [2, 2], mixedFrom: 5, pace: 45 },
    mul: {
      count: 10,
      combos: [
        [3, 1],
        [2, 2],
      ],
      zeroRate: 0.15,
      pace: 25,
      label: '実法合わせて4けた（3けた×1けた・2けた×2けた）',
    },
    div: { count: 10, combos: [[1, 2]], zeroRate: 0.1, pace: 20, label: '法商合わせて3けた（÷1けた・商2けた）' },
    prereq: [...A_TO(17), 'b1', 'b2', 'b3', 'b4', 'b5', 'c1', 'c2', 'c3'],
  },
  {
    key: '7',
    name: '7級',
    timeSec: 20 * 60,
    total: 200,
    passes: [{ name: '7級', score: 120 }],
    mitori: { count: 10, terms: 10, digits: [2, 2], mixedFrom: 5, pace: 55 },
    mul: {
      count: 10,
      combos: [
        [3, 1],
        [2, 2],
      ],
      zeroRate: 0.2,
      pace: 25,
      label: '実法合わせて4けた（3けた×1けた・2けた×2けた）',
    },
    div: {
      count: 10,
      combos: [
        [1, 3],
        [2, 2],
      ],
      zeroRate: 0.2,
      pace: 25,
      label: '法商合わせて4けた（÷1けた・商3けた／÷2けた・商2けた）',
    },
    prereq: [...A_TO(17), 'b1', 'b2', 'b3', 'b4', 'b5', 'c1', 'c2', 'c3', 'c4', 'c6', 'c7'],
  },
  {
    key: '6',
    name: '6級',
    timeSec: 30 * 60,
    total: 300,
    passes: [{ name: '6級', score: 210 }],
    mitori: { count: 10, terms: 10, digits: [2, 4], chars: 30, mixedFrom: 5, pace: 70 },
    mul: {
      count: 20,
      combos: [
        [3, 2],
        [4, 1],
        [2, 3],
      ],
      zeroRate: 0.2,
      pace: 25,
      label: '実法合わせて5けた（3けた×2けた・4けた×1けたなど）',
    },
    div: {
      count: 20,
      combos: [
        [1, 3],
        [2, 2],
      ],
      zeroRate: 0.2,
      pace: 25,
      label: '法商合わせて4けた（÷1けた・商3けた／÷2けた・商2けた）',
    },
    prereq: [...A_TO(19), 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'c1', 'c2', 'c3', 'c4', 'c6', 'c7'],
  },
]

export function gradeByKey(key: string): GradeDef | undefined {
  return GRADES.find((g) => g.key === key)
}

// ───────────────────────── 問題を作る ─────────────────────────

/** i 題目（0始まり）の見取算。mixedFrom 以降は引き算を1〜3口含む */
export function mitoriProblem(g: GradeDef, i: number, rng: Rng, terms = g.mitori.terms): Problem {
  const m = g.mitori
  const mixed = i >= m.mixedFrom
  const minus = mixed ? Math.min(terms - 2, randInt(1, terms >= 8 ? 3 : 2, rng)) : 0
  const chars = m.chars !== undefined ? Math.round((m.chars * terms) / m.terms) : undefined
  const spec: MitoriSpec = { terms, digits: m.digits, chars, minus }
  return genMitori(spec, mitoriBoard(g), rng)
}

export function mulProblem(g: GradeDef, i: number, rng: Rng): Problem {
  const [a, b] = g.mul.combos[i % g.mul.combos.length]
  return genMul({ a, b, zero: rng() < g.mul.zeroRate }, rng)
}

export function divProblem(g: GradeDef, i: number, rng: Rng): Problem {
  const d = g.div!
  const [b, q] = d.combos[i % d.combos.length]
  return genDiv({ b, q, zero: q >= 2 && rng() < d.zeroRate }, D9, rng)
}

export interface ExamItem {
  section: SectionKind
  /** 種目の中での番号（1始まり） */
  no: number
  problem: Problem
  board: BoardSpec
  points: number
}

/** 模擬検定の問題（見取算 → かけ算 → わり算） */
export function makeExam(g: GradeDef, rng: Rng = Math.random): ExamItem[] {
  const out: ExamItem[] = []
  const seen = new Set<string>()
  const add = (section: SectionKind, count: number, make: (i: number) => Problem) => {
    for (let i = 0; i < count; i++) {
      let p = make(i)
      for (let t = 0; t < 20 && seen.has(JSON.stringify(p)); t++) p = make(i)
      seen.add(JSON.stringify(p))
      const board = section === 'mitori' ? mitoriBoard(g) : SECTION_BOARD[section]
      out.push({ section, no: i + 1, problem: p, board, points: SECTION_POINTS[section] })
    }
  }
  add('mitori', g.mitori.count, (i) => mitoriProblem(g, i, rng))
  add('mul', g.mul.count, (i) => mulProblem(g, i, rng))
  if (g.div) add('div', g.div.count, (i) => divProblem(g, i, rng))
  return out
}

/** 取った点数で合格した級（上の級から） */
export function passedGrade(g: GradeDef, score: number): string | null {
  return g.passes.find((p) => score >= p.score)?.name ?? null
}

// ───────────────────────── レッスン ─────────────────────────

function fmtMin(sec: number): string {
  return sec >= 60 ? `${Math.floor(sec / 60)}分${sec % 60 ? `${sec % 60}秒` : ''}` : `${sec}秒`
}

function overviewTable(g: GradeDef): string[][] {
  const rows: string[][] = [['種目', '題数', '内容', '配点']]
  rows.push([
    '見取算',
    `${g.mitori.count}題`,
    g.mitori.chars ? `${g.mitori.terms}口${g.mitori.chars}字` : `${g.mitori.digits[0]}けた${g.mitori.terms}口`,
    '各10点',
  ])
  rows.push(['かけ算', `${g.mul.count}題`, g.mul.label.replace(/（.*$/, ''), '各5点'])
  if (g.div) rows.push(['わり算', `${g.div.count}題`, g.div.label.replace(/（.*$/, ''), '各5点'])
  return rows
}

function examSlide(g: GradeDef): Slide {
  return {
    title: `${g.name}の検定はこんな試験`,
    body: `制限時間は**${g.timeSec / 60}分**。${g.total}点満点で、${g.passes
      .map((p) => `**${p.score}点以上で${p.name}**`)
      .join('、')}合格です。\n種目ごとの合格点はなく、合計点で決まります。解ける問題から解いてOK。`,
    table: overviewTable(g),
    compact: true,
  }
}

function mitoriLesson(g: GradeDef, no: number): Lesson {
  const m = g.mitori
  const shape = m.chars ? `${m.terms}口・${m.chars}字（2〜4けたが混ざる）` : `${m.digits[0]}けた・${m.terms}口`
  const slides: Slide[] = [
    examSlide(g),
    {
      title: '見取算の形',
      body: `${g.name}の見取算は **${shape}** を10題。\n前半は足し算だけ、後半は引き算（−）が混ざる題が出ます（割合は目安）。\n1題の目安は**約${m.pace}秒**。アプリのそろばんは実物より時間がかかるので、最初は正確さを優先しよう。`,
      demo: mitoriProblem(g, m.mixedFrom, Math.random, 3),
    },
    {
      title: '速く正確に解くコツ',
      body: '・**一の位をそろえる**：桁数がちがう数が混ざっても、一の位はいつも同じ軸\n・数は**2けたずつ**区切って読む（4,378 →「43」「78」）\n・引き算の口は**符号（−）を先に見る**\n・途中の合計は覚えなくていい。珠が覚えてくれる\n・終わったら盤の数をそのまま答えにする',
    },
  ]
  return {
    id: `k${g.key}m`,
    course: 'K',
    no,
    title: `${g.name} 見取算`,
    goal: `${shape}・10題`,
    board: mitoriBoard(g),
    targetSec: m.pace * 10,
    slides,
    gen: (mode: Mode, i: number, rng: Rng) =>
      mode === 'guided' ? mitoriProblem(g, i === 2 ? m.mixedFrom : 0, rng, 3) : mitoriProblem(g, i, rng),
  }
}

const MUL_DEMO: Record<string, Problem> = {
  '2x1': { kind: 'mul', a: 46, b: 7 },
  '3x1': { kind: 'mul', a: 247, b: 6 },
  '3x2': { kind: 'mul', a: 247, b: 38 },
}

function mulLesson(g: GradeDef, no: number): Lesson {
  const d = g.mul
  return {
    id: `k${g.key}x`,
    course: 'K',
    no,
    title: `${g.name} かけ算`,
    goal: d.label,
    board: B7,
    targetSec: d.pace * 10,
    slides: [
      {
        title: `${g.name}のかけ算`,
        body: `**${d.label}** が${d.count}題。\n「実法」は、かけられる数（実）とかける数（法）のこと。「実法合わせて${d.combos[0][0] + d.combos[0][1]}けた」は、2つの数の桁数の合計です。\n1題の目安は**約${d.pace}秒**。`,
        demo: MUL_DEMO[`${d.combos[0][0]}x${d.combos[0][1]}`],
      },
      {
        title: 'まちがえないコツ',
        body: '・答えを置く場所（定位）は、**かけられる数とかける数の桁数を足した位置**から\n・九九は必ず**2けた**で（3×2＝「06」）\n・0が入っている数でも、「00」として**位置は1つ進む**\n・置いた答えは最後にもう一度、位を確認',
      },
    ],
    gen: (_mode: Mode, i: number, rng: Rng) => mulProblem(g, i, rng),
  }
}

function divLesson(g: GradeDef, no: number): Lesson {
  const d = g.div!
  const [b0, q0] = d.combos[d.combos.length - 1]
  return {
    id: `k${g.key}d`,
    course: 'K',
    no,
    title: `${g.name} わり算`,
    goal: d.label,
    board: D9,
    targetSec: d.pace * 10,
    slides: [
      {
        title: `${g.name}のわり算`,
        body: `**${d.label}** が${d.count}題。どれも割り切れます。\n「法商」は、割る数（法）と答え（商）のこと。「法商合わせて${b0 + q0}けた」は、2つの桁数の合計です。\n1題の目安は**約${d.pace}秒**。`,
        demo: b0 === 1 ? { kind: 'div', a: 744, b: 6 } : { kind: 'div', a: 1938, b: 34 },
      },
      {
        title: 'まちがえないコツ',
        body: '・商を立てる場所は「割られる数の頭が割る数より大きければ**2つ左**、小さければ**1つ左**」\n・割る数が2けたのときは、**頭の数字で見当**をつけて、引けなければ1つ小さく直す\n・商の途中に0が入ることがある（例：618÷3＝206）\n・最後に盤に残るのが答え（商）',
      },
    ],
    gen: (_mode: Mode, i: number, rng: Rng) => divProblem(g, i, rng),
  }
}

function buildCourse(): Course {
  let no = 1
  const stages = GRADES.map((g) => {
    const lessons: Lesson[] = [mitoriLesson(g, no++), mulLesson(g, no++)]
    if (g.div) lessons.push(divLesson(g, no++))
    return { title: g.name, lessons, exam: g.key, prereq: g.prereq }
  })
  return {
    id: 'K',
    title: '珠算検定 対策',
    subtitle: '日商・日珠連の珠算能力検定 10級〜6級',
    stages,
  }
}

export const courseK: Course = buildCourse()

export { fmtMin }
