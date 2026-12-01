import { expect, test } from '@playwright/test'

test('layout stays usable on a phone-sized screen', async ({ page }) => {
  await page.goto('/patients')
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible()
  await expect(page.getByLabel('Search patients')).toBeVisible()
  // The page itself must not scroll sideways; the table scrolls inside its own container.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
})
