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

  await page.getByRole('button', { name: /Anrufverlauf freigeben/ }).click()
  await expect(page.getByRole('heading', { name: /Alles bereit/ })).toBeVisible()
  const year = new Date().getMonth() >= 1 ? new Date().getFullYear() : new Date().getFullYear() - 1
  await expect(page.getByText(new RegExp(`Einträge aus deinem Anrufverlauf ${year}`))).toBeVisible()
  // Nur Jahres-Chips, keine „Alle Jahre“-Option
  await expect(page.getByRole('button', { name: /Alle Jahre/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: new RegExp(`^${year}`) })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: new RegExp(`Mein Wrapped ${year} starten`) }).click()
  await expect(page.locator('.story-progress > div').first()).toBeVisible()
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
})

test('Demo funktioniert auch ohne Freigabe', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Demo ansehen/ }).click()
  await expect(page.locator('.story-progress > div')).toHaveCount(14)
})
