import { expect, test, type Locator } from '@playwright/test'
import { makePdf } from '../../fixtures/makePdf'
import { createCourse, enterAs, uniqueName } from './helpers'

/** True once the slide canvas has been sized and painted (not the default blank 300×150). */
function painted(slide: Locator) {
  return slide.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    if (canvas.width === 300 && canvas.height === 150) return false
    const pixel = canvas.getContext('2d')!.getImageData(Math.floor(canvas.width / 2), 2, 1, 1).data
    return pixel[3]! > 0
  })
}

test('the lecturer uploads a PDF, presents it, and → advances the slide in both windows', async ({ browser }) => {
  const pages = 5
  const lecturer = await enterAs(browser, uniqueName('lec'), 'lecturer')
  await createCourse(lecturer, 'Computer Graphics')

  // Upload the generated PDF on the course page.
  await lecturer.getByTestId('deck-file').setInputFiles({
    name: 'Shaders.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await makePdf(pages, { texts: ['Vertex and fragment shaders'] })),
  })
  await lecturer.getByRole('button', { name: 'Upload' }).click()
  await expect(lecturer.getByTestId('deck')).toContainText('Shaders')
  await expect(lecturer.getByTestId('deck')).toContainText(`${pages} pages`)
  // The topic is analysed on upload (answered by the OpenRouter mock).
  await expect(lecturer.getByTestId('deck-topic-summary')).toContainText('Vertex and fragment shaders')

  // Start the lecture with the deck and open the presenter.
  await lecturer.getByRole('combobox').click()
  await lecturer.getByRole('option', { name: 'Shaders' }).click()
  await lecturer.getByRole('button', { name: 'Start lecture' }).click()
  await expect(lecturer).toHaveURL(/\/presenter$/)

  const counter = lecturer.getByTestId('slide-counter')
  await expect(counter).toHaveText(`1 / ${pages}`)
  await expect(lecturer.getByTestId('current-slide').locator('canvas')).toBeVisible()

  // The presentation window (same session) follows the presenter.
  const screen = await lecturer.context().newPage()
  await screen.goto(lecturer.url().replace(/\/presenter$/, '/screen'))
  await expect(screen.getByTestId('fullscreen-overlay')).toBeVisible()
  await expect(screen.getByTestId('pdf-slide')).toHaveAttribute('data-page', '1')
  // Direct page load (not client-side navigation): the canvas must still render.
  await expect.poll(() => painted(screen.getByTestId('pdf-slide'))).toBe(true)
  await expect.poll(() => painted(lecturer.getByTestId('current-slide'))).toBe(true)

  await lecturer.bringToFront()
  await lecturer.keyboard.press('ArrowRight')
  await expect(counter).toHaveText(`2 / ${pages}`)
  await expect(screen.getByTestId('pdf-slide')).toHaveAttribute('data-page', '2')
  await expect(screen.getByTestId('pdf-slide')).toHaveAttribute('data-rendered', '2')
  await expect(lecturer.getByTestId('current-slide').getByTestId('pdf-slide')).toHaveAttribute('data-rendered', '2')

  // A clicker (PageDown) in the screen window drives the presenter too.
  await screen.bringToFront()
  await screen.getByTestId('fullscreen-overlay').click()
  await screen.keyboard.press('PageDown')
  await expect(screen.getByTestId('pdf-slide')).toHaveAttribute('data-rendered', '3')
  await expect(counter).toHaveText(`3 / ${pages}`)
  await expect(lecturer.getByTestId('current-slide').getByTestId('pdf-slide')).toHaveAttribute('data-rendered', '3')
  await expect(lecturer.getByTestId('next-slide').getByTestId('pdf-slide')).toHaveAttribute('data-rendered', '4')

  // The next-slide preview shows the placeholder after the last slide.
  await lecturer.bringToFront()
  await lecturer.keyboard.press('End')
  await expect(counter).toHaveText(`${pages} / ${pages}`)
  await expect(lecturer.getByTestId('next-slide')).toContainText('End of presentation')
})
