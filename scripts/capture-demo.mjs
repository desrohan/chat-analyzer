// One-off: capture the real demo dashboard for the landing page.
import { chromium } from 'playwright'
import { homedir } from 'os'
import { join } from 'path'

const exe = join(
  homedir(),
  'Library/Caches/ms-playwright/chromium_headless_shell-1217/chrome-headless-shell-mac-arm64/chrome-headless-shell',
)
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })

await page.goto('http://localhost:4173', { waitUntil: 'networkidle' })
await page.getByRole('button', { name: /try the demo/i }).first().click()
await page.getByRole('button', { name: /continue/i }).click()
// context picker: first option is preselected; confirm with the primary button
await page.locator('button.btn-primary').last().click()
await page.waitForSelector('aside nav', { timeout: 15000 })
await page.waitForTimeout(2500) // let charts settle
await page.screenshot({ path: 'public/demo-dashboard.png' })

// second shot: scrolled to the charts
await page.locator('#activity').scrollIntoViewIfNeeded()
await page.waitForTimeout(1500)
await page.screenshot({ path: 'public/demo-charts.png' })
await browser.close()
console.log('saved public/demo-dashboard.png')
