import { expect, test } from '@playwright/test'

const ORIGIN = 'http://localhost:4173'

test('loads the app from the service worker cache while offline', async ({
  page,
  context,
}) => {
  const externalRequests: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    const isHttp = url.protocol === 'http:' || url.protocol === 'https:'
    if (isHttp && url.origin !== ORIGIN) externalRequests.push(request.url())
  })

  await page.goto('/')
  await expect(page.getByText('MatchDrawer')).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Untitled 1' })).toBeVisible()

  // Wait for the generated service worker to finish installing, then reload so
  // the page is controlled by it.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect(page.getByRole('tab', { name: 'Untitled 1' })).toBeVisible()
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('MatchDrawer')).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Untitled 1' })).toBeVisible()
  await context.setOffline(false)

  expect(externalRequests).toEqual([])
})
