// そろばんの枠・梁に使う木目テクスチャを生成する（値ノイズ＋年輪の縞 → PNG）
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'src', 'assets')
mkdirSync(outDir, { recursive: true })

// 再現性のある乱数
let seed = 20261216
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 4294967296
}

const G = 256
const grid = Array.from({ length: G * G }, rand)
const smooth = (t) => t * t * (3 - 2 * t)
function noise(x, y) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = smooth(x - xi)
  const yf = smooth(y - yi)
  const at = (i, j) => grid[(((j % G) + G) % G) * G + (((i % G) + G) % G)]
  const a = at(xi, yi)
  const b = at(xi + 1, yi)
  const c = at(xi, yi + 1)
  const d = at(xi + 1, yi + 1)
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf
}
function fbm(x, y, oct = 4) {
  let v = 0
  let amp = 0.5
  let f = 1
  for (let i = 0; i < oct; i++) {
    v += amp * noise(x * f, y * f)
    f *= 2
    amp *= 0.5
  }
  return v
}

const mix = (a, b, t) => a + (b - a) * t

function make(name, w, h, dark, light) {
  const buf = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // 横に長く伸びた年輪：縦方向の縞を低周波ノイズで大きく揺らす
      const warp = fbm(x * 0.0016, y * 0.012) * 12 + fbm(x * 0.01, y * 0.05, 2) * 1.6
      const ring = 0.5 + 0.5 * Math.sin(y * 0.21 + warp)
      const band = Math.pow(ring, 2.6)
      // 細かい繊維
      const fiber = fbm(x * 0.06, y * 0.9, 3) - 0.5
      // ゆるやかな色むら
      const blot = fbm(x * 0.006 + 40, y * 0.012, 3) - 0.5
      const t = Math.min(1, Math.max(0, band * 0.42 + fiber * 0.5 + blot * 0.45 + 0.2))
      const i = (y * w + x) * 3
      buf[i] = Math.round(mix(dark[0], light[0], t))
      buf[i + 1] = Math.round(mix(dark[1], light[1], t))
      buf[i + 2] = Math.round(mix(dark[2], light[2], t))
    }
  }
  return sharp(buf, { raw: { width: w, height: h, channels: 3 } })
    .png({ compressionLevel: 9 })
    .toFile(join(outDir, name))
    .then(() => console.log(`generated src/assets/${name}`))
}

// 黒檀〜ウォールナット調の濃い木
await make('wood.png', 1024, 192, [30, 16, 8], [92, 56, 32])
