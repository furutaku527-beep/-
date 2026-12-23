import { useState } from 'react'
import type { Nav } from '../App'
import { type Slot, TrendChart } from '../components/TrendChart'
import { type FreeSum, type Period, bucketsOf, dateKey, fmtMs, fmtSpan, sumDaily, sumFree } from '../logic/growth'
import { useStore } from '../store'
import { Bar, Choice } from './Tools'

const EACH = { day: '1日ごと', week: '1週間ごと', month: '1か月ごと' }

type Metric = 'score' | 'speed' | 'rate'

const METRIC: Record<Metric, { of: (s: FreeSum) => number; fmt: (v: number) => string; note: string }> = {
  score: { of: (s) => s.best, fmt: (v) => `${Math.round(v).toLocaleString()}点`, note: 'その期間でいちばん高いスコア' },
  speed: { of: (s) => s.sec / s.n, fmt: (v) => `${v.toFixed(1)}秒`, note: '1問を解く平均の時間。下がるほど速くなっています' },
  rate: { of: (s) => (s.ok / s.n) * 100, fmt: (v) => `${Math.round(v)}%`, note: '正解した問題の割合' },
}

/** 成長の記録：毎日の練習量と、フリー練習の伸び */
export function Growth({ nav, freeKey }: { nav: Nav; freeKey?: string }) {
  const daily = useStore((s) => s.daily)
  const free = useStore((s) => s.free)
  const [period, setPeriod] = useState<Period>('1m')
  const [amount, setAmount] = useState<'n' | 'sec'>('n')
  const [metric, setMetric] = useState<Metric>('score')

  const lastAt = (k: string) => free[k]?.recent.at(-1)?.at ?? 0
  const keys = Object.keys(free).sort((a, b) => lastAt(b) - lastAt(a))
  const [key, setKey] = useState(freeKey && free[freeKey] ? freeKey : keys[0])
  const rec = key ? free[key] : undefined

  const dates = Object.keys(daily).sort()
  const { unit, buckets } = bucketsOf(period, dateKey(new Date()), dates[0])
  const sums = sumDaily(daily, buckets)
  const total = sums.reduce((a, s) => ({ n: a.n + s.n, ok: a.ok + s.ok, sec: a.sec + s.sec, days: a.days + s.days }), {
    n: 0,
    ok: 0,
    sec: 0,
    days: 0,
  })
  // 長い時間は「600分」ではなく「10時間」の目もりに
  const hours = Math.max(...sums.map((s) => s.sec)) >= 7200
  const per = hours ? 3600 : 60
  const amountSlots: Slot[] = buckets.map((b, i) => ({ ...b, v: amount === 'n' ? sums[i].n : sums[i].sec / per }))
  const amountFmt = (v: number) => (amount === 'n' ? `${Math.round(v)}問` : fmtSpan(v * per))

  const m = METRIC[metric]
  const freeSums = sumFree(rec?.days ?? [], buckets)
  const freeSlots: Slot[] = buckets.map((b, i) => {
    const s = freeSums[i]
    return { ...b, v: s ? m.of(s) : null }
  })

  return (
    <div className="screen">
      <Bar nav={nav} title="成長の記録" sub="毎日の練習とフリー練習の伸び" />
      <div className="scroll">
        {!dates.length ? (
          <p className="tip">
            練習すると、ここに毎日の問題数や時間、フリー練習のスコアがグラフで残っていきます。まずは1回練習してみよう！
          </p>
        ) : (
          <>
            <Choice
              label="期間"
              value={period}
              onChange={setPeriod}
              options={[
                { v: '1m', t: '1か月' },
                { v: '3m', t: '3か月' },
                { v: '1y', t: '1年' },
                { v: 'all', t: '全期間' },
              ]}
            />

            <section className="growth-card" data-card="daily">
              <div className="growth-title">📅 毎日の練習</div>
              <div className="growth-tiles">
                <Tile label="練習した日" value={`${total.days}日`} />
                <Tile label="解いた問題" value={`${total.n.toLocaleString()}問`} />
                <Tile label="解いた時間" value={fmtSpan(total.sec)} />
                <Tile label="正解率" value={total.n ? `${Math.round((total.ok / total.n) * 100)}%` : '—'} />
              </div>
              <Choice
                label={`グラフ（${EACH[unit]}）`}
                value={amount}
                onChange={setAmount}
                options={[
                  { v: 'n', t: '問題数' },
                  { v: 'sec', t: '時間' },
                ]}
              />
              <TrendChart
                view={`${period}${amount}`}
                kind="bar"
                name={amount === 'n' ? '解いた問題数' : '解いた時間'}
                slots={amountSlots}
                fmt={amountFmt}
                fmtTick={(v) => (amount === 'n' ? v.toLocaleString() : `${v}${hours ? '時間' : '分'}`)}
                minStep={1}
              />
              <details className="growth-table">
                <summary>表で見る</summary>
                <table className="ctable stats">
                  <thead>
                    <tr>
                      <th>期間</th>
                      <th>問題</th>
                      <th>正解</th>
                      <th>時間</th>
                    </tr>
                  </thead>
                  <tbody>
                    {buckets
                      .map((b, i) => ({ b, s: sums[i] }))
                      .filter(({ s }) => s.n > 0)
                      .reverse()
                      .map(({ b, s }) => (
                        <tr key={b.from}>
                          <td>{b.label}</td>
                          <td>{s.n}</td>
                          <td>{s.ok}</td>
                          <td>{fmtSpan(s.sec)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </details>
            </section>

            <section className="growth-card" data-card="free">
              <div className="growth-title">🏆 フリー練習の伸び</div>
              {!rec || !key ? (
                <p className="tip">フリー練習を最後まで解くと、条件ごとのスコアがここに出ます。</p>
              ) : (
                <>
                  <label className="growth-select">
                    <span className="choice-label">条件</span>
                    <select value={key} onChange={(e) => setKey(e.target.value)}>
                      {keys.map((k) => (
                        <option key={k} value={k}>
                          {free[k].label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="growth-tiles">
                    <Tile label="ハイスコア" value={rec.bestScore.toLocaleString()} />
                    <Tile label="ベストタイム" value={rec.bestTimeMs === null ? '—' : fmtMs(rec.bestTimeMs)} />
                    <Tile label="挑戦" value={`${rec.plays}回`} />
                  </div>
                  <Choice
                    label={`グラフ（${EACH[unit]}）`}
                    value={metric}
                    onChange={setMetric}
                    options={[
                      { v: 'score', t: 'スコア' },
                      { v: 'speed', t: '1問の秒数' },
                      { v: 'rate', t: '正解率' },
                    ]}
                  />
                  {freeSlots.some((s) => s.v !== null) ? (
                    <TrendChart
                      view={`${period}${metric}${key}`}
                      kind="line"
                      name={`${rec.label}の${metric === 'score' ? 'スコア' : metric === 'speed' ? '1問の秒数' : '正解率'}`}
                      slots={freeSlots}
                      fmt={m.fmt}
                      fmtTick={(v) => (metric === 'score' ? v.toLocaleString() : metric === 'speed' ? `${v}秒` : `${v}%`)}
                      maxValue={metric === 'rate' ? 100 : undefined}
                    />
                  ) : (
                    <div className="chart">
                      <p className="tip">この期間の記録はありません。期間を長くしてみよう。</p>
                    </div>
                  )}
                  <div className="setting-desc">{m.note}</div>
                  <details className="growth-table">
                    <summary>表で見る</summary>
                    <table className="ctable stats">
                      <thead>
                        <tr>
                          <th>期間</th>
                          <th>スコア</th>
                          <th>1問</th>
                          <th>正解率</th>
                        </tr>
                      </thead>
                      <tbody>
                        {buckets
                          .map((b, i) => ({ b, s: freeSums[i] }))
                          .reverse()
                          .map(
                            ({ b, s }) =>
                              s && (
                                <tr key={b.from}>
                                  <td>{b.label}</td>
                                  <td>{s.best.toLocaleString()}</td>
                                  <td>{METRIC.speed.fmt(METRIC.speed.of(s))}</td>
                                  <td>{METRIC.rate.fmt(METRIC.rate.of(s))}</td>
                                </tr>
                              ),
                          )}
                      </tbody>
                    </table>
                  </details>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}

export function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="growth-tile">
      <div className="gt-label">{label}</div>
      <div className="gt-value">{value}</div>
    </div>
  )
}
