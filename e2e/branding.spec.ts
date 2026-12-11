import { expect, test } from '@playwright/test'

test('hides Excalidraw branding, community links and library chrome', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('tab', { name: 'Untitled 1' })).toBeVisible()

  const hiddenSelectors = [
    '[data-testid="main-menu-trigger"]',
    '[data-testid="collab-button"]',
    '[data-testid="command-palette-button"]',
    '[data-testid="search-menu-button"]',
    '.help-icon',
    '.sidebar-trigger',
    '.App-toolbar__extra-tools-trigger',
    '.welcome-screen',
  ]

  for (const selector of hiddenSelectors) {
    const locator = page.locator(selector)
    if ((await locator.count()) > 0) {
      await expect(locator.first()).toBeHidden()
    }
  }

  const bodyText = await page.locator('body').innerText()
  expect(bodyText).not.toMatch(
    /Excalidraw|Discord|GitHub|YouTube|Library|Mermaid|Text to diagram/i,
  )

  await page.getByRole('button', { name: 'File' }).click()
  await expect(
    page.getByRole('menuitem', { name: 'Open board file…' }),
  ).toBeVisible()
  await expect(
    page.getByRole('menuitem', { name: 'Save board file' }),
  ).toBeVisible()
  await expect(
    page.getByRole('menuitem', { name: 'Third-party notices' }),
  ).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'View' }).click()
  await expect(page.getByRole('menuitem', { name: 'Frame tool' })).toBeVisible()
  await expect(
    page.getByRole('menuitem', { name: 'Laser pointer' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')

  await page.keyboard.press('?')
  const helpDialog = page.locator('.HelpDialog')
  if ((await helpDialog.count()) > 0) {
    await expect(helpDialog.first()).toBeHidden()
  }
})
