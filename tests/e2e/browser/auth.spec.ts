import { expect, test } from '@playwright/test'
import { waitForGreeting } from './helpers'

test('a new user enters a name and lands on the dashboard', async ({ page }) => {
  const name = `pw-${Date.now().toString(36)}`
  await page.goto('/')
  await waitForGreeting(page)
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('radio', { name: /Lecturer/ }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`Hello, ${name}`)

  // Reloading keeps the session; the greeting redirects to the dashboard.
  await page.goto('/')
  await expect(page).toHaveURL(/\/dashboard$/)
})

test('a protected page redirects to the greeting and back', async ({ page }) => {
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/\?redirect=(%2F|\/)dashboard$/)
  await waitForGreeting(page)
  await page.getByLabel('Your name').fill(`pw-r-${Date.now().toString(36)}`)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
})
