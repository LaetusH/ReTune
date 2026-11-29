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
  // Scoped to the toast region: the toast's aria-live announcement can duplicate the text.
  const notifications = student.getByRole('region', { name: /Notifications/ })
  await expect(notifications.getByText(/You already sent “Too slow”\. It was not counted again\. You can send it again in \d+ s\./)).toBeVisible()
  await expect(student.getByTestId('feedback-too_slow')).toBeDisabled()
  await expect(lecturer.getByTestId('count-too_slow')).toHaveText('1')
})

test('spam questions are hidden until "Show all"; administrative ones get their own section', async ({ browser }) => {
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  const code = await createCourse(lecturer, 'Moderated')
  await lecturer.getByRole('button', { name: 'Start lecture' }).click()
  await expect(lecturer).toHaveURL(/\/presenter$/)

  const student = await enterAs(browser, uniqueName('stu'), 'student')
  await student.getByLabel('Join code').fill(code)
  await student.getByRole('button', { name: 'Join', exact: true }).click()
  await student.getByRole('link', { name: 'Join live lecture' }).click()
  for (const text of ['lol meme', 'What is an eigenvector?', 'When is the exam?']) {
    await student.getByLabel('Your question').fill(text)
    await student.getByRole('button', { name: 'Send question' }).click()
    await expect(student.getByLabel('Your question')).toHaveValue('')
  }

  // The mock classifies "lol meme" as spam and "exam" as administrative: both real questions show, in separate sections.
  const questions = lecturer.getByTestId('question')
  await expect(lecturer.getByTestId('questions-on-topic')).toContainText('eigenvector')
  await expect(lecturer.getByTestId('questions-administrative')).toContainText('When is the exam?')
  await expect(lecturer.getByTestId('toggle-filtered')).toHaveText('Show all (1 hidden)')
  await expect(questions.filter({ hasText: 'lol meme' })).toHaveCount(0)

  await lecturer.getByTestId('toggle-filtered').click()
  const spam = lecturer.getByTestId('questions-spam').getByTestId('question')
  await expect(spam).toContainText('lol meme')
  await expect(spam).toContainText('AI: Meme')

  // The lecturer disagrees: it moves to the main list and stays there after hiding the filtered ones.
  await spam.getByTestId('moderate-menu').click()
  await lecturer.getByTestId('moderate-useful').click()
  await expect(lecturer.getByTestId('questions-spam')).toHaveCount(0)
  await lecturer.getByTestId('toggle-filtered').click()
  await expect(questions.filter({ hasText: 'lol meme' })).toContainText('Moved by you')
  await expect(lecturer.getByTestId('toggle-filtered')).toHaveCount(0)
})

test('similar questions show as one summary; the originals open with a click and can be split out', async ({ browser }) => {
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  const code = await createCourse(lecturer, 'Grouped')
  await lecturer.getByRole('button', { name: 'Start lecture' }).click()
  await expect(lecturer).toHaveURL(/\/presenter$/)

  const texts = ['What is an eigenvector?', 'eigenvector definition please', 'Why is the determinant zero?']
  for (const [i, text] of texts.entries()) {
    const student = await enterAs(browser, uniqueName(`stu${i}`), 'student')
    await student.getByLabel('Join code').fill(code)
    await student.getByRole('button', { name: 'Join', exact: true }).click()
    await student.getByRole('link', { name: 'Join live lecture' }).click()
    await student.getByLabel('Your question').fill(text)
    await student.getByRole('button', { name: 'Send question' }).click()
    await expect(student.getByLabel('Your question')).toHaveValue('')
  }

  // The mock groups questions sharing a long word and writes "Summary of n questions about <word>".
  const questions = lecturer.getByTestId('question')
  await expect(questions).toHaveCount(2)
  const group = questions.first()
  await expect(group).toContainText('Summary of 2 questions about eigenvector')
  await expect(group.getByTestId('question-students')).toHaveText('Asked by 2 students')
  await expect(lecturer.getByTestId('original-question')).toHaveCount(0)

  await group.getByTestId('toggle-originals').click()
  const originals = group.getByTestId('original-question')
  await expect(originals).toHaveText([/What is an eigenvector\?/, /eigenvector definition please/])

  // "Doesn't belong here": three single questions again.
  await originals.nth(1).getByTestId('split-question').click()
  await expect(questions).toHaveCount(3)
  await expect(questions.getByTestId('toggle-originals')).toHaveCount(0)
})
