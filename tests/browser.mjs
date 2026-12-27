import { chromium, expect } from '@playwright/test'
import { unzipSync, strFromU8 } from 'fflate'
import { readFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const port = Number(process.env.REVIEW_PORT || 33218)
const baseURL = 'http://127.0.0.1:' + port
const out = process.env.CORE_SCREENSHOTS || join(tmpdir(), 'core-screens')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  channel: process.env.CORE_BROWSER || 'chrome',
  headless: true,
  args: ['--disable-gpu'],
})
try {
  for (const fr of [false, true])
    for (const width of [1440, 390]) {
      const lang = fr ? 'fr' : 'en'
      const page = await browser.newPage({
        baseURL,
        locale: 'es-ES',
        viewport: { width, height: width === 390 ? 844 : 950 },
      })
      page.setDefaultTimeout(7500)
      const errors = [],
        external = []
      page.on('pageerror', (err) => errors.push(err.message))
      await page.route('**/*', (route) => {
        if (new URL(route.request().url()).origin === baseURL) return route.continue()
        external.push(route.request().url())
        return route.abort()
      })
      const click = (name) => page.getByRole('button', { name, exact: true }).click()
      const snap = async (which) => {
        await page.evaluate(() => document.fonts.ready)
        await page.screenshot({
          path: join(out, lang + '-' + width + '-' + which + '.png'),
          animations: 'disabled',
        })
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
          false,
          which + ' overflow',
        )
      }
      await page.goto(fr ? '/fr' : '/')
      await expect(
        page.getByRole('heading', {
          name: fr ? 'Quel bot voulez-vous créer ?' : 'What bot do you want to build?',
        }),
      ).toBeVisible()
      await expect(page.locator('.card .art').first()).toBeVisible()
      await snap('home')
      const list = await (await page.request.post('/api/app', { data: { action: 'list' } })).json()
      assert.deepEqual(list.providers, ['Local'], 'Use a disposable studio without provider keys')
      await page
        .locator('.card')
        .filter({ has: page.locator('.art.crypto') })
        .first()
        .click()
      const threshold = page.getByLabel(fr ? 'Seuil' : 'Threshold', { exact: true })
      await expect(threshold).toHaveValue('70000')
      const direction = page.getByRole('combobox', { name: fr ? 'Sens' : 'Direction', exact: true })
      await direction.click()
      const menu = page.getByRole('listbox')
      await expect(menu).toBeInViewport()
      const options = menu.getByRole('option')
      await expect(options).toHaveCount(2)
      const [above, below] = await options.evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().toJSON()),
      )
      assert.equal(above.left, below.left)
      assert.equal(above.width, below.width)
      assert.ok(above.bottom <= below.top, 'Each option should have its own row')
      await page.keyboard.press('End')
      await expect(page.getByRole('option', { name: /Below|En dessous/ })).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('listbox')).toHaveCount(0)
      await expect(page.locator('.builder')).not.toHaveAttribute('aria-hidden', 'true')
      try {
        await expect(direction).toHaveAttribute('data-value', 'lt')
      } catch (error) {
        console.error(
          'Editor after keyboard selection',
          await page.locator('.builder').evaluate((root) => {
            const el = root.querySelector('.crSelect')
            return {
              focus: document.activeElement?.className,
              value: el?.getAttribute('data-value'),
              hidden: el?.closest('[aria-hidden=true],[inert]')?.className,
              role: el?.getAttribute('role'),
              size: [root.clientWidth, root.clientHeight],
              visibility: getComputedStyle(root).visibility,
              hiddenChildren: Array.from(root.children).map((c) => [
                c.className,
                c.getAttribute('aria-hidden'),
              ]),
            }
          }),
        )
        throw error
      }
      await expect(direction).toBeFocused()
      await direction.press('Enter')
      await page.getByRole('option', { name: fr ? 'Au-dessus' : 'Above' }).click()
      await expect(direction).toHaveAttribute('data-value', 'gt')
      await click(fr ? 'Démarrer' : 'Start bot')
      await click(fr ? 'Déclencher BTC' : 'Trigger BTC')
      await click(fr ? 'Déclencher BTC' : 'Trigger BTC')
      await expect(page.locator('.bubble:not(.mine)').filter({ hasText: '$70001' })).toHaveCount(1)
      await page.evaluate(() => scrollTo(0, 0))
      await snap('studio')
      await click(fr ? 'Conversation' : 'Chat')
      await page.getByLabel(fr ? 'Décrire une modification' : 'Describe a change').fill('above 85000')
      await click(fr ? 'Appliquer' : 'Apply')
      await click(fr ? 'Éditeur visuel' : 'Visual editor')
      await expect(threshold).toHaveValue('85000')
      await click(fr ? 'Enregistrer' : 'Save')
      await click(fr ? 'Historique' : 'History')
      await expect(page).toHaveURL(/panel=history/)
      await page.route('**/api/app', (route) => route.abort(), { times: 1 })
      await page.reload()
      await expect(page.getByRole('alert')).toBeVisible()
      await expect(page.locator('.home')).toHaveCount(0)
      await click(fr ? 'Réessayer' : 'Retry')
      await expect(page.locator('.studioTabs [aria-pressed=true]')).toHaveText(
        fr ? 'Historique' : 'History',
      )
      await click(fr ? 'Restaurer v1' : 'Restore v1')
      await expect(threshold).toHaveValue('70000')
      const download = page.waitForEvent('download')
      await click(fr ? 'Exporter le code' : 'Export code')
      const file = await download
      const zip = unzipSync(await readFile(await file.path()))
      assert.equal(JSON.parse(strFromU8(zip['bot.json'])).steps[0].amount, 70000)
      await click(fr ? 'Lancer le bot' : 'Run bot')
      await click(fr ? 'Lancer localement v3' : 'Run locally v3')
      await click(fr ? 'Envoyer' : 'Send event')
      await click(fr ? 'Prix' : 'Price')
      await click(fr ? 'Envoyer' : 'Send event')
      await expect(page.locator('.logs').getByText(/BTC · \$71000/)).toHaveCount(1)
      await click(fr ? 'Envoyer' : 'Send event')
      await expect(page.locator('.logs').getByText(/BTC · \$71000/)).toHaveCount(1)
      await page.getByRole('combobox', { name: fr ? 'Changer de thème' : 'Switch theme' }).click()
      await page.getByRole('option', { name: fr ? 'Sombre' : 'Dark', exact: true }).click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      await snap('dark')
      await click(fr ? 'Suspendre' : 'Pause')
      assert.deepEqual(errors, [])
      assert.deepEqual(external, [])
      await page.close()
      console.log(
        'PASS',
        lang,
        width,
        'editor, simulator, save, failed load, retry on History, restore, export, local alert, theme, pause, no external traffic',
      )
    }
} finally {
  await browser.close()
}
