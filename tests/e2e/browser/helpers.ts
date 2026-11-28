import { expect, type Browser, type Page } from '@playwright/test'

let counter = 0
export function uniqueName(prefix: string) {
  counter += 1
  return `${prefix}-${Date.now().toString(36)}-${counter}`
}

/** Waits until the greeting form is hydrated (typing earlier gets reset by hydration). */
export async function waitForGreeting(page: Page) {
  await expect(page.locator('[data-testid="greeting-form"][data-hydrated="true"]')).toBeVisible()
}

/** Opens a fresh browser context and enters with the given name and role. */
export async function enterAs(browser: Browser, name: string, role: 'lecturer' | 'student'): Promise<Page> {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto('/')
  await waitForGreeting(page)
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('radio', { name: role === 'lecturer' ? /Lecturer/ : /Student/ }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  return page
}

/** Lecturer creates a course from the dashboard and returns its join code (on the course page). */
export async function createCourse(page: Page, title: string) {
  await page.getByLabel('Course title').fill(title)
  await page.getByRole('button', { name: 'Create course' }).click()
  await expect(page).toHaveURL(/\/courses\/[0-9A-Z]{26}$/)
  const code = (await page.getByTestId('join-code-value').textContent())!.trim()
  expect(code).toMatch(/^[A-Z0-9]{6}$/)
  return code
}
