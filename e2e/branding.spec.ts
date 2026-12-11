import { expect, test } from '@playwright/test'

test('shows a clean MatchDrawer burger menu with GitHub only', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('tab', { name: 'Untitled 1' })).toBeVisible()

  const hiddenSelectors = [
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
    /Excalidraw|Discord|YouTube|Library|Mermaid|Text to diagram/i,
  )

  const menuTrigger = page.locator('[data-testid="main-menu-trigger"]')
  await expect(menuTrigger).toBeVisible()
  await menuTrigger.click()

  await expect(page.getByText('Open board file…')).toBeVisible()
  await expect(page.getByText('Save board file')).toBeVisible()
  await expect(page.getByText('Export PNG…')).toBeVisible()
  await expect(page.getByText('Export SVG…')).toBeVisible()
  await expect(page.getByText('Share board…')).toBeVisible()
  await expect(page.getByRole('link', { name: 'GitHub' })).toBeVisible()

  await expect(page.getByText('Discord chat')).toHaveCount(0)
  await expect(page.getByText('Follow us')).toHaveCount(0)
  await expect(page.getByText('Excalidraw links')).toHaveCount(0)
  await expect(page.getByText('Find on canvas')).toHaveCount(0)

  await page.getByText('Help').click()
  const help = page.getByRole('dialog', { name: 'Help' })
  await expect(help).toBeVisible()
  await expect(help.getByRole('link', { name: 'GitHub' })).toBeVisible()
  await expect(help.getByRole('link', { name: 'Project license' })).toBeVisible()
  await help.getByRole('button', { name: 'Close' }).click()

  await page.getByRole('button', { name: 'File' }).click()
  await expect(
    page.getByRole('menuitem', { name: 'Open board file…' }),
  ).toBeVisible()
  await expect(
    page.getByRole('menuitem', { name: 'Save board file' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'View' }).click()
  await expect(page.getByRole('menuitem', { name: 'Frame tool' })).toBeVisible()
  await expect(
    page.getByRole('menuitem', { name: 'Laser pointer' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')

  await page.keyboard.press('?')
  if ((await page.locator('.HelpDialog').count()) > 0) {
    await expect(page.locator('.HelpDialog').first()).toBeHidden()
  }
})
