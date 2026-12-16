// PWAアイコンの生成（そろばんの珠をモチーフにしたSVG → PNG）
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'public', 'icons')
mkdirSync(outDir, { recursive: true })

const bead = (cx, cy) =>
  `<polygon points="${cx - 62},${cy} ${cx - 30},${cy - 30} ${cx + 30},${cy - 30} ${cx + 62},${cy} ${cx + 30},${cy + 30} ${cx - 30},${cy + 30}" fill="url(#b)"/>`

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="b" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7a4a2a"/>
      <stop offset="0.5" stop-color="#3b2214"/>
      <stop offset="1" stop-color="#1c0f08"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="110" fill="#f4ede0"/>
  <rect x="64" y="64" width="384" height="384" rx="28" fill="none" stroke="#5a3a22" stroke-width="28"/>
  <line x1="180" y1="78" x2="180" y2="434" stroke="#5a3a22" stroke-width="10"/>
  <line x1="332" y1="78" x2="332" y2="434" stroke="#5a3a22" stroke-width="10"/>
  <rect x="78" y="186" width="356" height="22" fill="#5a3a22"/>
  ${bead(180, 152)}
  ${bead(180, 240)}
  ${bead(332, 112)}
  ${bead(332, 240)}
  ${bead(332, 302)}
  ${bead(180, 370)}
  ${bead(332, 400)}
</svg>
`

const targets = [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
]

for (const [name, size] of targets) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(join(outDir, name))
  console.log(`generated icons/${name} (${size}x${size})`)
}
