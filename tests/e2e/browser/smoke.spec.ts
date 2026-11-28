import { expect, test } from '@playwright/test'

test('greeting page renders', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('ReTune')
})
