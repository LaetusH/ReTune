import { expect, test } from '@playwright/test'
import { createCourse, enterAs, uniqueName, waitForGreeting } from './helpers'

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

test('the presentation window goes fullscreen with the first key press in the presenter', async ({ browser }) => {
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  await createCourse(lecturer, 'Networks')

  const popup = lecturer.waitForEvent('popup')
  await lecturer.getByRole('button', { name: 'Start lecture' }).click()
  const screen = await popup
  await expect(lecturer).toHaveURL(/\/presenter$/)

  // A page cannot go fullscreen by itself: the screen waits, the presenter offers it.
  await expect(screen.getByTestId('fullscreen-overlay')).toBeVisible()
  await expect(lecturer.getByTestId('screen-fullscreen')).toBeVisible()

  // The presenter hands its key press over to the screen window (capability delegation).
  await lecturer.keyboard.press('ArrowRight')
  await expect.poll(() => screen.evaluate(() => !!document.fullscreenElement)).toBe(true)
  await expect(screen.getByTestId('fullscreen-overlay')).toHaveCount(0)
  await expect(lecturer.getByTestId('screen-fullscreen')).toHaveCount(0)
})

test('students can join a running lecture via the QR code; the lecturer can download it', async ({ browser }) => {
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  const code = await createCourse(lecturer, 'Networks')

  const popup = lecturer.waitForEvent('popup')
  await lecturer.getByLabel('Lecture title (optional)').fill('Routing')
  await lecturer.getByRole('button', { name: 'Start lecture' }).click()
  const screen = await popup
  await lecturer.getByTestId('presenter-join-code').click()

  const qr = screen.getByTestId('screen-join-code').getByTestId('join-qr')
  await expect(qr.locator('img')).toHaveAttribute('src', /^data:image\/svg\+xml/)
  const url = await qr.getAttribute('data-url')
  expect(url).toMatch(/^http:\/\/localhost:\d+\/join\/[A-Z0-9]{6}$/)
  expect(url!.endsWith(`/join/${code}`)).toBe(true)

  // Presenter popover: preview, localhost warning (tests run on localhost), download.
  await lecturer.getByTestId('join-qr-button').click()
  const panel = lecturer.getByTestId('join-qr-panel')
  await expect(panel.getByTestId('join-qr')).toHaveAttribute('data-url', url!)
  await expect(panel.getByTestId('qr-localhost-warning')).toBeVisible()
  const download = lecturer.waitForEvent('download')
  await panel.getByTestId('download-qr-png').click()
  expect((await download).suggestedFilename()).toBe(`retune-join-${code}.png`)

  // A new student scans the code: name form first, then straight into the lecture.
  const context = await browser.newContext()
  const student = await context.newPage()
  await student.goto(url!)
  await expect(student).toHaveURL(/\/\?redirect=/)
  await waitForGreeting(student)
  await student.getByLabel('Your name').fill(uniqueName('stu'))
  await student.getByRole('radio', { name: /Student/ }).click()
  await student.getByRole('button', { name: 'Continue' }).click()
  await expect(student).toHaveURL(/\/lectures\/[0-9A-Z]{26}$/)
  await expect(student.getByRole('heading', { level: 1 })).toHaveText('Routing')
})

test('a logged-in student opening a join link is redirected by the server, without the joining screen', async ({ browser }) => {
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  const code = await createCourse(lecturer, 'Security')
  await lecturer.getByLabel('Lecture title (optional)').fill('Crypto')
  await lecturer.getByRole('button', { name: 'Start lecture' }).click()
  await expect(lecturer).toHaveURL(/\/presenter$/)

  const student = await enterAs(browser, uniqueName('stu'), 'student')
  const response = await student.request.get(`/join/${code}`, { maxRedirects: 0 })
  expect(response.status()).toBe(302)
  expect(response.headers().location).toMatch(/\/lectures\/[0-9A-Z]{26}$/)

  await student.goto(`/join/${code}`)
  await expect(student).toHaveURL(/\/lectures\/[0-9A-Z]{26}$/)
  await expect(student.getByRole('heading', { level: 1 })).toHaveText('Crypto')
})

test('an invalid join link shows the error', async ({ browser }) => {
  const student = await enterAs(browser, uniqueName('stu'), 'student')
  await student.goto('/join/ZZZZZZ')
  await expect(student.getByTestId('join-error')).toBeVisible()
})
