import { expect, test } from '@playwright/test'
import { createCourse, enterAs, uniqueName } from './helpers'

test('live state updates without reload: start, join, end', async ({ browser }) => {
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  const code = await createCourse(lecturer, 'Operating Systems')

  const student = await enterAs(browser, uniqueName('stu'), 'student')
  await student.getByLabel('Join code').fill(code)
  await student.getByRole('button', { name: 'Join', exact: true }).click()
  const card = student.getByTestId('course-card')
  await expect(card).toContainText('Operating Systems')
  await expect(card.getByTestId('live-badge')).toHaveCount(0)

  await lecturer.getByLabel('Lecture title (optional)').fill('Scheduling')
  await lecturer.getByRole('button', { name: 'Start lecture' }).click()
  await expect(lecturer).toHaveURL(/\/lectures\/[0-9A-Z]{26}\/presenter$/)
  await expect(lecturer.getByRole('heading', { level: 1 })).toHaveText('Scheduling')

  // Pushed over the WebSocket to the student's dashboard.
  await expect(card.getByTestId('live-badge')).toBeVisible()
  await card.getByRole('link', { name: 'Join live lecture' }).click()
  await expect(student.getByRole('heading', { level: 1 })).toHaveText('Scheduling')

  await lecturer.getByRole('button', { name: 'End lecture' }).click()
  await lecturer.getByTestId('confirm-end-lecture').click()
  await expect(lecturer).toHaveURL(/\/courses\/[0-9A-Z]{26}$/)

  await expect(student.getByTestId('lecture-ended')).toContainText('Lecture ended')
})

test('starting opens the presentation window; the join code can be shown there', async ({ browser }) => {
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  const code = await createCourse(lecturer, 'Databases')

  const popup = lecturer.waitForEvent('popup')
  await lecturer.getByRole('button', { name: 'Start lecture' }).click()
  const screen = await popup
  await expect(screen).toHaveURL(/\/lectures\/[0-9A-Z]{26}\/screen$/)
  await expect(lecturer).toHaveURL(/\/presenter$/)

  // Always visible to the lecturer; hidden on the screen until toggled.
  const toggle = lecturer.getByTestId('presenter-join-code')
  await expect(toggle).toContainText(code)
  await expect(screen.getByTestId('screen-join-code')).toHaveCount(0)

  await toggle.click()
  await expect(screen.getByTestId('screen-join-code')).toContainText(code)
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')

  await toggle.click()
  await expect(screen.getByTestId('screen-join-code')).toHaveCount(0)
})
