import { expect, test } from '@playwright/test'
import { makePdf } from '../../fixtures/makePdf'
import { createCourse, enterAs, uniqueName } from './helpers'

test('proofreading results appear after upload; an issue is shown on its slide and can be ignored', async ({ browser }) => {
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  await createCourse(lecturer, 'Algorithms')

  await lecturer.getByTestId('deck-file').setInputFiles({
    name: 'Trees.pdf',
    mimeType: 'application/pdf',
    // The mock reports "teh" as a typo and "2 + 2 = 5" as a content mistake.
    buffer: Buffer.from(await makePdf(3, { texts: ['Search in teh tree', 'Arithmetic: 2 + 2 = 5'] })),
  })
  await lecturer.getByRole('button', { name: 'Upload' }).click()

  // The check runs in the background; its result is pushed without a reload.
  const proofread = lecturer.getByTestId('deck-proofread')
  await expect(proofread).toHaveAttribute('data-status', 'ready')
  const toggle = lecturer.getByTestId('deck-proofread-toggle')
  await expect(toggle).toHaveText(/1 typo to fix/)
  await expect(lecturer.getByTestId('deck-proofread-content')).toHaveText(/1 content note/)

  await toggle.click()
  const issues = lecturer.getByTestId('deck-issue')
  await expect(issues).toHaveCount(2)
  await expect(issues.first()).toContainText('teh')
  await expect(issues.first()).toContainText('the')

  // The preview renders the slide and marks the wrong text.
  await issues.first().getByTestId('deck-issue-show').click()
  const preview = lecturer.getByTestId('issue-preview')
  await expect(preview.getByTestId('pdf-slide')).toHaveAttribute('data-rendered', '1')
  await expect(preview.getByTestId('slide-highlight')).toHaveCount(1)
  // First issue: only "Next" is shown, on the last one only "Previous".
  await expect(lecturer.getByTestId('issue-preview-prev')).toHaveCount(0)
  await lecturer.getByTestId('issue-preview-next').click()
  await expect(preview.getByTestId('pdf-slide')).toHaveAttribute('data-rendered', '2')
  await expect(lecturer.getByTestId('issue-preview-next')).toHaveCount(0)
  await expect(lecturer.getByTestId('issue-preview-prev')).toBeVisible()
  await lecturer.keyboard.press('Escape')

  // Icon buttons explain themselves on hover.
  await issues.first().getByTestId('deck-issue-ignore').hover()
  await expect(lecturer.getByRole('tooltip', { name: 'Ignore in this deck' })).toBeVisible()

  // Ignored in all decks of the course: listed as an ignored term, which can be removed again.
  await issues.first().getByTestId('deck-issue-ignore-course').click()
  await expect(proofread).toContainText('No typos or obvious mistakes found.')
  await expect(lecturer.getByTestId('deck-issue')).toHaveCount(1)
  await expect(lecturer.getByTestId('ignored-term')).toHaveText(['teh'])
  // Ignored issues stay after a reload.
  await lecturer.reload()
  await expect(lecturer.getByTestId('deck-proofread-toggle')).toHaveCount(0)
  await expect(lecturer.getByTestId('deck-proofread-content')).toHaveText(/1 content note/)
  await lecturer.getByTestId('ignored-term-remove').click()
  await expect(lecturer.getByTestId('ignored-term')).toHaveCount(0)
  await expect(lecturer.getByTestId('deck-proofread-toggle')).toHaveText(/1 typo to fix/)

  // Unused slides can be replaced; once a lecture showed them, no longer.
  await expect(lecturer.getByTestId('deck').getByTestId('deck-replace')).toBeVisible()
  await lecturer.getByRole('combobox').click()
  await lecturer.getByRole('option', { name: 'Trees' }).click()
  await lecturer.getByRole('button', { name: 'Start lecture' }).click()
  await expect(lecturer).toHaveURL(/\/presenter$/)
  await lecturer.goBack()
  await expect(lecturer.getByTestId('deck')).toBeVisible()
  await expect(lecturer.getByTestId('deck').getByTestId('deck-replace')).toHaveCount(0)
})
