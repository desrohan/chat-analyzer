// One-off: render the branded OG/Twitter share card (1200x630) to public/og-image.png.
// Uses the app's design tokens (see DESIGN.md): #0b0b0f base, iris #8b7cf5 accent, Outfit Variable.
import { chromium } from 'playwright'
import { homedir } from 'os'
import { join } from 'path'
import { pathToFileURL } from 'url'

const fontPath = join(process.cwd(), 'node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2')
const fontUrl = pathToFileURL(fontPath).href

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @font-face {
    font-family: 'Outfit Variable';
    src: url('${fontUrl}') format('woff2');
    font-weight: 100 900;
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    width: 1200px; height: 630px;
    background: #0b0b0f;
    font-family: 'Outfit Variable', sans-serif;
    color: #f2f2f5;
    display: flex; flex-direction: column; justify-content: space-between;
    padding: 72px 80px 64px;
  }
  .top { display: flex; align-items: center; gap: 16px; }
  .mark {
    width: 40px; height: 40px; border-radius: 10px;
    background: #8b7cf5;
  }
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
    padding: 10px 22px; background: #121218;
  }
  .chip strong { color: #f2f2f5; font-weight: 550; }
  .dots { margin-left: auto; display: flex; gap: 10px; }
  .dot { width: 14px; height: 14px; border-radius: 50%; }
</style>
</head>
<body>
  <div class="top">
    <div class="mark"></div>
    <div class="wordmark">Chat Analyzer <span>/ private by design</span></div>
  </div>
  <div class="middle">
    <h1>See what your chats <em>really</em> say.</h1>
    <div class="sub">50+ relationship analytics from your Instagram or WhatsApp export, computed entirely in your browser. Nothing is uploaded, ever.</div>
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

const exe = join(
  homedir(),
  'Library/Caches/ms-playwright/chromium_headless_shell-1217/chrome-headless-shell-mac-arm64/chrome-headless-shell',
)
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(html, { waitUntil: 'load' })
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(300)
await page.screenshot({ path: 'public/og-image.png' })
await browser.close()
console.log('saved public/og-image.png')
