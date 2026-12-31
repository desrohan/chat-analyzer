// Render the app icon (public/icon.svg) to the PNG sizes browsers and phones ask for.
// Run: node scripts/render-icons.mjs   (CHROMIUM_PATH=/path/to/chrome to use a specific browser)
// apple-touch-icon is rendered full-bleed (no squircle cut-out): iOS applies its own
// rounded mask and would fill transparent corners with black.
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'fs'

const svg = readFileSync('public/icon.svg', 'utf8')
const fullBleed = svg.replace('<g clip-path="url(#B4c)">', '<g>')

const targets = [
  { file: 'public/favicon-16.png', size: 16, src: svg },
  { file: 'public/favicon-32.png', size: 32, src: svg },
  { file: 'public/apple-touch-icon.png', size: 180, src: fullBleed },
  { file: 'public/icon-192.png', size: 192, src: svg },
  { file: 'public/icon-512.png', size: 512, src: svg },
]

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
for (const t of targets) {
  const page = await browser.newPage({ viewport: { width: t.size, height: t.size }, deviceScaleFactor: 1 })
  const uri = `data:image/svg+xml;base64,${Buffer.from(t.src).toString('base64')}`
  await page.setContent(
    `<html><body style="margin:0;background:transparent"><img src="${uri}" width="${t.size}" height="${t.size}" style="display:block"></body></html>`,
  )
  await page.waitForFunction(() => document.images[0]?.complete)
  writeFileSync(t.file, await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: t.size, height: t.size } }))
  await page.close()
  console.log('saved', t.file)
}
await browser.close()
