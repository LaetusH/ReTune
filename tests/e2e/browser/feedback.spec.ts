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
