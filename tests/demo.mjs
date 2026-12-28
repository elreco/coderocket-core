import { chromium, expect } from '@playwright/test'
import { unzipSync, strFromU8 } from 'fflate'
import { readFile, mkdir, writeFile, mkdtemp } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'

const baseURL = process.env.DEMO_URL || 'http://127.0.0.1:' + (process.env.REVIEW_PORT || 33218)
const out = join(tmpdir(), 'playground')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  channel: process.env.CORE_BROWSER || 'chrome',
  args: ['--disable-gpu'],
})
let exported
try {
  for (const lang of ['en', 'fr'])
    for (const width of [1440, 390]) {
      const fr = lang === 'fr',
        path = fr ? '/fr/demo' : '/demo',
        t = (en, f) => (fr ? f : en)
      const context = await browser.newContext({
        baseURL,
        locale: 'es-ES',
        viewport: { width, height: width === 390 ? 844 : 980 },
        reducedMotion: 'reduce',
      })
      const problems = []
      await context.route('**/*', (route) => {
        const req = route.request()
        const url = new URL(req.url())
        if (
          url.origin === baseURL &&
          req.method() === 'GET' &&
          !['xhr', 'fetch', 'websocket'].includes(req.resourceType()) &&
          !url.pathname.startsWith('/api/')
        )
          return route.continue()
        problems.push(url.pathname)
        return route.abort()
      })
      const page = await context.newPage()
      page.on('pageerror', (e) => problems.push(e.message))
      page.setDefaultTimeout(6500)
      const click = (name) => page.getByRole('button', { name, exact: true }).click()
      const capture = async (n) => {
        await page.evaluate(() => document.fonts.ready)
        await page.screenshot({
          path: join(out, lang + '-' + width + '-' + n + '.png'),
          animations: 'disabled',
        })
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          'overflow ' + n,
        )
      }
      const resp = await page.goto(path)
      assert.equal(resp.status(), 200)
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
        'content',
        /connect-src 'none'/,
      )
      const threshold = page.getByLabel(t('Threshold', 'Seuil'), { exact: true })
      const start = t('Start bot', 'Démarrer'),
        trigger = t('Trigger BTC', 'Déclencher BTC')
      await expect(threshold).toHaveValue('70000')
      await capture(1)
      const actions = page.locator('.labButtons > .btn')
      await expect(actions).toHaveCount(2)
      const [create, download] = await actions.all()
      const row = await create.boundingBox()
      for (const action of [create, download]) {
        const rest = await action.boundingBox()
        assert.equal(rest.y, row.y)
        assert.equal(rest.height, row.height)
        await action.hover()
        await action.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
        assert.deepEqual(await action.boundingBox(), rest, 'Toolbar should stay aligned on hover')
      }
      await page.mouse.move(0, 0)
      await click(start)
      await capture(2)
      await click(trigger)
      await capture(3)
      await click(trigger)
      await capture(4)
      const replies = page.locator('.sim .bubble:not(.mine)')
      await expect(replies.filter({ hasText: '70001' })).toHaveCount(1)
      await threshold.fill('85000')
      await capture(5)
      await click(start)
      await click(trigger)
      await capture(6)
      await expect(replies.filter({ hasText: '85001' })).toHaveCount(1)
      await click(t('Undo', 'Annuler'))
      await expect(threshold).toHaveValue('70000')
      await click(t('Redo', 'Rétablir'))
      await expect(threshold).toHaveValue('85000')
      await click(t('Undo', 'Annuler'))
      const another = await context.newPage()
      await another.goto(path)
      await another.getByLabel(t('Bot name', 'Nom du bot'), { exact: true }).fill('Different workspace')
      await expect(page.locator('.simTop b')).not.toHaveText('Different workspace')
      await another.close()
      await click(start)
      await click(trigger)
      const saved = page.waitForEvent('download')
      await click(t('Export code', 'Exporter'))
      const file = await saved
      const data = unzipSync(await readFile(await file.path()))
      const bot = JSON.parse(strFromU8(data['bot.json']))
      assert.equal(bot.steps[0].amount, 70000)
      assert.equal(bot.locale, lang)
      assert.ok(data['engine/LICENSE'] && data['lib/runner.ts'] && !data['.env'])
      assert.match(strFromU8(data['THIRD_PARTY_NOTICES.md']), /QuickJS/i)
      assert.match(strFromU8(data['.env.example']), /^TELEGRAM_TOKEN=$/m)
      if (!fr && !exported) exported = data
      await capture(7)
      await page.getByRole('combobox', { name: t('Template', 'Modèle'), exact: true }).click()
      await expect(page.getByRole('option')).toHaveCount(22)
      await page.getByRole('option').nth(3).click()
      await click(start)
      await click('/vault')
      await expect(replies.last()).toContainText('/premium')
      await click('/premium')
      await page.getByRole('button', { name: /Simulate payment|Simuler le paiement/ }).click()
      await click('/vault')
      await expect(replies.last()).toContainText('UTC')
      await click(t('Expire pass', 'Expirer l’accès'))
      await click('/vault')
      await expect(replies.last()).toContainText('/premium')
      await page.goto(path + '?template=ai-saas')
      await click(t('Monetize', 'Revenus'))
      await page.getByLabel(t('Credits per pack', 'Crédits par pack')).fill('15')
      await capture('offer')
      await click(t('Access', 'Accès'))
      await expect(page.getByLabel(t('Free uses / day', 'Usages gratuits / jour'))).toHaveValue('2')
      await capture('access')
      const pack = page.waitForEvent('download')
      await click(t('Export code', 'Exporter'))
      const kit = unzipSync(await readFile(await (await pack).path()))
      assert.ok(kit['engine/commerce.ts'])
      assert.equal(JSON.parse(strFromU8(kit['bot.json'])).steps[0].offer.credits, 15)
      await click(t('New bot', 'Nouveau bot'))
      await page.getByLabel(t('Bot idea', 'Idée de bot')).fill('ETH above 4500')
      await click(t('Create locally', 'Créer en local'))
      await expect(threshold).toHaveValue('4500')
      await click(t('Chat', 'Conversation'))
      await expect(page.locator('.builder .providerSelect')).toHaveCount(0)
      await page
        .getByLabel(t('Describe a change', 'Décrire une modification'))
        .fill(t('above 4800', 'au-dessus de 4800'))
      await click(t('Apply', 'Appliquer'))
      await click(t('Visual editor', 'Éditeur visuel'))
      await expect(threshold).toHaveValue('4800')
      assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0])
      const appearance = page.getByRole('combobox', { name: t('Switch theme', 'Changer de thème') })
      await appearance.click()
      await page.getByRole('option', { name: t('Dark', 'Sombre'), exact: true }).click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      assert.deepEqual(
        await page.evaluate(() => [
          localStorage.length,
          localStorage.getItem('theme'),
          sessionStorage.length,
        ]),
        [1, 'dark', 0],
      )
      await capture('dark')
      await appearance.click()
      await page.getByRole('option', { name: t('System', 'Système'), exact: true }).click()
      await expect(page.locator('html')).toHaveAttribute('data-appearance', 'system')
      await page.getByLabel(t('Bot name', 'Nom du bot'), { exact: true }).fill('sk-' + 'x'.repeat(35))
      await click(t('Export code', 'Exporter'))
      await expect(page.getByRole('alert')).toBeVisible()
      assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0])
      assert.deepEqual(problems, [])
      await context.close()
      console.log(
        'PASS',
        lang,
        width,
        'edit, deduplication, separate tabs, restore, export, payment preview, expiration, local generation and zero API calls',
      )
    }
} finally {
  await browser.close()
}

if (process.env.DEMO_DOCKER === '1') {
  // Only execute a locally built artifact from the disposable verified studio.
  assert.match(baseURL, /^http:\/\/127\.0\.0\.1:\d+$/)
  const folder = await mkdtemp(join(tmpdir(), 'demo-runner-'))
  for (const [path, bytes] of Object.entries(exported)) {
    assert.match(path, /^[\w.\/-]+$/)
    assert.ok(!path.startsWith('/') && !path.includes('..'))
    const target = join(folder, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, bytes)
  }
  const tag = 'cr-demo-' + randomUUID()
  const docker = (args, input) => {
    const r = spawnSync('docker', args, { cwd: folder, input, encoding: 'utf8', timeout: 240000 })
    assert.equal(r.status, 0, r.stderr?.slice(-1500))
    return r.stdout.trim()
  }
  try {
    docker(['build', '-t', tag, '.'])
    const events = [
      { type: 'message', text: '/start' },
      ...[71000, 72000, 69000, 74000].map((value) => ({ type: 'price', key: 'BTC', value })),
    ]
    const lines = docker(
      ['run', '--rm', '--network', 'none', '-i', tag, 'npm', 'run', '--silent', 'local'],
      events.map((e) => JSON.stringify(e)).join('\n') + '\n',
    )
      .split(/\r?\n/)
      .map((x) => JSON.parse(x))
    assert.deepEqual(
      lines.map((v) => v.count),
      [1, 1, 0, 0, 1],
    )
    assert.match(lines.at(-1).messages[0], /74000/)
    console.log('PASS extracted demo ZIP, standalone Docker, no network, notification counts 1/1/0/0/1')
  } finally {
    spawnSync('docker', ['image', 'rm', tag])
  }
}
