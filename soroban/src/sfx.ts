/**
 * 効果音（Web Audio API で合成。外部音源なし）
 *
 * - 珠の音：木の珠が梁や枠に当たる「パチッ」「コツッ」を、
 *   短いノイズ（打撃）＋減衰の速い複数の固有振動（木の鳴り）で作る。
 *   動いた珠の数だけ、ほんの少しずらして重ねる（珠どうしがぶつかる感じ）。
 * - 正解・不正解・合格ファンファーレなど
 *
 * iOS Safari 対策：
 * - 最初のユーザー操作で AudioContext を作り、無音を鳴らしてロックを解除する
 * - navigator.audioSession（Safari 16.4+）で「マナーモード中も鳴らす」に対応
 * - アプリの切り替え・画面ロック・電話などのあと、iOS では AudioContext が
 *   止まったまま（suspended / interrupted、ときには running のまま無音）になり、
 *   resume しても戻らないことがある。そこで画面が隠れたら AudioContext を閉じ、
 *   次の操作で作り直す。戻らないときも次の操作で作り直す
 */
import { earthOf, heavenOf } from './logic/board'
import { useStore } from './store'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noiseBuf: AudioBuffer | null = null
/** 次の操作で AudioContext を作り直す */
let stale = false

function closeCtx(): void {
  const old = ctx
  ctx = null
  master = null
  noiseBuf = null
  stale = false
  if (old && old.state !== 'closed') old.close().catch(() => {})
}

if (typeof document !== 'undefined') {
  // 画面が隠れたら閉じる（戻ってきたら、次にさわったときに新しく作る）
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') closeCtx()
  })
  window.addEventListener('pagehide', closeCtx)
}

function prefs() {
  return useStore.getState().prefs
}

function applySession(): void {
  const nav = navigator as unknown as { audioSession?: { type: string } }
  if (!nav.audioSession) return
  try {
    nav.audioSession.type = prefs().ignoreSilent ? 'playback' : 'ambient'
  } catch {
    /* 未対応 */
  }
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const pr = prefs()
  if (!pr.sound) return null
  if (ctx && (stale || ctx.state === 'closed')) closeCtx()
  if (!ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    applySession()
    ctx = new AC()
    master = ctx.createGain()
    master.connect(ctx.destination)
  }
  if (ctx.state !== 'running') {
    // suspended・interrupted（電話などの割り込み）から戻す。戻らなければ次の操作で作り直す
    const c = ctx
    c.resume().catch(() => {
      if (ctx === c) stale = true
    })
    setTimeout(() => {
      if (ctx === c && c.state !== 'running' && document.visibilityState === 'visible') stale = true
    }, 400)
  }
  master!.gain.value = Math.max(0, Math.min(1, pr.volume ?? 0.8)) * 1.4
  return ctx
}

// 設定が変わったら反映
useStore.subscribe((s, prev) => {
  if (s.prefs.ignoreSilent !== prev.prefs.ignoreSilent) applySession()
})

/** ユーザー操作のたびに呼ぶ（iOS の音声ロック解除） */
export function unlockAudio(): void {
  const c = getCtx()
  if (!c) return
  const b = c.createBuffer(1, 1, c.sampleRate)
  const src = c.createBufferSource()
  src.buffer = b
  src.connect(master!)
  src.start()
}

function out(): AudioNode {
  return master!
}

function noise(c: AudioContext, t0: number, dur: number, freq: number, q: number, gain: number): void {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate / 4, c.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = c.createBufferSource()
  src.buffer = noiseBuf
  src.loop = true
  const f = c.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq
  f.Q.value = q
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.linearRampToValueAtTime(gain, t0 + 0.0015)
  g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur)
  src.connect(f).connect(g).connect(out())
  src.start(t0, Math.random() * 0.2)
  src.stop(t0 + dur + 0.02)
}

function tone(
  c: AudioContext,
  t0: number,
  freq: number,
  dur: number,
  gain: number,
  opt: { type?: OscillatorType; slideTo?: number; attack?: number } = {},
): void {
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = opt.type ?? 'sine'
  osc.frequency.setValueAtTime(freq, t0)
  if (opt.slideTo) osc.frequency.exponentialRampToValueAtTime(opt.slideTo, t0 + dur)
  const a = opt.attack ?? 0.002
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.linearRampToValueAtTime(gain, t0 + a)
  g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur)
  osc.connect(g).connect(out())
  osc.start(t0)
  osc.stop(t0 + dur + 0.03)
}

/** 鐘のような音（正解・ファンファーレ用） */
function bell(c: AudioContext, t0: number, freq: number, dur: number, gain: number): void {
  tone(c, t0, freq, dur, gain)
  tone(c, t0, freq * 2, dur * 0.6, gain * 0.35)
  tone(c, t0, freq * 3.01, dur * 0.3, gain * 0.12)
}

/**
 * 木の珠1つ分の「カチッ」
 * hard = 梁に当たる硬く明るい音 / 枠や下の珠に当たる少し鈍い音
 */
function woodClick(c: AudioContext, t0: number, hard: boolean, gain: number): void {
  const p = (hard ? 1 : 0.78) * (0.94 + Math.random() * 0.12)
  noise(c, t0, hard ? 0.012 : 0.016, (hard ? 4200 : 2600) * p, 1.4, gain * 0.9)
  // 木の固有振動（非整数倍の部分音が速く減衰）
  const f0 = 1450 * p
  tone(c, t0, f0, 0.045, gain * 0.32)
  tone(c, t0, f0 * 2.41, 0.028, gain * 0.2)
  tone(c, t0, f0 * 4.1, 0.016, gain * 0.12)
  // 胴鳴り
  tone(c, t0, 360 * p, 0.03, gain * 0.18)
}

/** 珠を何個か動かしたときの音（珠どうしが連なって当たる） */
function beads(c: AudioContext, t0: number, n: number, hard: boolean): void {
  for (let i = 0; i < n; i++) woodClick(c, t0 + i * 0.006 + Math.random() * 0.002, hard, 0.3 * (1 - i * 0.12))
}

/**
 * ある桁の数字が from → to に変わったときの珠の音。
 * 梁に寄せる（入れる）＝硬い音、離す（払う）＝鈍い音。
 */
export function playBeadChange(from: number, to: number): void {
  const c = getCtx()
  if (!c || from === to) return
  let t = c.currentTime + 0.005
  const dh = heavenOf(to) - heavenOf(from)
  const de = earthOf(to) - earthOf(from)
  if (dh !== 0) {
    beads(c, t, 1, dh > 0)
    t += 0.018
  }
  if (de !== 0) beads(c, t, Math.abs(de), de > 0)
}

/** ご破算：珠がまとめてザラッと落ちる音 */
export function playClear(activeBeads = 6): void {
  const c = getCtx()
  if (!c) return
  const t0 = c.currentTime + 0.005
  const n = Math.min(26, 5 + activeBeads * 2)
  for (let i = 0; i < n; i++) {
    const t = t0 + Math.random() * 0.16
    woodClick(c, t, false, 0.18 + Math.random() * 0.1)
  }
  // 5珠を払う「シャッ」
  for (let i = 0; i < 5; i++) woodClick(c, t0 + 0.2 + i * 0.022, true, 0.14)
}

/** 正解「ピンポン」 */
export function playOk(): void {
  const c = getCtx()
  if (!c) return
  const t = c.currentTime + 0.01
  bell(c, t, 1318.5, 0.35, 0.16)
  bell(c, t + 0.13, 1046.5, 0.6, 0.16)
}

/** 不正解「ブブー」 */
export function playNg(): void {
  const c = getCtx()
  if (!c) return
  const t = c.currentTime + 0.01
  for (const dt of [0, 0.2]) {
    const osc = c.createOscillator()
    const f = c.createBiquadFilter()
    const g = c.createGain()
    osc.type = 'sawtooth'
    osc.frequency.value = 150
    f.type = 'lowpass'
    f.frequency.value = 900
    g.gain.setValueAtTime(0.0001, t + dt)
    g.gain.linearRampToValueAtTime(0.13, t + dt + 0.01)
    g.gain.setValueAtTime(0.13, t + dt + 0.14)
    g.gain.exponentialRampToValueAtTime(0.0005, t + dt + 0.18)
    osc.connect(f).connect(g).connect(out())
    osc.start(t + dt)
    osc.stop(t + dt + 0.2)
  }
}

/** お手本つきで違う珠を触ったとき「ポコッ」 */
export function playMiss(): void {
  const c = getCtx()
  if (!c) return
  tone(c, c.currentTime + 0.005, 420, 0.12, 0.16, { slideTo: 240 })
}

/** お手本つきで1つの手順ができたとき「ピッ」 */
export function playStep(): void {
  const c = getCtx()
  if (!c) return
  const t = c.currentTime + 0.03
  tone(c, t, 1760, 0.08, 0.06)
  tone(c, t + 0.06, 2349, 0.1, 0.05)
}

/** テンキー */
export function playKey(): void {
  const c = getCtx()
  if (!c) return
  woodClick(c, c.currentTime + 0.003, true, 0.12)
}

/** 合格・練習終了のファンファーレ（星の数だけキラキラ） */
export function playFanfare(stars: number): void {
  const c = getCtx()
  if (!c) return
  const t = c.currentTime + 0.02
  const notes = [523.25, 659.25, 783.99, 1046.5]
  notes.forEach((f, i) => bell(c, t + i * 0.11, f, i === 3 ? 0.9 : 0.3, 0.13))
  tone(c, t + 0.33, 523.25, 0.9, 0.06, { type: 'triangle' })
  tone(c, t + 0.33, 659.25, 0.9, 0.05, { type: 'triangle' })
  for (let s = 0; s < stars; s++) {
    const ts = t + 0.75 + s * 0.28
    bell(c, ts, 1568, 0.25, 0.1)
    bell(c, ts + 0.06, 2093, 0.35, 0.08)
  }
}

/** 不合格：やさしく下がる音 */
export function playFail(): void {
  const c = getCtx()
  if (!c) return
  const t = c.currentTime + 0.02
  bell(c, t, 659.25, 0.35, 0.11)
  bell(c, t + 0.2, 523.25, 0.35, 0.11)
  bell(c, t + 0.4, 440, 0.7, 0.11)
}

/** フラッシュ暗算：カウントダウン（last で高い音） */
export function playCount(last = false): void {
  const c = getCtx()
  if (!c) return
  tone(c, c.currentTime + 0.005, last ? 1760 : 880, last ? 0.25 : 0.12, 0.12)
}

/** フラッシュ暗算：数字が出るたびの「ピッ」 */
export function playFlash(): void {
  const c = getCtx()
  if (!c) return
  tone(c, c.currentTime + 0.003, 1320, 0.06, 0.07)
}

/** 設定画面の試し聞き */
export function playSample(): void {
  const c = getCtx()
  if (!c) return
  playBeadChange(0, 3)
  setTimeout(() => playBeadChange(3, 8), 350)
  setTimeout(() => playBeadChange(8, 0), 700)
  setTimeout(playOk, 1100)
}
