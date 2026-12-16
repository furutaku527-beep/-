import type { BoardSpec } from '../logic/board'
import { genKuku, genMul } from '../logic/generator'
import type { Course, Lesson } from './types'

const B7: BoardSpec = { rods: 7, unit: 0 }

const lessons: Lesson[] = [
  {
    id: 'b1',
    course: 'B',
    no: 1,
    title: '九九を「2桁」で言う',
    goal: 'かけ算の土台。九九の答えを2桁で考える',
    board: B7,
    targetSec: 60,
    slides: [
      {
        title: 'そろばんのかけ算は九九が命',
        body: 'そろばんのかけ算は、**九九の答えを珠に足していくだけ**です。\nだから九九がスラスラ出ることが一番大事。足し算コースで覚えた補数の技もそのまま使います。',
      },
      {
        title: '答えは必ず2桁で考える',
        body: 'そろばんでは九九の答えを**必ず2桁**で考えます。\n2×3＝**06**（ゼロロク）\n3×3＝**09**\n4×5＝**20**\n1桁の答えは前に0を付けて「06」。この0が、珠を置く場所を決める大事な役目をします。',
        table: [
          ['九九', '2桁で'],
          ['2×3', '06'],
          ['3×3', '09'],
          ['7×8', '56'],
          ['9×1', '09'],
        ],
      },
      {
        title: '練習のしかた',
        body: '九九のクイズです（答えはふつうの数で入力してOK）。\nテストは全部の段からランダムに出ます。',
      },
    ],
    gen: (mode, i, rng) =>
      mode === 'test' ? genKuku(rng) : genKuku(rng, i < 5 ? [6, 7, 8, 9] : undefined),
  },
  {
    id: 'b2',
    course: 'B',
    no: 2,
    title: '両落としと 1桁×1桁',
    goal: '答えを置く場所（定位）を覚える',
    board: B7,
    targetSec: 70,
    slides: [
      {
        title: '両落とし（りょうおとし）',
        body: '今いちばん広く教えられているかけ算のやり方です。\n**かけられる数も、かける数も、そろばんに置きません**（両方「落とす」）。\n問題を見ながら、九九の答えだけを珠に入れていきます。',
      },
      {
        title: '答えを置く場所（定位）',
        body: '答えの位置は桁数の合計で決まります。\n**かけられる数の桁数＋かける数の桁数**\nこの数を、一の位から左へ数えた桁に、最初の九九の答えの「十の位の数字」を置きます。\n例：3×4 → 1桁＋1桁＝2 → 十の位から「12」',
      },
      {
        title: 'やってみよう：3×4',
        body: '3×4＝12 → 十の位に1、一の位に2',
        demo: { kind: 'mul', a: 3, b: 4 },
      },
      {
        title: '答えが1桁のとき：2×3',
        body: '2×3＝06 → 十の位は0なので何もせず、一の位に6\n「06」と2桁で考えておけば、置く場所を間違えません。',
        demo: { kind: 'mul', a: 2, b: 3 },
      },
    ],
    gen: (_m, _i, rng) => genMul({ a: 1, b: 1 }, rng),
  },
  {
    id: 'b3',
    course: 'B',
    no: 3,
    title: '2桁×1桁',
    goal: '九九を1つ右にずらして足していく',
    board: B7,
    targetSec: 100,
    slides: [
      {
        title: '1桁ずつ九九をする',
        body: '例：23×4（2桁＋1桁＝3 → 百の位から）\n① 2×4＝08 → 百の位に0、十の位に8\n② 3×4＝12 → **1つ右にずらして**、十の位に1、一の位に2を足す → 92',
        demo: { kind: 'mul', a: 23, b: 4 },
      },
      {
        title: 'ずらして、重ねて足す',
        body: 'かけられる数の次の数字に進んだら、**九九の答えを置く場所を1つ右へ**。\n前の答えに重ねて足すので繰り上がりも起こります（足し算の練習が活きる！）\n例：68×7 → 476',
        demo: { kind: 'mul', a: 68, b: 7 },
      },
    ],
    gen: (_m, _i, rng) => genMul({ a: 2, b: 1 }, rng),
  },
  {
    id: 'b4',
    course: 'B',
    no: 4,
    title: '3桁×1桁',
    goal: '3回の九九を正確に重ねる',
    board: B7,
    targetSec: 130,
    slides: [
      {
        title: '3桁でも同じリズム',
        body: '例：347×6（3桁＋1桁＝4 → 千の位から）\n3×6＝18 → 千・百の位\n4×6＝24 → 百・十の位\n7×6＝42 → 十・一の位\n1つずつ右にずらして足していくだけ → 2,082',
        demo: { kind: 'mul', a: 347, b: 6 },
      },
      {
        title: 'コツ',
        body: '・今どの数字をかけているか、問題の数字を指でなぞりながら進める\n・九九の答えの「十の位」を入れる桁を先に確認してから弾く',
      },
    ],
    gen: (_m, _i, rng) => genMul({ a: 3, b: 1 }, rng),
  },
  {
    id: 'b5',
    course: 'B',
    no: 5,
    title: '2桁×2桁',
    goal: 'かける数が2桁になる',
    board: B7,
    targetSec: 160,
    slides: [
      {
        title: 'かける数も2桁',
        body: '例：23×45（2桁＋2桁＝4 → 千の位から）\nかけられる数の「2」に、かける数の「4」「5」を順にかける：\n① 2×4＝08（千・百）\n② 2×5＝10（百・十）\n次にかけられる数の「3」へ進み、**1つ右から**：\n③ 3×4＝12（百・十）\n④ 3×5＝15（十・一）→ 1,035',
        demo: { kind: 'mul', a: 23, b: 45 },
      },
      {
        title: '置く場所の覚え方',
        body: '・かける数の次の数字へ進むたびに **1つ右**\n・かけられる数の次の数字へ進んだら、さっきの**始まりの位置から1つ右**\nつまり「何番目×何番目」の番号を足した分だけ右にずれます。',
      },
    ],
    gen: (_m, _i, rng) => genMul({ a: 2, b: 2 }, rng),
  },
  {
    id: 'b6',
    course: 'B',
    no: 6,
    title: '3桁×2桁',
    goal: '6回の九九を重ねる',
    board: B7,
    targetSec: 240,
    slides: [
      {
        title: '3桁×2桁',
        body: '例：482×36（3桁＋2桁＝5 → 万の位から）\n4×3、4×6 → 8×3、8×6 → 2×3、2×6\nの順に、1つずつ右にずらしながら足していきます。→ 17,352',
        demo: { kind: 'mul', a: 482, b: 36 },
      },
    ],
    gen: (_m, _i, rng) => genMul({ a: 3, b: 2 }, rng),
  },
  {
    id: 'b7',
    course: 'B',
    no: 7,
    title: '0を含むかけ算',
    goal: '「00」でも位置は進むことを覚える',
    board: B7,
    targetSec: 180,
    slides: [
      {
        title: '0の九九は「00」',
        body: '例：305×4\n3×4＝12、0×4＝**00**、5×4＝20\n00は何も入れませんが、**置く位置は1つ右へ進みます**。ここを飛ばすと答えが10倍ずれてしまいます。',
        demo: { kind: 'mul', a: 305, b: 4 },
      },
      {
        title: '末尾の0も桁数に数える',
        body: '例：40×23（2桁＋2桁＝4 → 千の位から）\n4×2＝08、4×3＝12、0×2＝00、0×3＝00 → 920\n最後の0の分も桁数に入れるのがポイントです。',
        demo: { kind: 'mul', a: 40, b: 23 },
      },
    ],
    gen: (_m, i, rng) => {
      const specs = [
        { a: 3, b: 1, zero: true },
        { a: 2, b: 2, zero: true },
        { a: 2, b: 1, zero: true },
        { a: 3, b: 2, zero: true },
      ]
      return genMul(specs[i % specs.length], rng)
    },
  },
  {
    id: 'b8',
    course: 'B',
    no: 8,
    title: 'かけ算 仕上げテスト',
    goal: 'いろいろな桁数のかけ算',
    board: B7,
    targetSec: 300,
    slides: [
      {
        title: '仕上げテスト',
        body: '2桁×1桁から3桁×2桁まで、0を含む問題も出ます。\n・定位：桁数の合計の位置から始める\n・九九の答えは2桁で\n・1つずつ右にずらして足す\n10問中9問正解で合格！',
      },
    ],
    gen: (_m, i, rng) => {
      const specs = [
        { a: 2, b: 1 },
        { a: 3, b: 1 },
        { a: 2, b: 2 },
        { a: 3, b: 2, zero: true },
        { a: 3, b: 2 },
      ]
      return genMul(specs[i % specs.length], rng)
    },
  },
]

export const courseB: Course = {
  id: 'B',
  title: 'かけ算',
  subtitle: '九九から3桁×2桁まで（両落とし）',
  stages: [
    { title: 'ステージ1　かけ算の基本', lessons: lessons.slice(0, 2) },
    { title: 'ステージ2　桁を増やす', lessons: lessons.slice(2, 6) },
    { title: 'ステージ3　仕上げ', lessons: lessons.slice(6) },
  ],
}
