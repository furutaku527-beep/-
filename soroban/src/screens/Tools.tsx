import { useEffect, useRef, useState } from 'react'
import { Keypad } from '../components/Keypad'
import { ALL_TECHS } from '../content/courseA'
import { type BoardSpec, formatNumber } from '../logic/board'
import { genCalc, randNumber } from '../logic/generator'
import {
  DIV_OPTS,
  FREE_DEFAULT,
  type FreeOpts,
  MUL_OPTS,
  freeBoard,
  freeKey,
  freeLabel,
  freePar,
  freeProblem,
  freeTitle,
} from '../content/free'
import { type FreeOutcome, type FreeScore, HINT_SCORE, addRun, fmtMs, freeScore } from '../logic/growth'
import type { Problem } from '../logic/problems'
import { playCount, playFlash, playNg, playOk, playSample, unlockAudio } from '../sfx'
import { TECH_NAMES, useStore, weakTechs } from '../store'
import type { Nav } from '../App'
import { PlayBoard } from './Explain'
import { useTapGuard } from '../components/useTapGuard'
import { BackupSection } from '../components/BackupSection'
import { TrendChart } from '../components/TrendChart'
import { Session, type SessionResult } from './Session'

const B5: BoardSpec = { rods: 5, unit: 0 }

export function Bar({ nav, title, sub }: { nav: Nav; title: string; sub?: string }) {
  return (
    <header className="bar">
      <button className="back" onClick={nav.back}>
        ‹
      </button>
      <div className="bar-title">
        {sub && <div className="bar-sub">{sub}</div>}
        <div>{title}</div>
      </div>
      <div className="bar-right" />
    </header>
  )
}

export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { v: T; t: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="choice">
      <div className="choice-label">{label}</div>
      <div className="choice-opts">
        {options.map((o) => (
          <button key={String(o.v)} className={`chip ${o.v === value ? 'on' : ''}`} onClick={() => onChange(o.v)}>
            {o.t}
          </button>
        ))}
      </div>
    </div>
  )
}

// ───────────────────────── 自由にそろばん ─────────────────────────

export function FreeBoard({ nav }: { nav: Nav }) {
  return (
    <div className="screen">
      <Bar nav={nav} title="自由にそろばん" />
      <div className="scroll">
        <p className="tip">好きな数を置いたり、紙の問題を計算したりできます。上に盤面の数が表示されます。</p>
        <PlayBoard rods={9} unit={0} />
      </div>
    </div>
  )
}

// ───────────────────────── フリー練習 ─────────────────────────

const FREE_KEY = 'soroban-free'

/** 前回の条件をおぼえておく */
function loadFree(): FreeOpts {
  try {
    return { ...FREE_DEFAULT, ...JSON.parse(localStorage.getItem(FREE_KEY) ?? '{}') }
  } catch {
    return FREE_DEFAULT
  }
}

export function FreePractice({ nav }: { nav: Nav }) {
  const [o, setO] = useState<FreeOpts>(loadFree)
  const set = <K extends keyof FreeOpts>(k: K) => (v: FreeOpts[K]) => setO((cur) => ({ ...cur, [k]: v }))
  useEffect(() => {
    try {
      localStorage.setItem(FREE_KEY, JSON.stringify(o))
    } catch {
      // 保存できなくても練習はできる
    }
  }, [o])
  const [run, setRun] = useState(0)
  const [problems, setProblems] = useState<Problem[] | null>(null)

  const key = freeKey(o)
  const rec = useStore((s) => s.free[key])
  const saveFree = useStore((s) => s.saveFree)
  const [outcome, setOutcome] = useState<(FreeOutcome & { detail: FreeScore }) | null>(null)
  const onRecord = (r: SessionResult) => {
    const detail = freeScore(r.answers, freePar(o))
    const ms = Math.round(r.answers.reduce((a, x) => a + x.ms, 0))
    const perfect = r.answers.every((x) => x.ok && !x.hinted)
    const hint = r.answers.some((x) => x.hinted)
    const run = { at: Date.now(), score: detail.score, ms, ok: r.score, n: r.total, ...(hint ? { hint } : {}) }
    const res = addRun(rec, run, freeLabel(o), perfect)
    saveFree(key, res.record)
    setOutcome({ ...res.outcome, detail })
  }

  const start = () => {
    setOutcome(null)
    const list: Problem[] = []
    for (let i = 0; i < o.count; i++) list.push(freeProblem(o, i))
    // 「いろいろ」は順番をまぜる
    if (o.kind === 'mul' && o.mul === 'mix') list.sort(() => Math.random() - 0.5)
    if (o.kind === 'div' && o.div === 'mix') list.sort(() => Math.random() - 0.5)
    setProblems(list)
    setRun((r) => r + 1)
  }

  if (problems)
    return (
      <Session
        key={run}
        title={freeTitle(o)}
        spec={freeBoard(o)}
        mode="practice"
        problems={problems}
        onRecord={onRecord}
        resultExtra={outcome && <FreeResult o={o} outcome={outcome} />}
        rowNote={(a) => (
          <>
            {fmtMs(a.ms)}
            {a.ok && a.hinted && '・💡ヒント使用'}
            <strong>{a.ok ? (a.hinted ? HINT_SCORE : 100) : 0}点</strong>
          </>
        )}
        hintConfirm={`ヒントを使うと、この問題は正解しても100点ではなく${HINT_SCORE}点になり、速さボーナスも減ります`}
        onRetry={start}
        onExit={() => setProblems(null)}
      />
    )

  /** ボーナスが 100点×k になる1問の時間 */
  const sec = (k: number) => `${Number((freePar(o) / 1000 / k).toFixed(1))}秒`
  const yesNo = [
    { v: 'no', t: 'なし' },
    { v: 'yes', t: 'あり' },
  ]
  return (
    <div className="screen">
      <Bar nav={nav} title="フリー練習" sub="自分で条件を決めて練習" />
      <div className="scroll">
        <Choice
          label="種目"
          value={o.kind}
          onChange={set('kind')}
          options={[
            { v: 'calc', t: 'たし算・ひき算' },
            { v: 'mul', t: 'かけ算' },
            { v: 'div', t: 'わり算' },
            { v: 'kuku', t: '九九クイズ' },
          ]}
        />
        {o.kind === 'calc' && (
          <>
            <Choice label="桁数" value={o.digits} onChange={set('digits')} options={[1, 2, 3, 4].map((v) => ({ v, t: `${v}桁` }))} />
            <Choice
              label="口数（数の個数）"
              value={o.terms}
              onChange={set('terms')}
              options={[2, 3, 5, 7, 10].map((v) => ({ v, t: `${v}口` }))}
            />
            <Choice
              label="種類"
              value={o.ops}
              onChange={set('ops')}
              options={[
                { v: 'add', t: '足し算だけ' },
                { v: 'mix', t: '足し算＋引き算' },
              ]}
            />
          </>
        )}
        {o.kind === 'mul' && (
          <>
            <Choice label="桁数（かけられる数×かける数）" value={o.mul} onChange={set('mul')} options={MUL_OPTS} />
            <Choice label="0を含む問題（305×4 など）" value={o.zero ? 'yes' : 'no'} onChange={(v) => set('zero')(v === 'yes')} options={yesNo} />
          </>
        )}
        {o.kind === 'div' && (
          <>
            <Choice label="桁数（割る数・商）" value={o.div} onChange={set('div')} options={DIV_OPTS} />
            <Choice label="あまりのある問題" value={o.remainder ? 'yes' : 'no'} onChange={(v) => set('remainder')(v === 'yes')} options={yesNo} />
            <Choice label="商に0が入る問題（612÷3＝204 など）" value={o.zero ? 'yes' : 'no'} onChange={(v) => set('zero')(v === 'yes')} options={yesNo} />
          </>
        )}
        {o.kind === 'kuku' && (
          <Choice
            label="種類（数字で答えます）"
            value={o.kuku}
            onChange={set('kuku')}
            options={[
              { v: 'mul', t: '九九' },
              { v: 'div', t: 'わり算九九' },
              { v: 'mix', t: 'まぜる' },
            ]}
          />
        )}
        <Choice label="問題数" value={o.count} onChange={set('count')} options={[5, 10, 20].map((v) => ({ v, t: `${v}問` }))} />
        {(o.kind === 'mul' || o.kind === 'div') && (
          <p className="tip">わからなくなったら「💡ヒント」や、間違えたときの「お手本」で確認できます。</p>
        )}
        <div className="free-best">
          {rec ? (
            <>
              <div className="growth-tiles">
                <div className="growth-tile">
                  <div className="gt-label">🏆 ハイスコア</div>
                  <div className="gt-value">{rec.bestScore.toLocaleString()}</div>
                </div>
                <div className="growth-tile">
                  <div className="gt-label">⏱ ベストタイム</div>
                  <div className="gt-value">{rec.bestTimeMs === null ? '—' : fmtMs(rec.bestTimeMs)}</div>
                </div>
              </div>
              <button className="btn small" onClick={() => nav.push({ name: 'growth', freeKey: key })}>
                📈 成長グラフ（{rec.plays}回の記録）
              </button>
            </>
          ) : (
            <div className="setting-desc">
              🏆 この条件はまだ記録がありません。最後まで解くと、ハイスコアが残ります。
            </div>
          )}
          <details className="growth-table">
            <summary>点数の決まり方</summary>
            <ul className="score-rule">
              <li>正解1問で100点（💡ヒントを使うと{HINT_SCORE}点、不正解は0点）</li>
              <li>
                速さボーナス：全問正解で、1問の平均が {sec(1)} なら＋{(o.count * 100).toLocaleString()}点、{sec(1.5)} なら＋
                {(o.count * 150).toLocaleString()}点、{sec(2)} なら＋{(o.count * 200).toLocaleString()}点
              </li>
              <li>正解数が同じなら、タイムが速いほうが必ず高くなります（ヒントなしのとき）</li>
            </ul>
          </details>
        </div>
        <button className="btn primary big" onClick={start}>
          スタート
        </button>
      </div>
    </div>
  )
}

/** フリー練習の結果：スコア・ハイスコアとの差・上位5回・直近のグラフ */
function FreeResult({ o, outcome }: { o: FreeOpts; outcome: FreeOutcome & { detail: FreeScore } }) {
  const rec = useStore((s) => s.free[freeKey(o)])
  const { run, prevBest, newBest, prevTimeMs, newTime } = outcome
  if (!rec) return null
  const day = (at: number) => {
    const d = new Date(at)
    return `${d.getMonth() + 1}/${d.getDate()}`
  }
  return (
    <div className="free-result">
      <div className="fr-score">
        <span>スコア</span> {run.score.toLocaleString()}
      </div>
      <div className="result-tip">
        正解 {outcome.detail.base.toLocaleString()}点 ＋ 速さボーナス {outcome.detail.bonus.toLocaleString()}点
      </div>
      <div className={`result-msg ${newBest ? 'ok' : ''}`}>
        {newBest
          ? prevBest === null
            ? '🎉 はじめての記録！ 次はこれを超えよう'
            : `🎉 ハイスコア更新！ ＋${(run.score - prevBest).toLocaleString()}点`
          : run.score === 0
            ? 'くり返すほど上手くなるよ'
            : run.score === prevBest
              ? 'ハイスコアに並びました！'
              : `ハイスコアまで あと${((prevBest ?? 0) - run.score).toLocaleString()}点`}
      </div>
      <div className="result-time">
        タイム {fmtMs(run.ms)}（1問 平均{(run.ms / run.n / 1000).toFixed(1)}秒）
      </div>
      {newTime && prevTimeMs !== null && (
        <div className="result-msg ok">⏱ ベストタイム更新！ {((prevTimeMs - run.ms) / 1000).toFixed(1)}秒 速くなった</div>
      )}
      {rec.top.length > 0 && (
        <ol className="fr-top">
          {rec.top.map((t, i) => (
            <li key={t.at} className={t.at === run.at ? 'me' : ''}>
              <span>{i + 1}位</span>
              <strong>{t.score.toLocaleString()}</strong>
              <span>
                {t.ok}/{t.n}・{fmtMs(t.ms)}
                {t.hint && ' 💡'}
              </span>
              <span>{t.at === run.at ? '今回' : day(t.at)}</span>
            </li>
          ))}
        </ol>
      )}
      {rec.recent.length > 1 && (
        <>
          <div className="choice-label">直近{rec.recent.length}回のスコア</div>
          <TrendChart
            kind="line"
            name="直近のスコア"
            slots={rec.recent.map((r, i) => ({
              tick: i === rec.recent.length - 1 ? '今回' : day(r.at),
              label: `${day(r.at)}・${r.ok}/${r.n}・${fmtMs(r.ms)}${r.hint ? '・💡ヒント使用' : ''}`,
              v: r.score,
            }))}
            fmt={(v) => `${v.toLocaleString()}点`}
            fmtTick={(v) => v.toLocaleString()}
          />
        </>
      )}
      <div className="result-tip">タイムは問題を解いている時間だけです（解説を読む時間は入りません）</div>
    </div>
  )
}

// ───────────────────────── 苦手克服 ─────────────────────────

export function Review({ nav }: { nav: Nav }) {
  const tech = useStore((s) => s.tech)
  const weak = weakTechs(tech)
  const [run, setRun] = useState(0)
  const [problems, setProblems] = useState<Problem[] | null>(null)

  const start = () => {
    const list: Problem[] = []
    for (let i = 0; i < 10; i++) {
      const sub = weak[i % weak.length].startsWith('sub')
      const chain = weak[i % weak.length].endsWith('chain')
      list.push(
        genCalc(
          {
            terms: [2, 3],
            digits: [1, 1],
            firstDigits: chain ? [2, 3] : sub ? [2, 2] : [1, 2],
            ops: sub ? 'sub' : 'add',
            allow: ALL_TECHS,
            require: [weak[i % weak.length]],
          },
          B5,
        ),
      )
    }
    setProblems(list)
    setRun((r) => r + 1)
  }

  if (problems)
    return (
      <Session
        key={run}
        title="苦手克服"
        spec={B5}
        mode="practice"
        problems={problems}
        onRetry={start}
        onExit={() => setProblems(null)}
      />
    )

  const rows = Object.entries(tech)
    .filter(([, s]) => s && s.ok + s.ng > 0)
    .sort((a, b) => a[0].localeCompare(b[0]))

  return (
    <div className="screen">
      <Bar nav={nav} title="苦手克服" sub="間違えやすい技を集中練習" />
      <div className="scroll">
        {weak.length ? (
          <>
            <p className="tip">あなたが間違えやすい技：</p>
            <ul className="weak-list">
              {weak.map((k) => (
                <li key={k}>{TECH_NAMES[k]}</li>
              ))}
            </ul>
            <button className="btn primary big" onClick={start}>
              この技を10問練習
            </button>
          </>
        ) : (
          <p className="tip">
            まだ苦手な技は見つかっていません。足し算・引き算のレッスンを進めると、間違えやすい技をアプリが自動で記録して、ここで集中練習できるようになります。
          </p>
        )}
        {rows.length > 0 && (
          <table className="ctable stats">
            <thead>
              <tr>
                <th>技</th>
                <th>正解</th>
                <th>ミス</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([k, s]) => (
                <tr key={k}>
                  <td>{TECH_NAMES[k as keyof typeof TECH_NAMES]}</td>
                  <td>{s!.ok}</td>
                  <td>{s!.ng}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

// ───────────────────────── フラッシュ暗算 ─────────────────────────

export function Flash({ nav }: { nav: Nav }) {
  const [digits, setDigits] = useState(1)
  const [terms, setTerms] = useState(3)
  const [speed, setSpeed] = useState(1200)
  const [phase, setPhase] = useState<'setup' | 'count' | 'show' | 'answer' | 'result'>('setup')
  const [nums, setNums] = useState<number[]>([])
  const [cur, setCur] = useState(-1)
  const [visible, setVisible] = useState(false)
  const [count, setCountdown] = useState(3)
  const [input, setInput] = useState('')
  const [ok, setOk] = useState(false)

  const recordDaily = useStore((s) => s.recordDaily)
  const startedAt = useRef(0)

  const start = () => {
    unlockAudio()
    startedAt.current = Date.now()
    const list = Array.from({ length: terms }, () => randNumber([digits, digits]))
    setNums(list)
    setCur(-1)
    setInput('')
    setCountdown(3)
    setPhase('count')
  }

  useEffect(() => {
    if (phase !== 'count') return
    playCount(count === 0)
    if (count === 0) {
      setPhase('show')
      setCur(0)
      setVisible(true)
      return
    }
    const t = setTimeout(() => setCountdown((c) => c - 1), 600)
    return () => clearTimeout(t)
  }, [phase, count])

  useEffect(() => {
    if (phase !== 'show') return
    if (visible) {
      playFlash()
      const t = setTimeout(() => setVisible(false), speed * 0.8)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => {
      if (cur + 1 >= nums.length) setPhase('answer')
      else {
        setCur(cur + 1)
        setVisible(true)
      }
    }, speed * 0.2)
    return () => clearTimeout(t)
  }, [phase, visible, cur, nums.length, speed])

  // 答えのOKの連打で「もう一回」が押されないように
  const { guard, arm } = useTapGuard(0)
  useEffect(() => {
    if (phase === 'answer') arm(300)
    if (phase === 'result') arm(800)
  }, [phase, arm])

  const submit = () => {
    const sum = nums.reduce((a, b) => a + b, 0)
    const good = Number(input) === sum
    setOk(good)
    recordDaily(good, Date.now() - startedAt.current)
    ;(good ? playOk : playNg)()
    setPhase('result')
  }

  if (phase === 'setup')
    return (
      <div className="screen">
        <Bar nav={nav} title="フラッシュ暗算" sub="頭の中のそろばんで計算" />
        <div className="scroll">
          <p className="tip">
            数字が次々に表示されます。頭の中にそろばんを思い浮かべて珠を動かし、合計を答えよう。最初は1桁・3口・ゆっくりから。
          </p>
          <Choice label="桁数" value={digits} onChange={setDigits} options={[1, 2, 3].map((v) => ({ v, t: `${v}桁` }))} />
          <Choice label="口数" value={terms} onChange={setTerms} options={[3, 5, 7, 10].map((v) => ({ v, t: `${v}口` }))} />
          <Choice
            label="速さ（1つの数の表示時間）"
            value={speed}
            onChange={setSpeed}
            options={[
              { v: 2000, t: '2秒' },
              { v: 1200, t: '1.2秒' },
              { v: 800, t: '0.8秒' },
              { v: 500, t: '0.5秒' },
            ]}
          />
          <button className="btn primary big" onClick={start}>
            スタート
          </button>
        </div>
      </div>
    )

  return (
    <div className="screen flash">
      <Bar nav={{ ...nav, back: () => setPhase('setup') }} title="フラッシュ暗算" />
      <div className="flash-stage">
        {phase === 'count' && <div className="flash-count">{count || ''}</div>}
        {phase === 'show' && <div className="flash-num">{visible ? formatNumber(nums[cur]) : ''}</div>}
        {phase === 'answer' && <div className="flash-q">合計は？</div>}
        {phase === 'result' && (
          <div className={`flash-result ${ok ? 'ok' : 'ng'}`}>
            <div className="fb-mark">{ok ? '⭕ 正解！' : '❌ ざんねん'}</div>
            <div className="flash-list">
              {nums.map((n) => formatNumber(n)).join(' ＋ ')} ＝ <strong>{formatNumber(nums.reduce((a, b) => a + b, 0))}</strong>
            </div>
          </div>
        )}
      </div>
      {phase === 'answer' && <Keypad value={input} onChange={guard(setInput)} onSubmit={guard(submit)} />}
      {phase === 'result' && (
        <div className="result-buttons">
          <button className="btn primary big" onClick={guard(start)}>
            もう一回
          </button>
          <button className="btn big" onClick={guard(() => setPhase('setup'))}>
            設定を変える
          </button>
        </div>
      )}
    </div>
  )
}

// ───────────────────────── 設定 ─────────────────────────

export function Settings({ nav }: { nav: Nav }) {
  const prefs = useStore((s) => s.prefs)
  const setPref = useStore((s) => s.setPref)
  const resetAll = useStore((s) => s.resetAll)
  const toggle = (label: string, k: 'sound' | 'placeLabels' | 'ignoreSilent' | 'liveValue' | 'readBack', desc: string) => (
    <label className="setting">
      <div>
        <div className="setting-label">{label}</div>
        <div className="setting-desc">{desc}</div>
      </div>
      <input type="checkbox" checked={prefs[k]} onChange={(e) => setPref(k, e.target.checked)} />
    </label>
  )
  return (
    <div className="screen">
      <Bar nav={nav} title="設定・使い方" />
      <div className="scroll">
        {toggle('効果音', 'sound', '珠を弾く音・正解音・ファンファーレなど')}
        {prefs.sound && (
          <>
            <div className="setting">
              <div className="setting-grow">
                <div className="setting-label">音量</div>
                <input
                  className="slider"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round((prefs.volume ?? 0.8) * 100)}
                  onChange={(e) => setPref('volume', Number(e.target.value) / 100)}
                />
              </div>
              <button
                className="btn small"
                onClick={() => {
                  unlockAudio()
                  playSample()
                }}
              >
                🔊 試す
              </button>
            </div>
            {toggle('マナーモード中も鳴らす', 'ignoreSilent', 'iPhoneの消音スイッチがオンでも音を出す（音楽アプリの再生は止まります）')}
          </>
        )}
        <div className="setting">
          <div>
            <div className="setting-label">珠の色</div>
            <div className="setting-desc">樺（かば）＝こげ茶、柘植（つげ）＝黄色</div>
          </div>
          <div className="choice-opts">
            {(
              [
                ['kaba', '樺'],
                ['tsuge', '柘植'],
              ] as const
            ).map(([v, t]) => (
              <button key={v} className={`chip ${prefs.beadStyle === v ? 'on' : ''}`} onClick={() => setPref('beadStyle', v)}>
                {t}
              </button>
            ))}
          </div>
        </div>
        {toggle('位の名前を表示', 'placeLabels', '盤の下に「一・十・百…」を出す')}
        {toggle(
          '「いまの盤」の数を表示',
          'liveValue',
          '珠を動かすたびに、盤の上に今の数を出す（形と数を結びつける練習）。読めるようになったらOFFにして、自分で読んでみよう',
        )}
        {toggle(
          '答えは盤を読んで入力する',
          'readBack',
          'ONにすると、「答え合わせ」のあとに盤の数を自分で読んでテンキーで入力します（わり算は商）。計算と読みの両方が合っていれば正解。ONの間は「いまの盤」の数は出ません',
        )}

        <BackupSection />

        <div className="help">
          <h3>このアプリの進め方</h3>
          <p>各レッスンは ①説明 → ②お手本つき → ③練習 → ④合格テスト の順に進めます。テストは10問中9問正解で合格です。合格しなくても、どのレッスンにも自由に進めます。レッスン一覧で、各レッスンの進み具合（％）と4つの段階の達成度が見られます。</p>
          <h3>珠の動かし方</h3>
          <p>珠を指で上下に弾く（スワイプする）と、本物のそろばんと同じように動きます。タップでも動かせます：離れている1珠をタップするとその珠まで梁に寄り、付いている1珠をタップするとその珠から下が離れます。5珠はタップで付いたり離れたりします。</p>
          <h3>iPhoneのホーム画面に追加</h3>
          <p>Safariでこのページを開き、共有ボタン（□↑）→「ホーム画面に追加」。アプリのように全画面で使え、オフラインでも動きます。学習の記録はこのiPhoneの中に保存されます。新しいバージョンは、アプリを開くと自動で入ります（アイコンを入れ直す必要はありません。入れ直すと記録が消えるので注意）。</p>
          <h3>実物のそろばんと一緒に</h3>
          <p>実物のそろばんがあれば、アプリのお手本と同じ指使いで弾くと上達がぐっと速くなります。</p>
        </div>

        <button
          className="btn danger"
          onClick={() => {
            if (confirm('学習の記録（合格・星・苦手データ）をすべて消します。よろしいですか？')) resetAll()
          }}
        >
          記録をリセット
        </button>
      </div>
    </div>
  )
}
