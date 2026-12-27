import { chromium } from '@playwright/test'
import { readFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const data = async (path) => (await readFile(path)).toString('base64')
const font = await data(
  require.resolve('@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2'),
)
const icon = await readFile(new URL('../public/icon.svg', import.meta.url), 'utf8')
const telegram = await data(new URL('../public/telegram.svg', import.meta.url))
const browser = await chromium.launch({
  channel: process.env.CORE_BROWSER || 'chrome',
  args: ['--disable-gpu'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 } })
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:DM;src:url(data:font/woff2;base64,${font});font-weight:100 1000}
*{box-sizing:border-box}body{margin:0;font:500 24px DM;color:#10273d;background:#ecf8ff}main{height:640px;display:grid;grid-template-columns:58% auto;align-items:center;padding:0 74px;background:radial-gradient(circle at 90% 50%,#98d7ff,transparent 58%);position:relative;overflow:hidden}
main:before,main:after{position:absolute;content:'';border:1.5px solid #fff9;border-radius:50%;width:840px;height:840px;right:-170px;transform:rotate(-26deg)}
main:after{height:600px;width:940px;right:-220px}
section{position:relative;z-index:1}.brand{display:flex;align-items:center;font-size:36px;font-weight:840;letter-spacing:-1.9px;gap:14px}.brand svg{width:53px}.brand span{color:#087ab7;font-weight:580;margin-left:-6px}
h1{font-size:77px;line-height:1.03;letter-spacing:-4.8px;font-weight:800;margin:52px 0 42px}strong{color:#087ab7;font-weight:800}.tag{display:inline-flex;align-items:center;background:#152b40;color:#f6fbff;border-radius:13px;font:22px monospace;padding:17px 24px}.tag b{color:#6fcaff;margin-right:15px}.demo{box-shadow:0 22px 50px #114b8124;background:#fffffff5;border:1px solid #fff;border-radius:32px;padding:27px;transform:rotate(3deg);margin-left:18px}
header{display:flex;align-items:center;gap:14px;margin-bottom:22px}header b{font-size:24px;letter-spacing:-1px}small{display:block;color:#4b6a80;font-size:16px}.box{background:#e8f5ff;border-radius:19px;padding:18px;font-size:21px;line-height:1.5}.msg{background:white;border-radius:14px 14px 14px 2px;padding:12px 18px;margin:12px 0;box-shadow:0 2px 6px #21466414;width:fit-content}.me{border-radius:14px 14px 2px 14px;background:#aee2ff;margin-left:auto}.rule{margin-top:24px;display:flex;justify-content:space-between;font-size:18px;align-items:center}.rule b{font-weight:700;color:#126856;background:#def6eb;border-radius:25px;padding:5px 13px}.line{margin:0 10px 0 0;color:#265977;font-weight:700}
</style><main><section><div class="brand">${icon}CodeRocket <span>Core</span></div><h1>Build your own<br>Telegram bots.<br><strong>Run them locally.</strong></h1><div class="tag"><b>›</b>docker compose up -d</div></section><section class="demo"><header><img src="data:image/svg+xml;base64,${telegram}" width="52" height="52"><div><b>Market Watch</b><small>Telegram simulator</small></div></header><div class="box"><div class="msg me">/start</div><div class="msg">Watching BTC above $70,000</div><div class="msg me">BTC · 71000</div><div class="msg">🔔 BTC · $71000</div></div><div class="rule"><span class="line">1 alert · 0 duplicates</span><b>Local</b></div></section></main>`)
  await page.evaluate(() => document.fonts.ready)
  await mkdir(new URL('../docs/', import.meta.url), { recursive: true })
  await page.screenshot({ path: fileURLToPath(new URL('../docs/cover.png', import.meta.url)) })
} finally {
  await browser.close()
}
