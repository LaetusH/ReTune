import { expect, test } from '@playwright/test'
import { createCourse, enterAs, uniqueName, waitForGreeting } from './helpers'

test('a lecturer creates a course and a student joins by code and by link', async ({ browser }) => {
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  const code = await createCourse(lecturer, 'Distributed Systems')
  await expect(lecturer.getByRole('heading', { level: 1 })).toHaveText('Distributed Systems')
  await expect(lecturer.getByText('No students yet')).toBeVisible()

  const student = await enterAs(browser, uniqueName('stu'), 'student')
  await student.getByLabel('Join code').fill(code.toLowerCase())
  await student.getByRole('button', { name: 'Join', exact: true }).click()
  await expect(student.getByTestId('course-card')).toContainText('Distributed Systems')

  // A second student uses the join link before having a session.
  const context = await browser.newContext()
  const linkPage = await context.newPage()
  await linkPage.goto(`/join/${code}`)
  await expect(linkPage).toHaveURL(/\/\?redirect=/)
  await waitForGreeting(linkPage)
  await linkPage.getByLabel('Your name').fill(uniqueName('stu2'))
  await linkPage.getByRole('button', { name: 'Continue' }).click()
  await expect(linkPage).toHaveURL(/\/courses\/[0-9A-Z]{26}$/)
  await expect(linkPage.getByRole('heading', { level: 1 })).toHaveText('Distributed Systems')

  await lecturer.reload()
  await expect(lecturer.getByText('2 students')).toBeVisible()
})

test('the course page shows the join QR code with downloads', async ({ browser }) => {
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  const code = await createCourse(lecturer, 'Graphics')

  await lecturer.getByTestId('join-code').getByTestId('join-qr-button').click()
  const panel = lecturer.getByTestId('join-qr-panel')
  await expect(panel.getByTestId('join-qr').locator('img')).toHaveAttribute('src', /^data:image\/svg\+xml/)
  await expect(panel.getByTestId('join-qr')).toHaveAttribute('data-url', new RegExp(`/join/${code}$`))
  await expect(panel.getByTestId('qr-localhost-warning')).toBeVisible()

  const download = lecturer.waitForEvent('download')
  await panel.getByTestId('download-qr-svg').click()
  expect((await download).suggestedFilename()).toBe(`retune-join-${code}.svg`)
})
