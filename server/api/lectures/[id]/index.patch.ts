import { eq } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'
import { updateLectureSchema } from '#shared/schemas/lecture'
import type { LectureState } from '#shared/types/domain'
import { topics } from '#shared/types/realtime'

/** Choose (or clear) the deck of a lecture. Resets the slide to 0. */
export default defineEventHandler(async (event): Promise<LectureState> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { lecture, course } = await requireLectureAccess(event, id, 'owner')
  const { deckId } = await readValidatedBody(event, validateWith(updateLectureSchema))
  const deck = deckId ? await requireDeckOfCourse(deckId, course.id) : null

  await useDb().update(schema.lectures).set({ deckId: deck?.id ?? null, currentSlide: 0 }).where(eq(schema.lectures.id, lecture.id))
  if (deck) await markDeckUsed(deck.id)
  publish(topics.lectureSlides(lecture.id), {
    type: 'deck.changed',
    lectureId: lecture.id,
    deck: deck ? toDeckInfo(deck) : null,
    index: 0,
  })
  return toLectureState({ ...lecture, deckId: deck?.id ?? null, currentSlide: 0 }, course, true)
})
