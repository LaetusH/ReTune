import { expect, test } from '@playwright/test'
import { createCourse, enterAs, uniqueName } from './helpers'

test('a student clicks "Too fast" and the lecturer\'s presenter shows the count', async ({ browser }) => {
  // Lecturer: enter, create a course, start a lecture.
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  const code = await createCourse(lecturer, 'Linear Algebra')
  await lecturer.getByRole('button', { name: 'Start lecture' }).click()
  await expect(lecturer).toHaveURL(/\/presenter$/)
  await expect(lecturer.getByTestId('count-too_fast')).toHaveText('0')

  // Student: enter, join by code, open the live lecture, click "Too fast".
  const student = await enterAs(browser, uniqueName('stu'), 'student')
  await student.getByLabel('Join code').fill(code)
  await student.getByRole('button', { name: 'Join', exact: true }).click()
  await student.getByRole('link', { name: 'Join live lecture' }).click()
  await student.getByTestId('feedback-too_fast').click()
  await expect(student.getByTestId('feedback-too_fast')).toBeDisabled()
  await expect(student.getByTestId('feedback-too_fast')).toContainText(/again in \d+ s/)

  await expect(lecturer.getByTestId('count-too_fast')).toHaveText('1')
  await expect(lecturer.getByTestId('active-students')).toHaveText('1 of 1 students active')

  // Questions arrive live and can be marked as answered.
  await student.getByLabel('Your question').fill('Can you repeat the definition of a basis?')
  await student.getByRole('button', { name: 'Send question' }).click()
  const question = lecturer.getByTestId('question').filter({ hasText: 'definition of a basis' })
  await expect(question).toBeVisible()
  await question.getByTestId('mark-answered').click()
  await expect(question.getByTestId('mark-answered')).toHaveCount(0)
})

test('quick taps on different buttons are all recorded', async ({ browser }) => {
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  const code = await createCourse(lecturer, 'Rapid taps')
  await lecturer.getByRole('button', { name: 'Start lecture' }).click()
  await expect(lecturer).toHaveURL(/\/presenter$/)

  const student = await enterAs(browser, uniqueName('stu'), 'student')
  await student.getByLabel('Join code').fill(code)
  await student.getByRole('button', { name: 'Join', exact: true }).click()
  await student.getByRole('link', { name: 'Join live lecture' }).click()

  // Slow the network a little so the first request is still in flight during the second tap.
  await student.route('**/feedback', async (route) => {
    await new Promise(r => setTimeout(r, 400))
    await route.continue()
  })
  await student.getByTestId('feedback-too_fast').click()
  await student.getByTestId('feedback-need_example').click()

  await expect(lecturer.getByTestId('count-too_fast')).toHaveText('1')
  await expect(lecturer.getByTestId('count-need_example')).toHaveText('1')

  // Counts stay for the 2-minute window (they must not vanish after a few seconds).
  await lecturer.waitForTimeout(5000)
  await expect(lecturer.getByTestId('count-too_fast')).toHaveText('1')
  await expect(lecturer.getByTestId('count-need_example')).toHaveText('1')
})

test('a press the server rejects (cooldown after reload) tells the student why', async ({ browser }) => {
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  const code = await createCourse(lecturer, 'Cooldown')
  await lecturer.getByRole('button', { name: 'Start lecture' }).click()
  await expect(lecturer).toHaveURL(/\/presenter$/)

  const student = await enterAs(browser, uniqueName('stu'), 'student')
  await student.getByLabel('Join code').fill(code)
  await student.getByRole('button', { name: 'Join', exact: true }).click()
  await student.getByRole('link', { name: 'Join live lecture' }).click()
  await student.getByTestId('feedback-too_slow').click()
  await expect(student.getByTestId('feedback-too_slow')).toBeDisabled()

  // The page forgets the countdown on reload, the server does not.
  await student.reload()
  await expect(student.getByTestId('feedback-too_slow')).toBeEnabled()
  await student.getByTestId('feedback-too_slow').click()
  await expect(student.getByText(/You already sent “Too slow”\. It was not counted again\. You can send it again in \d+ s\./)).toBeVisible()
  await expect(student.getByTestId('feedback-too_slow')).toBeDisabled()
  await expect(lecturer.getByTestId('count-too_slow')).toHaveText('1')
})
