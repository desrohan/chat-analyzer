// One-off: render the branded OG/Twitter share card (1200x630) to public/og-image.png.
// Uses the app's design tokens (see DESIGN.md): #09090b base, iris #8b7cf5 accent, Geist Variable,
// and the app icon (public/icon.svg).
// Run: node scripts/capture-og.mjs   (CHROMIUM_PATH=/path/to/chrome to use a specific browser)
import { chromium } from 'playwright'
import { readFileSync } from 'fs'
import { join } from 'path'

const fontPath = join(process.cwd(), 'node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2')
const iconUri = `data:image/svg+xml;base64,${readFileSync('public/icon.svg').toString('base64')}`
// embedded, because a page set with setContent cannot load file:// fonts
const fontUrl = `data:font/woff2;base64,${readFileSync(fontPath).toString('base64')}`

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @font-face {
    font-family: 'Geist Variable';
    src: url('${fontUrl}') format('woff2');
    font-weight: 100 900;
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    width: 1200px; height: 630px;
    background: #09090b;
    font-family: 'Geist Variable', sans-serif;
    color: #f2f2f5;
    display: flex; flex-direction: column; justify-content: space-between;
    padding: 72px 80px 64px;
  }
  .top { display: flex; align-items: center; gap: 16px; }
  .mark { width: 52px; height: 52px; display: block; }
  .wordmark { font-size: 26px; font-weight: 600; letter-spacing: 0.01em; }
  .wordmark span { color: #a1a1ab; font-weight: 400; }
  .middle { max-width: 880px; }
  h1 { font-size: 76px; font-weight: 650; line-height: 1.04; letter-spacing: -0.02em; }
  h1 em { font-style: normal; color: #8b7cf5; }
  .sub { margin-top: 28px; font-size: 30px; line-height: 1.4; color: #a1a1ab; font-weight: 400; max-width: 820px; }
  .bottom { display: flex; align-items: center; gap: 14px; }
  .chip {
    font-size: 20px; color: #a1a1ab;
    border: 1px solid #2a2a33; border-radius: 999px;
    padding: 10px 22px; background: #111113;
  }
  .chip strong { color: #f2f2f5; font-weight: 550; }
  .dots { margin-left: auto; display: flex; gap: 10px; }
  .dot { width: 14px; height: 14px; border-radius: 50%; }
</style>
</head>
<body>
  <div class="top">
    <img class="mark" src="${iconUri}" alt="" />
    <div class="wordmark">Chat Analyzer <span>/ private by design</span></div>
  </div>
  <div class="middle">
    <h1>See what your chats <em>really</em> say.</h1>
    <div class="sub">30+ relationship analytics from your Instagram or WhatsApp export, computed entirely in your browser. Nothing is stored on our end.</div>
  </div>
  <div class="bottom">
    <div class="chip"><strong>Free</strong> analytics</div>
    <div class="chip"><strong>AI report</strong> free in beta</div>
    <div class="chip"><strong>100% client-side</strong> analysis</div>
    <div class="dots">
      <div class="dot" style="background:#8b7cf5"></div>
      <div class="dot" style="background:#e8b44f"></div>
      <div class="dot" style="background:#4ec9a0"></div>
      <div class="dot" style="background:#ec7fa8"></div>
      <div class="dot" style="background:#56b8d6"></div>
    </div>
  </div>
</body>
</html>`

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(html, { waitUntil: 'load' })
await page.evaluate(() => document.fonts.ready)
const fontOk = await page.evaluate(() => document.fonts.check("600 26px 'Geist Variable'"))
if (!fontOk) throw new Error('Geist did not load; refusing to save a share card in a fallback font')
await page.waitForFunction(() => document.images[0]?.complete)
await page.waitForTimeout(300)
await page.screenshot({ path: 'public/og-image.png' })
await browser.close()
console.log('saved public/og-image.png')
