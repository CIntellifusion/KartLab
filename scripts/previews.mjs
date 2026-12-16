// Generate static thumbnails with the real local WebGL scenes.
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 850 }, deviceScaleFactor: 1.4 })
  await page.goto(new URL('../docs/analyst/index.html', import.meta.url).href, {
    waitUntil: 'domcontentloaded',
  })
  await page.waitForFunction(
    () =>
      document.querySelectorAll('#pins button').length >= 14 &&
      document.querySelector('#film').readyState >= 2
  )
  await page.waitForTimeout(550)
  await page.screenshot({ path: 'docs/analyst/preview.jpg', quality: 90, scale: 'css' })
  await page.addStyleTag({
    content:
      '.mapTitle,.mapFooter,.camera-modes,.mapTools{display:none!important}#stage{border-radius:0;border:none;background:#121922}',
  })
  await page.locator('#stage').screenshot({ path: 'docs/assets/track-01-analyst.jpg', quality: 93 })
  await page.setViewportSize({ width: 1440, height: 915 })
  await page.goto(new URL('../docs/analyst/drive.html', import.meta.url).href)
  await page.waitForSelector('body[data-state=menu] #start')
  await page.waitForTimeout(450)
  await page.screenshot({ path: 'docs/analyst/drive-preview.jpg', quality: 93, scale: 'css' })
  await page.addStyleTag({
    content:
      '#home,#tools,body[data-state=menu] #home,body:not([data-state=loading]) #tools{display:none!important}',
  })
  await page.screenshot({
    path: 'docs/assets/track-01-simulator.jpg',
    quality: 92,
    clip: { x: 489, y: 191, width: 944, height: 624 },
  })
} finally {
  await browser.close()
}
