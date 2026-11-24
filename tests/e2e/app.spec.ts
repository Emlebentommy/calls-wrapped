import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'

const fixture = (name: string) => path.join(import.meta.dirname, '..', 'fixtures', name)

function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  return errors
}

test('Startseite lädt ohne Fehler', async ({ page }) => {
  const errors = collectErrors(page)
  await page.goto('./')
  await expect(page.getByRole('heading', { name: /Calls\s*Wrapped/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Anrufliste laden/ })).toBeVisible()
  expect(errors).toEqual([])
})

test('Demo: durch die ganze Story klicken und eine Grafik teilen', async ({ page }) => {
  const errors = collectErrors(page)
  await page.goto('./')
  await page.getByRole('button', { name: /Demo ansehen/ }).first().click()
  const segments = page.locator('.story-progress > div')
  await expect(segments).toHaveCount(14)
  for (let i = 0; i < 13; i++) await page.keyboard.press('ArrowRight')
  await expect(page.getByText(/am Telefon/).last()).toBeVisible()
  await page.locator('.summary-actions').getByRole('button', { name: 'Teilen' }).click()

  const img = page.locator('.share-preview img')
  await expect(img).toBeVisible({ timeout: 15_000 })
  expect(await img.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])).toEqual([1080, 1920])
  await page.getByRole('button', { name: 'Post 4:5' }).click()
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalHeight)).toBe(1350)
  await expect(page.getByRole('button', { name: /Auf Instagram teilen/ })).toBeVisible()
  expect(errors).toEqual([])
})

test('Import einer Android-Sicherung (SMS Backup & Restore)', async ({ page }) => {
  const errors = collectErrors(page)
  await page.goto('./')
  await page.getByRole('button', { name: /Anrufliste laden/ }).click()
  await page.locator('input[type=file]').setInputFiles(fixture('calls-beispiel.xml'))
  await expect(page.getByRole('heading', { name: /Alles bereit/ })).toBeVisible()
  await expect(page.getByText('SMS Backup & Restore (Android)', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: /Mein Wrapped \d{4} starten/ }).click()
  await expect(page.locator('.story-progress > div').first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: /Alles bereit/ })).toBeVisible()
  expect(errors).toEqual([])
})

test('Ungültige Datei zeigt eine verständliche Fehlermeldung', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Anrufliste laden/ }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'falsch.csv', mimeType: 'text/csv', buffer: Buffer.from('foo,bar\n1,2') })
  await expect(page.getByRole('alert')).toContainText('Datums-Spalte')
})

test('Galerie: alle Karten als ZIP speichern (ohne Teilen-Menü)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Desktop-Browser ohne Web Share speichern stattdessen')
  await page.goto('./#demo')
  await expect(page.locator('.story-progress > div')).toHaveCount(14)
  for (let i = 0; i < 13; i++) await page.keyboard.press('ArrowRight')
  await page.getByRole('button', { name: 'Alle Karten' }).click()
  const button = page.getByRole('button', { name: /Alle 13 Karten teilen/ })
  await expect(button).toBeEnabled({ timeout: 30_000 })
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  expect(download.suggestedFilename()).toMatch(/^calls-wrapped-\d{4}\.zip$/)
  const { unzipSync } = await import('fflate')
  const { readFile } = await import('node:fs/promises')
  const entries = Object.keys(unzipSync(new Uint8Array(await readFile((await download.path())!))))
  expect(entries).toHaveLength(13)
  expect(entries.every((n) => n.endsWith('-story.png'))).toBe(true)
})
