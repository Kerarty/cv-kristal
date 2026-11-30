// Скачивает шрифты Google Fonts (только подмножества cyrillic + latin) в assets/fonts
// и генерирует assets/fonts/fonts.css. Запуск: node scripts/fetch-fonts.mjs
import { writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const FAMILIES = [
  { css: 'Prata', slug: 'prata', weights: null },
  { css: 'Golos+Text:wght@400;500;600;700', slug: 'golos', weights: [400, 500, 600, 700] },
  { css: 'IBM+Plex+Mono:wght@400;500', slug: 'plexmono', weights: [400, 500] },
]

const outDir = join(process.cwd(), 'assets', 'fonts')
await mkdir(outDir, { recursive: true })

const faces = []

for (const family of FAMILIES) {
  const url = `https://fonts.googleapis.com/css2?family=${family.css}&display=swap`
  const css = await (await fetch(url, { headers: { 'User-Agent': UA } })).text()

  // Разбор блоков @font-face: комментарий с именем подмножества + правило
  const blocks = css.split('/*').slice(1)
  for (const block of blocks) {
    const subset = block.slice(0, block.indexOf('*/')).trim()
    if (!['cyrillic', 'latin'].includes(subset)) continue

    const rule = block.slice(block.indexOf('*/') + 2)
    const familyName = /font-family:\s*'([^']+)'/.exec(rule)?.[1]
    const weight = /font-weight:\s*(\d+)/.exec(rule)?.[1]
    const style = /font-style:\s*(\w+)/.exec(rule)?.[1] ?? 'normal'
    const src = /url\((https:[^)]+\.woff2)\)/.exec(rule)?.[1]
    const range = /unicode-range:\s*([^;]+);/.exec(rule)?.[1]
    if (!familyName || !weight || !src) continue
    if (family.weights && !family.weights.includes(Number(weight))) continue

    const file = `${family.slug}-${weight}-${style}-${subset}.woff2`
    const bytes = Buffer.from(await (await fetch(src, { headers: { 'User-Agent': UA } })).arrayBuffer())
    await writeFile(join(outDir, file), bytes)

    faces.push({
      family: familyName,
      weight,
      style,
      range,
      file,
      size: bytes.length,
    })
  }
}

const css = [
  '/* Локальные шрифты. Prata, Golos Text, IBM Plex Mono — все с кириллицей. */',
  ...faces.map(
    (f) => `@font-face {
  font-family: '${f.family}';
  font-style: ${f.style};
  font-weight: ${f.weight};
  font-display: swap;
  src: url('${f.file}') format('woff2');
  unicode-range: ${f.range};
}`,
  ),
].join('\n\n')

await writeFile(join(outDir, 'fonts.css'), css + '\n')

const total = faces.reduce((s, f) => s + f.size, 0)
console.log(`faces: ${faces.length}, files: ${faces.length}, total ${(total / 1024).toFixed(1)} KB`)
for (const f of faces) console.log(`  ${f.file} ${(f.size / 1024).toFixed(1)} KB`)
