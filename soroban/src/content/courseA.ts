import type { BoardSpec } from '../logic/board'
import {
  type CalcSpec,
  type Rng,
  genCalc,
  genComp10,
  genComp5,
  genRead,
  genSet,
} from '../logic/generator'
import type { TechKey } from '../logic/planner'
import type { Problem } from '../logic/problems'
import type { Course, Lesson, Mode } from './types'

const B5: BoardSpec = { rods: 5, unit: 0 }
const B7: BoardSpec = { rods: 7, unit: 0 }
const B9: BoardSpec = { rods: 9, unit: 0 }

const ADD_D1: TechKey[] = ['add.d1']
const ADD_D: TechKey[] = [...ADD_D1, 'add.d5']
const ADD_F: TechKey[] = [...ADD_D, 'add.f']
const ADD_T: TechKey[] = [...ADD_F, 'add.t']
const ADD_TF: TechKey[] = [...ADD_T, 'add.tf']
const ADD_ALL: TechKey[] = [...ADD_TF, 'add.chain']
const SUB_D: TechKey[] = ['sub.d1', 'sub.d5']
const SUB_F: TechKey[] = [...SUB_D, 'sub.f']
const SUB_T: TechKey[] = [...SUB_F, 'sub.t']
const SUB_TF: TechKey[] = [...SUB_T, 'sub.tf']
const SUB_ALL: TechKey[] = [...SUB_TF, 'sub.chain']
export const ALL_TECHS: TechKey[] = [...ADD_ALL, ...SUB_ALL]

/** 見取り算レッスンの問題生成（クイズを先頭に混ぜられる） */
function calcGen(
  board: BoardSpec,
  spec: CalcSpec | ((mode: Mode, i: number) => CalcSpec),
  quiz?: { gen: (rng: Rng) => Problem; practice: number; test: number },
) {
  return (mode: Mode, i: number, rng: Rng): Problem => {
    if (quiz) {
      const n = mode === 'practice' ? quiz.practice : mode === 'test' ? quiz.test : 0
      if (i < n) return quiz.gen(rng)
    }
    const s = typeof spec === 'function' ? spec(mode, i) : spec
    return genCalc(s, board, rng)
  }
}

const TABLE5 = [
  ['数', '5の相棒'],
  ['1', '4'],
  ['2', '3'],
  ['3', '2'],
  ['4', '1'],
]

const TABLE10 = [
  ['数', '10の相棒'],
  ['1', '9'],
  ['2', '8'],
  ['3', '7'],
  ['4', '6'],
  ['5', '5'],
]

const lessons: Lesson[] = [
  // ───────────── ステージ0：基本 ─────────────
  {
    id: 'a1',
    course: 'A',
    no: 1,
    title: 'そろばんの形と数の表し方',
    goal: '珠の意味を知り、0〜9を置けるようになる',
    board: B5,
    targetSec: 60,
    slides: [
      {
        title: 'そろばんの各部分',
        body: 'そろばんは、縦の棒（**桁**）に珠が通った計算道具です。\n・真ん中の横の棒＝**梁（はり）**\n・梁の上の珠＝**5珠（ごだま）**　1つで「5」\n・梁の下の珠＝**1珠（いちだま）**　1つで「1」\n・梁の上の点＝**定位点（ていいてん）**　位の目印',
        show: 0,
      },
      {
        title: '珠は「梁にくっつくと」数になる',
        body: '珠が梁から**離れている**ときは0。\n梁に**くっついた珠だけ**を数えます。\n1珠を1つ梁に寄せると「1」、2つで「2」、4つで「4」。\n▶ を押すとお手本が動きます。',
        demo: { kind: 'calc', terms: [1, 1, 1, 1] },
      },
      {
        title: '5〜9は「5珠＋1珠」',
        body: '5は1珠5つではなく、**5珠1つ**で表します。\n6＝5珠＋1珠1つ\n7＝5珠＋1珠2つ\n8＝5珠＋1珠3つ\n9＝5珠＋1珠4つ',
        demo: { kind: 'calc', terms: [5, 1, 1, 1, 1] },
      },
      {
        title: '珠の動かし方（このアプリ）',
        body: '珠を**タップ**すると動きます。\n・5珠：タップで梁に付く／離れる\n・離れている1珠をタップ → **その珠まで**まとめて梁に寄る\n・付いている1珠をタップ → **その珠から下**がまとめて離れる\n下のそろばんで0〜9を自由に置いてみよう。',
        play: true,
      },
      {
        title: 'まとめ',
        body: '・梁にくっついた珠だけを数える\n・1珠は1、5珠は5\n・6〜9は5珠と1珠の組み合わせ\n次は「お手本つき」で、**光る珠**を動かして数を置いてみよう。',
      },
    ],
    gen: (mode, i, rng) => {
      if (mode === 'guided') return { kind: 'set', value: [3, 5, 8, 2, 9, 6][i % 6] }
      if (mode === 'test') return i < 6 ? genSet([1, 1], rng) : genRead([1, 1], rng)
      return i % 2 === 0 ? genSet([1, 1], rng) : genRead([1, 1], rng)
    },
    counts: { guided: 4 },
  },
  {
    id: 'a2',
    course: 'A',
    no: 2,
    title: '指の使い方とご破算',
    goal: '親指・人差し指の使い分けと、2桁の数を置く',
    board: B5,
    targetSec: 60,
    slides: [
      {
        title: '使う指は2本だけ',
        body: 'そろばんは**親指**と**人差し指**の2本で弾きます（2本指法）。\n・**親指**：1珠を**入れる**（下から上へ）\n・**人差し指**：1珠を**払う**（上から下へ）\n・**人差し指**：5珠を入れる・払う（両方）\nお手本では、どの指を使うかも表示されます。',
      },
      {
        title: '5珠と1珠を同時に（はさみ玉）',
        body: '6〜9を置くときは、5珠と1珠を**同時に**動かします。\n親指と人差し指で珠をつまむように動かすので「はさみ玉」といいます。\n例：7＝人差し指で5珠を下ろしながら、親指で1珠を2つ上げる',
        demo: { kind: 'set', value: 7 },
      },
      {
        title: 'ご破算（ごはさん）',
        body: '計算を始める前に、すべての珠を梁から離して0にすることを**ご破算**といいます。\n実物では\n① そろばんを手前に傾けて1珠を下に落とす\n② 平らに戻し、人差し指で梁の上を左から右へなでて5珠を払う\nアプリでは「ご破算」ボタンを押します。',
      },
      {
        title: '置くのは大きい位から',
        body: '2桁以上の数は、**左（大きい位）から順に**置きます。読むのと同じ順番です。\n例：38 → 十の位に3、一の位に8',
        demo: { kind: 'set', value: 38 },
      },
      {
        title: '上達のコツ',
        body: '・珠は**強く弾かず、軽く速く**\n・弾いた指は次の桁へすぐ移動\n・実物のそろばんがあれば、アプリと同じ指使いで一緒に練習すると効果バツグン',
      },
    ],
    gen: (mode, i, rng) => {
      if (mode === 'guided') return { kind: 'set', value: [7, 38, 96][i % 3] }
      if (mode === 'practice' && i < 4) return genSet([1, 1], rng)
      return genSet([2, 2], rng)
    },
  },
  {
    id: 'a3',
    course: 'A',
    no: 3,
    title: '大きな数を置く・読む',
    goal: '位と定位点を使って、5桁までの数を置く・読む',
    board: B5,
    targetSec: 90,
    slides: [
      {
        title: '位（くらい）と桁',
        body: '右から順に、一の位・十の位・百の位・千の位・万の位…と並びます。\nこのアプリでは**一番右の桁が一の位**です（盤の下に位の名前が出ます）。',
        show: 0,
      },
      {
        title: '定位点は3桁ごとの目印',
        body: '梁の上の点（定位点）は**3桁ごと**に付いています。\n数字のカンマ（1,000）と同じ位置なので、大きな数でも位を見失いません。\nこの盤では一の位と千の位に点があります。',
        show: 1000,
      },
      {
        title: '0の桁は何もしない',
        body: '305 を置くとき、十の位は0なので**珠を動かさずに飛ばします**。\n桁が1つずれると全然違う数になるので、位を確かめながら置こう。',
        demo: { kind: 'set', value: 305 },
      },
      {
        title: '読むときも左から',
        body: '盤面を読むときは、左の桁から「千…百…十…一」と読みます。\nいちばん左の何も置いていない桁は読みません。\nこの盤面は「4,062」です。',
        show: 4062,
      },
      {
        title: '練習のしかた',
        body: '「置く」問題と「読む」問題が出ます。\n読む問題はテンキーで数字を入力します。',
      },
    ],
    gen: (mode, i, rng) => {
      if (mode === 'guided') return { kind: 'set', value: [305, 4062, 12345][i % 3] }
      const d: [number, number] = mode === 'test' ? [3, 5] : [2, 4]
      return i % 2 === 0 ? genSet(d, rng) : genRead(d, rng)
    },
  },

  // ───────────── ステージ1：足し算 ─────────────
  {
    id: 'a4',
    course: 'A',
    no: 4,
    title: '足し算① 1珠だけで足す',
    goal: '1珠を入れるだけの足し算',
    board: B5,
    targetSec: 60,
    slides: [
      {
        title: 'そろばんの足し算の流れ',
        body: '① ご破算（全部0にする）\n② 最初の数を置く\n③ 足す数を、その上に**入れる**\n④ 盤面に残った数が答え\n答えを別に覚える必要はありません。**珠そのものが答え**です。',
      },
      {
        title: '1珠を入れるだけ',
        body: '例：2＋1\n2を置いて、一の位に1珠を1つ入れる → 3\n梁から離れた1珠が残っていれば、そのまま親指で入れられます。',
        demo: { kind: 'calc', terms: [2, 1] },
      },
      {
        title: '5珠があっても同じ',
        body: '例：6＋3\n6（5珠＋1珠1つ）に、1珠を3つ入れる → 9\n5珠はそのままで、1珠だけ動かします。',
        demo: { kind: 'calc', terms: [6, 3] },
      },
      {
        title: '続けて足す（3口）',
        body: '例：1＋2＋1\n足す数を順番に入れていくだけ。途中の答えを覚えておく必要はありません。',
        demo: { kind: 'calc', terms: [1, 2, 1] },
      },
    ],
    gen: calcGen(B5, (mode) => ({
      terms: mode === 'guided' ? [2, 2] : [2, 3],
      digits: [1, 1],
      ops: 'add',
      allow: ADD_D1,
      max: 9,
    })),
  },
  {
    id: 'a5',
    course: 'A',
    no: 5,
    title: '足し算② 5珠を使って足す',
    goal: '5〜9を「5といくつ」で入れる',
    board: B5,
    targetSec: 60,
    slides: [
      {
        title: '5を足す',
        body: '例：3＋5\n5珠を人差し指で下ろすだけ → 8',
        demo: { kind: 'calc', terms: [3, 5] },
        preset: true,
      },
      {
        title: '6〜9を足す（はさみ玉）',
        body: '例：2＋7\n7＝5と2。5珠と1珠2つを**同時に**入れる → 9',
        demo: { kind: 'calc', terms: [2, 7] },
        preset: true,
      },
      {
        title: 'ポイント',
        body: '6・7・8・9を足すときは「5といくつ」に分けて考えます。\n6＝5と1、7＝5と2、8＝5と3、9＝5と4',
      },
    ],
    gen: calcGen(B5, (mode) => ({
      terms: mode === 'guided' ? [2, 2] : [2, 3],
      digits: [1, 1],
      ops: 'add',
      allow: ADD_D,
      require: ['add.d5'],
      max: 9,
    })),
  },
  {
    id: 'a6',
    course: 'A',
    no: 6,
    title: '足し算③ 5の補数',
    goal: '「5を入れて相棒を払う」をマスター',
    board: B5,
    targetSec: 80,
    slides: [
      {
        title: '困った…入らない！',
        body: '例：3＋4\n3を置くと、残っている1珠は1つだけ。4つ入れたいのに足りません。\nこんなときに使うのが**5の補数**です。',
        show: 3,
      },
      {
        title: '5の相棒（5の補数）',
        body: '足して5になる組を「**5の相棒**」と覚えます。\n例：4の相棒は1、3の相棒は2',
        table: TABLE5,
      },
      {
        title: 'ルール：5を入れて、相棒を払う',
        body: '足したい数が1珠で入らないときは\n**「5を入れて、相棒を払う」**\n＋4 → 5を入れて1を払う\n＋3 → 5を入れて2を払う\n＋2 → 5を入れて3を払う\n＋1 → 5を入れて4を払う\n「4足す」＝「5足して1引く」なので、答えは同じになります。',
      },
      {
        title: 'やってみよう：3＋4',
        body: '3に4を足す → 5を入れて、相棒の1を払う → 7',
        demo: { kind: 'calc', terms: [3, 4] },
        preset: true,
      },
      {
        title: 'もう1つ：4＋1',
        body: '4に1を足す → 5を入れて、相棒の4を払う → 5\n並んだ1珠が全部下りて、5珠に変わります。',
        demo: { kind: 'calc', terms: [4, 1] },
        preset: true,
      },
      {
        title: '相棒は「考えずに」出るように',
        body: '練習では最初に「5の相棒」クイズが出ます。\n数を見た瞬間に相棒が浮かぶようになるのが上達の近道です。',
      },
    ],
    gen: calcGen(
      B5,
      (mode) => ({
        terms: mode === 'guided' ? [2, 2] : [2, 3],
        digits: [1, 1],
        ops: 'add',
        allow: ADD_F,
        require: ['add.f'],
        max: 9,
      }),
      { gen: genComp5, practice: 3, test: 2 },
    ),
  },
  {
    id: 'a7',
    course: 'A',
    no: 7,
    title: '足し算④ 10の補数（繰り上がり）',
    goal: '「相棒を払って左に1」をマスター',
    board: B5,
    targetSec: 90,
    slides: [
      {
        title: '一の位に入りきらない',
        body: '例：8＋5\n答えは13。一の位だけでは表せないので、**十の位に1（＝10）を入れ**ます。\nでも10入れると5多すぎるので、一の位から5を払います。',
        show: 8,
      },
      {
        title: '10の相棒（10の補数）',
        body: '足して10になる組を「**10の相棒**」と覚えます。',
        table: TABLE10,
      },
      {
        title: 'ルール：相棒を払って、左に1を入れる',
        body: '足したい数がその桁に入らないときは\n**「相棒を払って、左の桁に1を入れる」**\n＋9 → 1を払って、左に1\n＋8 → 2を払って、左に1\n＋7 → 3を払って、左に1　…\n順番は「**払ってから入れる**」（右の桁が先）。',
      },
      {
        title: 'やってみよう：8＋5',
        body: '5の相棒は5。5珠を払って、十の位に1を入れる → 13',
        demo: { kind: 'calc', terms: [8, 5] },
        preset: true,
      },
      {
        title: 'もう1つ：9＋3',
        body: '3の相棒は7。7（5珠と1珠2つ）を払って、十の位に1 → 12',
        demo: { kind: 'calc', terms: [9, 3] },
        preset: true,
      },
      {
        title: 'どの方法を使う？見分け方',
        body: '① まず「そのまま入るか？」を見る\n② 1珠が足りないだけ（合計が9以下）→ **5の補数**\n③ その桁に収まらない（合計が10以上）→ **10の補数**',
      },
    ],
    gen: calcGen(
      B5,
      (mode) => ({
        terms: mode === 'guided' ? [2, 2] : [2, 3],
        digits: [1, 1],
        ops: 'add',
        allow: ADD_T,
        require: ['add.t'],
        max: 99,
      }),
      { gen: genComp10, practice: 3, test: 2 },
    ),
  },
  {
    id: 'a8',
    course: 'A',
    no: 8,
    title: '足し算⑤ 合わせ技（5と10）',
    goal: '10の補数の中で5の補数を使う',
    board: B5,
    targetSec: 90,
    slides: [
      {
        title: '10の補数で…払えない！',
        body: '例：5＋6\n6の相棒は4。「4を払って左に1」…でも一の位には5珠しかなく、**1珠を4つ払えません**。',
        show: 5,
      },
      {
        title: '払えないときは5の補数（引き算版）',
        body: '4を払いたいけど払えない → **「1を入れて5を払う」**（4引く＝1足して5引く）\nつまり 5＋6 は\n① 1を入れる\n② 5を払う\n③ 十の位に1を入れる → 11',
        demo: { kind: 'calc', terms: [5, 6] },
        preset: true,
      },
      {
        title: 'よく出る場面',
        body: '一の位が5〜8のときに、6〜9を足すと出てきます。\n例：5＋6、6＋7、7＋8、5＋9 …\n合言葉：「相棒を払う。払えなければ**相棒の相棒を入れて5を払う**」',
        demo: { kind: 'calc', terms: [7, 6] },
        preset: true,
      },
    ],
    gen: calcGen(B5, (mode) => ({
      terms: mode === 'guided' ? [2, 2] : [2, 3],
      digits: [1, 1],
      ops: 'add',
      allow: ADD_TF,
      require: ['add.tf'],
      max: 99,
    })),
  },
  {
    id: 'a9',
    course: 'A',
    no: 9,
    title: '足し算⑥ 連続繰り上がり',
    goal: '99＋1 のように何桁も繰り上がる',
    board: B5,
    targetSec: 100,
    slides: [
      {
        title: '繰り上がった先が9だったら？',
        body: '例：99＋1\n一の位：1が入らない → 9を払って十の位に1\n十の位も9なので入らない → 9を払って百の位に1 → 100',
        demo: { kind: 'calc', terms: [99, 1] },
        preset: true,
      },
      {
        title: 'ルール',
        body: '繰り上がりの1が入らないときは、**その桁の9を払って、さらに左に1**。\n何桁続いても同じことを繰り返すだけです。\n例：995＋7 → 1,002',
        demo: { kind: 'calc', terms: [995, 7] },
        preset: true,
      },
    ],
    gen: calcGen(B5, (mode) => ({
      terms: mode === 'guided' ? [2, 2] : [2, 3],
      firstDigits: [2, 3],
      digits: [1, 1],
      ops: 'add',
      allow: ADD_ALL,
      require: ['add.chain'],
      max: 9999,
    })),
  },

  // ───────────── ステージ2：引き算 ─────────────
  {
    id: 'a10',
    course: 'A',
    no: 10,
    title: '引き算① そのまま払う',
    goal: '1珠・5珠を直接払う引き算',
    board: B5,
    targetSec: 60,
    slides: [
      {
        title: '引き算は「払う」',
        body: '足し算で珠を入れたように、引き算は**珠を払い**ます。\n1珠を払うのは人差し指です。\n例：8−3 → 1珠を3つ払う → 5',
        demo: { kind: 'calc', terms: [8, -3] },
        preset: true,
      },
      {
        title: '5珠も払う',
        body: '例：9−6\n6＝5と1。5珠と1珠1つを同時に払う → 3',
        demo: { kind: 'calc', terms: [9, -6] },
        preset: true,
      },
    ],
    gen: calcGen(B5, (mode) => ({
      terms: mode === 'guided' ? [2, 2] : [2, 3],
      digits: [1, 1],
      ops: 'sub',
      allow: SUB_D,
      require: ['sub.d5'],
      max: 9,
    })),
  },
  {
    id: 'a11',
    course: 'A',
    no: 11,
    title: '引き算② 5の補数',
    goal: '「相棒を入れて5を払う」をマスター',
    board: B5,
    targetSec: 80,
    slides: [
      {
        title: '払う1珠が足りない！',
        body: '例：7−4\n7は5珠＋1珠2つ。1珠を4つ払いたいのに2つしかありません。',
        show: 7,
      },
      {
        title: 'ルール：相棒を入れて、5を払う',
        body: '**「相棒を入れて、5を払う」**\n−4 → 1を入れて5を払う\n−3 → 2を入れて5を払う\n−2 → 3を入れて5を払う\n−1 → 4を入れて5を払う\n（4引く＝1足して5引く）',
        table: TABLE5,
      },
      {
        title: 'やってみよう：7−4',
        body: '4の相棒は1。1を入れて、5珠を払う → 3',
        demo: { kind: 'calc', terms: [7, -4] },
        preset: true,
      },
      {
        title: 'もう1つ：5−1',
        body: '1の相棒は4。1珠を4つ入れて、5珠を払う → 4',
        demo: { kind: 'calc', terms: [5, -1] },
        preset: true,
      },
    ],
    gen: calcGen(
      B5,
      (mode) => ({
        terms: mode === 'guided' ? [2, 2] : [2, 3],
        digits: [1, 1],
        ops: 'sub',
        allow: SUB_F,
        require: ['sub.f'],
        max: 9,
      }),
      { gen: genComp5, practice: 2, test: 1 },
    ),
  },
  {
    id: 'a12',
    course: 'A',
    no: 12,
    title: '引き算③ 10の補数（繰り下がり）',
    goal: '「左から1を払って相棒を入れる」をマスター',
    board: B5,
    targetSec: 90,
    slides: [
      {
        title: 'その桁から引けない！',
        body: '例：12−5\n一の位は2。5は引けません。\nそこで**十の位から1（＝10）を払い**、引きすぎた分（10−5＝5）を一の位に入れます。',
        show: 12,
      },
      {
        title: 'ルール：左から1を払って、相棒を入れる',
        body: '**「左の桁から1を払って、相棒を入れる」**\n−9 → 左から1払って、1を入れる\n−8 → 左から1払って、2を入れる\n−7 → 左から1払って、3を入れる　…\n足し算とは逆で「**左が先**」（10を払ってから、相棒を入れる）。',
        table: TABLE10,
      },
      {
        title: 'やってみよう：12−5',
        body: '十の位から1を払い、5の相棒5（5珠）を入れる → 7',
        demo: { kind: 'calc', terms: [12, -5] },
        preset: true,
      },
      {
        title: 'もう1つ：15−8',
        body: '十の位から1を払い、8の相棒2を入れる → 7',
        demo: { kind: 'calc', terms: [15, -8] },
        preset: true,
      },
    ],
    gen: calcGen(
      B5,
      (mode) => ({
        terms: mode === 'guided' ? [2, 2] : [2, 3],
        firstDigits: [2, 2],
        digits: [1, 1],
        ops: 'sub',
        allow: SUB_T,
        require: ['sub.t'],
      }),
      { gen: genComp10, practice: 2, test: 1 },
    ),
  },
  {
    id: 'a13',
    course: 'A',
    no: 13,
    title: '引き算④ 合わせ技（10と5）',
    goal: '繰り下がりの中で5の補数を使う',
    board: B5,
    targetSec: 90,
    slides: [
      {
        title: '相棒が入らない！',
        body: '例：13−6\n十の位から1を払って、相棒の4を入れたい。\nでも一の位は3（1珠3つ）で、1珠はあと1つしか入りません。',
        show: 13,
      },
      {
        title: '入らないときは5の補数（足し算版）',
        body: '4が入らない → **「5を入れて1を払う」**\nつまり 13−6 は\n① 十の位から1を払う\n② 5を入れる\n③ 1を払う → 7',
        demo: { kind: 'calc', terms: [13, -6] },
        preset: true,
      },
      {
        title: 'もう1つ：14−9',
        body: '十の位から1を払い、相棒1を入れたい → 入らないので5を入れて4を払う → 5',
        demo: { kind: 'calc', terms: [14, -9] },
        preset: true,
      },
    ],
    gen: calcGen(B5, (mode) => ({
      terms: mode === 'guided' ? [2, 2] : [2, 3],
      firstDigits: [2, 2],
      digits: [1, 1],
      ops: 'sub',
      allow: SUB_TF,
      require: ['sub.tf'],
    })),
  },
  {
    id: 'a14',
    course: 'A',
    no: 14,
    title: '引き算⑤ 連続繰り下がり',
    goal: '100−1 のように何桁も繰り下がる',
    board: B5,
    targetSec: 100,
    slides: [
      {
        title: '借りる先が0だったら？',
        body: '例：100−1\n一の位から1は引けない → 十の位から借りたい…でも十の位も0。\nそこで**百の位から1を払い**、十の位に9、一の位に相棒の9を入れます。',
        demo: { kind: 'calc', terms: [100, -1] },
        preset: true,
      },
      {
        title: 'ルール',
        body: '借りる桁が0のときは、**さらに左から1を払って、0だった桁には9を入れる**。\n「100−1＝99」の形を覚えておくと分かりやすいです。\n例：1,002−5 → 997',
        demo: { kind: 'calc', terms: [1002, -5] },
        preset: true,
      },
    ],
    gen: calcGen(B5, (mode) => ({
      terms: mode === 'guided' ? [2, 2] : [2, 3],
      firstDigits: [3, 3],
      digits: [1, 1],
      ops: 'sub',
      allow: SUB_ALL,
      require: ['sub.chain'],
    })),
  },

  // ───────────── ステージ3：実力アップ ─────────────
  {
    id: 'a15',
    course: 'A',
    no: 15,
    title: '足し算と引き算のまぜこぜ',
    goal: '1桁の＋−が混ざった3〜5口',
    board: B5,
    targetSec: 120,
    slides: [
      {
        title: '＋と−が混ざっても同じ',
        body: '見取り算（たて書きの計算）では、足し算と引き算が混ざります。\n**符号をよく見て**、入れるか払うかを切り替えましょう。',
        demo: { kind: 'calc', terms: [8, 7, -6] },
      },
      {
        title: '上達のコツ',
        body: '・数を見たら「そのまま？5の補数？10の補数？」を一瞬で判断\n・迷ったらヒントでお手本を確認\n・速さより、まず**正確さ**',
      },
    ],
    gen: calcGen(B5, (mode) => ({
      terms: mode === 'guided' ? [3, 3] : [3, 5],
      firstDigits: [1, 2],
      digits: [1, 1],
      ops: 'mix',
      allow: ALL_TECHS,
      max: 99,
    })),
  },
  {
    id: 'a16',
    course: 'A',
    no: 16,
    title: '2桁の足し算',
    goal: '大きい位から足す',
    board: B5,
    targetSec: 150,
    slides: [
      {
        title: '大きい位から足す',
        body: 'そろばんは筆算と違って、**十の位から先に**足します。\n例：37＋48\n① 十の位：3に4を足す（5の補数）→ 7\n② 一の位：7に8を足す（10の補数）→ 2を払って十の位に1 → 85',
        demo: { kind: 'calc', terms: [37, 48] },
        preset: true,
      },
      {
        title: '繰り上がりは左の桁へ',
        body: '一の位の繰り上がりは、すでに足し終わった十の位に入れます。\n（それで十の位がさらに繰り上がることもあります）\n例：56＋47 → 103',
        demo: { kind: 'calc', terms: [56, 47] },
        preset: true,
      },
      {
        title: '指の位置を合わせる',
        body: '2桁の数を足すときは、まず人差し指を**十の位**に合わせてから始めると、位を間違えません。',
      },
    ],
    gen: calcGen(B5, (mode) => ({
      terms: mode === 'guided' ? [2, 2] : [2, 3],
      firstDigits: [2, 2],
      digits: [2, 2],
      ops: 'add',
      allow: ADD_ALL,
      max: 999,
    })),
  },
  {
    id: 'a17',
    course: 'A',
    no: 17,
    title: '2桁の引き算',
    goal: '2桁の引き算と＋−まぜこぜ',
    board: B5,
    targetSec: 150,
    slides: [
      {
        title: '引き算も大きい位から',
        body: '例：85−37\n① 十の位：8から3を払う → 5\n② 一の位：5から7は引けない → 十の位から1払って相棒3を入れる → 48',
        demo: { kind: 'calc', terms: [85, -37] },
        preset: true,
      },
      {
        title: '2桁のまぜこぜ',
        body: '例：64−28＋35\n符号を見て、入れる・払うを切り替えます。',
        demo: { kind: 'calc', terms: [64, -28, 35] },
      },
    ],
    gen: calcGen(B5, (mode, i) =>
      mode === 'guided' || i % 2 === 0
        ? {
            terms: [2, 2],
            firstDigits: [2, 3],
            digits: [2, 2],
            ops: 'sub',
            allow: ALL_TECHS,
            require: ['sub.t', 'sub.tf', 'sub.chain'],
          }
        : { terms: [3, 3], firstDigits: [2, 2], digits: [2, 2], ops: 'mix', allow: ALL_TECHS, max: 999 },
    ),
  },
  {
    id: 'a18',
    course: 'A',
    no: 18,
    title: '3桁の計算',
    goal: '3桁の＋−（3〜4口）',
    board: B7,
    targetSec: 200,
    slides: [
      {
        title: '3桁でもやり方は同じ',
        body: '百の位 → 十の位 → 一の位 の順に、1桁ずつ足したり引いたりするだけです。\n繰り上がり・繰り下がりはこれまでのルールそのまま。\n例：358＋467 → 825',
        demo: { kind: 'calc', terms: [358, 467] },
        preset: true,
      },
      {
        title: '定位点で位を確認',
        body: '桁数が増えると、一の位を見失いがち。\n**定位点**（3桁ごとの点）を目印に、一の位をそろえて計算しよう。\n例：604−238 → 366',
        demo: { kind: 'calc', terms: [604, -238] },
        preset: true,
      },
    ],
    gen: calcGen(B7, (mode) => ({
      terms: mode === 'guided' ? [2, 2] : [3, 4],
      firstDigits: [3, 3],
      digits: [3, 3],
      ops: 'mix',
      allow: ALL_TECHS,
    })),
  },
  {
    id: 'a19',
    course: 'A',
    no: 19,
    title: '見取り算（4桁・5口）',
    goal: '検定形式の見取り算',
    board: B9,
    targetSec: 400,
    slides: [
      {
        title: '見取り算とは',
        body: 'たて書きの数字を見ながら、上から順に足したり引いたりする計算です。そろばん検定の定番問題です。\n桁数がばらばらの数が混ざるので、**一の位をそろえる**ことが何より大事。',
      },
      {
        title: '速く正確にするコツ',
        body: '・1口ずつ「目で読む → 珠を弾く」をリズムよく\n・長い数は2桁ずつ区切って読むと楽（例：4,378 →「43」「78」）\n・途中の合計は気にしない。**珠が覚えてくれる**\n・実物のそろばんがあれば、紙に書いた問題で同じ練習を',
      },
    ],
    gen: calcGen(B9, (mode) => ({
      terms: mode === 'guided' ? [3, 3] : [5, 5],
      firstDigits: [3, 4],
      digits: [2, 4],
      ops: 'mix',
      allow: ALL_TECHS,
    })),
  },
  {
    id: 'a20',
    course: 'A',
    no: 20,
    title: '足し算・引き算 卒業テスト',
    goal: 'これまでの総まとめ',
    board: B9,
    targetSec: 360,
    slides: [
      {
        title: '卒業テスト',
        body: '1桁から4桁まで、これまでの全部の技が出ます。\n・5の補数（入れて払う／入れて5を払う）\n・10の補数（払って左に1／左から1払って入れる）\n・合わせ技、連続の繰り上がり・繰り下がり\n10問中9問正解で卒業！',
      },
    ],
    gen: (mode, i, rng) => {
      const k = mode === 'guided' ? i : i % 5
      const specs: CalcSpec[] = [
        { terms: [5, 5], digits: [1, 1], firstDigits: [1, 1], ops: 'mix', allow: ALL_TECHS },
        { terms: [3, 4], digits: [2, 2], firstDigits: [2, 2], ops: 'mix', allow: ALL_TECHS },
        { terms: [3, 3], digits: [3, 3], firstDigits: [3, 3], ops: 'mix', allow: ALL_TECHS },
        { terms: [4, 4], digits: [2, 4], firstDigits: [3, 4], ops: 'mix', allow: ALL_TECHS },
        { terms: [2, 3], digits: [1, 2], firstDigits: [3, 4], ops: 'sub', allow: ALL_TECHS, require: ['sub.chain'] },
      ]
      return genCalc(specs[k % specs.length], B9, rng)
    },
  },
]

export const courseA: Course = {
  id: 'A',
  title: 'たし算・ひき算',
  subtitle: 'そろばんの基本から見取り算まで',
  stages: [
    { title: 'ステージ0　そろばんの基本', lessons: lessons.slice(0, 3) },
    { title: 'ステージ1　足し算', lessons: lessons.slice(3, 9) },
    { title: 'ステージ2　引き算', lessons: lessons.slice(9, 14) },
    { title: 'ステージ3　実力アップ', lessons: lessons.slice(14) },
  ],
}
