import { expect, test, type Page } from '@playwright/test'

/** Oberfläche der Android-App im Browser – das native Plugin ist hier simuliert. */

function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  return errors
}

test('Freigabe des Anrufverlaufs → nur ein Jahr → Story → direkt bei Instagram teilen', async ({ page }) => {
  const errors = collectErrors(page)
  await page.goto('./')
  await expect(page.getByRole('heading', { name: /Bevor es losgeht/ })).toBeVisible()
  await expect(page.getByText(/keine anderen Jahre/)).toBeVisible()
  await expect(page.getByText(/Name und Profilbild/)).toBeVisible()
  // Keine Demo in der App
  await expect(page.getByRole('button', { name: /Demo/ })).toHaveCount(0)

  await page.getByRole('button', { name: /Anrufverlauf freigeben/ }).click()
  await expect(page.getByRole('heading', { name: /Alles bereit/ })).toBeVisible()
  // Anrufliste und Kontakte werden zusammen angefragt
  expect(await page.evaluate(() => window.__cwMock?.requested)).toEqual([['callLog', 'contacts']])
  const savedOnly = page.getByRole('switch', { name: /Nur eingespeicherte Kontakte/ })
  await expect(savedOnly).toBeChecked()
  await expect(page.getByText(/nicht in deinen Kontakten stehen, werden ignoriert/)).toBeVisible()
  await expect(page.getByRole('button', { name: /Kontakte freigeben/ })).toHaveCount(0)
  const year = new Date().getMonth() >= 1 ? new Date().getFullYear() : new Date().getFullYear() - 1
  await expect(page.getByText(new RegExp(`Einträge aus deinem Anrufverlauf ${year}`))).toBeVisible()
  // Jahresauswahl ist in der App vorerst ausgeblendet
  await expect(page.getByText('Welches Jahr?')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Alle Jahre/ })).toHaveCount(0)

  await page.getByRole('button', { name: new RegExp(`Mein Wrapped ${year} starten`) }).click()
  await expect(page.locator('.story-progress > div').first()).toBeVisible()
  // Profilbilder aus den Kontakten erscheinen in der Story
  await expect(async () => {
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('.story-frame .avatar.has-photo img').first()).toBeVisible({ timeout: 1500 })
  }).toPass({ timeout: 20_000 })
  await page.locator('.share-pill').click()
  await expect(page.locator('.share-preview img')).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Auf Instagram teilen' }).click()
  await expect.poll(() => page.evaluate(() => window.__cwMock?.shared.at(-1)?.target)).toBe('com.instagram.android')
  expect(await page.evaluate(() => window.__cwMock?.shared.at(-1)?.paths[0])).toMatch(/calls-wrapped-\d{4}-.*-story\.png$/)

  // In der Galerie speichern
  await page.getByRole('button', { name: /In Galerie speichern/ }).click()
  await expect.poll(() => page.evaluate(() => window.__cwMock?.saved.length)).toBe(1)
  await expect(page.getByRole('status')).toContainText('Galerie')
  expect(errors).toEqual([])
})

test('Bereits erteilte Berechtigung öffnet direkt die Übersicht', async ({ page }) => {
  await page.goto('./?perm=granted')
  await expect(page.getByRole('heading', { name: /Alles bereit/ })).toBeVisible()
  expect(await page.evaluate(() => window.__cwMock?.requests)).toBe(0)
})

test('Abgelehnte Berechtigung führt zu den Einstellungen', async ({ page }) => {
  await page.goto('./?perm=denied')
  await page.getByRole('button', { name: /Anrufverlauf freigeben/ }).click()
  await expect(page.getByRole('button', { name: /Einstellungen öffnen/ })).toBeVisible()
  await expect(page.getByText(/Zugriff wurde abgelehnt/)).toBeVisible()
})

test('Früher abgelehnte Berechtigung zeigt sofort den Weg in die Einstellungen', async ({ page }) => {
  await page.goto('./?perm=blocked')
  await expect(page.getByRole('button', { name: /Einstellungen öffnen/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Anrufverlauf freigeben/ })).toHaveCount(0)

  // In den Einstellungen erlaubt → zurück in der App geht es direkt weiter
  await page.getByRole('button', { name: /Einstellungen öffnen/ }).click()
  await page.evaluate(() => {
    window.__cwMock?.allowInSettings('callLog')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByRole('heading', { name: /Alles bereit/ })).toBeVisible()
})

/** Zahl in der Kachel „Gespräche“ */
async function conversations(page: Page): Promise<number> {
  const text = await page.locator('.stat-row .card').filter({ hasText: 'Gespräche' }).locator('b').innerText()
  return Number(text.replace(/\D/g, ''))
}

test('„Nur eingespeicherte Kontakte“ lässt sich abschalten und bleibt gespeichert', async ({ page }) => {
  await page.goto('./?perm=granted')
  await expect(page.getByRole('heading', { name: /Alles bereit/ })).toBeVisible()
  const savedOnly = page.getByRole('switch', { name: /Nur eingespeicherte Kontakte/ })
  await expect(savedOnly).toBeChecked()
  const onlySaved = await conversations(page)
  // Mit Kontakte-Zugriff wurden nur Nummern aus dem Anrufverlauf abgeglichen
  const lookedUp = await page.evaluate(() => window.__cwMock?.lookedUp ?? [])
  expect(lookedUp.length).toBeGreaterThan(10)
  expect(lookedUp).not.toContain('')

  await savedOnly.click()
  await expect(savedOnly).not.toBeChecked()
  await expect(page.getByText(/zählen mit/)).toBeVisible()
  await expect.poll(() => conversations(page)).toBeGreaterThan(onlySaved)

  await page.reload()
  await expect(page.getByRole('heading', { name: /Alles bereit/ })).toBeVisible()
  await expect(page.getByRole('switch', { name: /Nur eingespeicherte Kontakte/ })).not.toBeChecked()
})

test('Ohne Kontakte zählt der Name im Anrufverlauf – Kontakte lassen sich nachträglich freigeben', async ({ page }) => {
  // Wie nach einem Update: Anrufliste schon erlaubt, Kontakte noch nie gefragt
  await page.goto('./?perm=granted&contacts=prompt')
  await expect(page.getByRole('heading', { name: /Alles bereit/ })).toBeVisible()
  await expect(page.getByRole('switch', { name: /Nur eingespeicherte Kontakte/ })).toBeChecked()
  await expect(page.getByText(/nicht in deinen Kontakten stehen, werden ignoriert/)).toBeVisible()
  await page.locator('summary', { hasText: 'Namen anpassen' }).click()
  await expect(page.locator('.contact-row').first()).toBeVisible()
  await expect(page.locator('.contact-row .avatar.has-photo')).toHaveCount(0)

  await page.getByRole('button', { name: /Kontakte freigeben/ }).click()
  await expect(page.getByRole('button', { name: /Kontakte freigeben/ })).toHaveCount(0)
  expect(await page.evaluate(() => window.__cwMock?.requested)).toEqual([['contacts']])
  await expect(page.locator('.contact-row .avatar.has-photo img').first()).toBeVisible()
})

test('Dauerhaft abgelehnte Kontakte: über die Einstellungen erlauben', async ({ page }) => {
  await page.goto('./?contacts=denied')
  await page.getByRole('button', { name: /Anrufverlauf freigeben/ }).click()
  await expect(page.getByRole('heading', { name: /Alles bereit/ })).toBeVisible()
  // Die Auswertung klappt trotzdem
  await expect.poll(() => conversations(page)).toBeGreaterThan(0)
  await page.getByRole('button', { name: /In den Einstellungen erlauben/ }).click()
  expect(await page.evaluate(() => window.__cwMock?.settings)).toBe(1)

  // Nutzer erlaubt die Kontakte in den Einstellungen und kehrt zurück
  await page.evaluate(() => {
    window.__cwMock?.allowInSettings('contacts')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByRole('button', { name: /In den Einstellungen erlauben/ })).toHaveCount(0)
  await page.locator('summary', { hasText: 'Namen anpassen' }).click()
  await expect(page.locator('.contact-row .avatar.has-photo img').first()).toBeVisible()
})

test('Töne lassen sich in der Story aus- und wieder einschalten', async ({ page }) => {
  const errors = collectErrors(page)
  await page.goto('./?perm=granted')
  await page.getByRole('button', { name: /starten/ }).click()
  const off = page.getByRole('button', { name: 'Ton ausschalten' })
  await expect(off).toHaveAttribute('aria-pressed', 'true')
  // Die Tonausgabe läuft nach dem Tippen auf „Starten“
  await page.waitForTimeout(1500)
  await off.click()
  await expect(page.getByRole('button', { name: 'Ton einschalten' })).toHaveAttribute('aria-pressed', 'false')

  // Bleibt auf dem Gerät gemerkt
  await page.reload()
  await page.getByRole('button', { name: /starten/ }).click()
  await expect(page.getByRole('button', { name: 'Ton einschalten' })).toBeVisible()
  await page.getByRole('button', { name: 'Ton einschalten' }).click()
  await expect(page.getByRole('button', { name: 'Ton ausschalten' })).toBeVisible()
  expect(errors).toEqual([])
})

test('Stoppuhr: der Zeiger dreht sich um die Mitte der Uhr', async ({ page }) => {
  await page.goto('./?perm=granted')
  await page.getByRole('button', { name: /starten/ }).click()
  // Zur Rekord-Slide blättern
  for (let i = 0; i < 12 && (await page.locator('.slide-longestCall').count()) === 0; i++) {
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(80)
  }
  const hand = page.locator('.slide-longestCall .stopwatch g[transform]').last()
  await expect.poll(async () => (await hand.getAttribute('transform')) ?? '', { timeout: 5000 }).toMatch(/^rotate\([1-9][\d.]* 50 56\)$/)
})
