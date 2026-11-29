import { idParamsSchema } from '#shared/schemas/common'
import { updateLectureSchema } from '#shared/schemas/lecture'
import type { LectureState } from '#shared/types/domain'
import { topics } from '#shared/types/realtime'

/** Choose (or clear) the deck of a lecture. A deck shown before in this lecture resumes on its last slide, otherwise slide 0. */
export default defineEventHandler(async (event): Promise<LectureState> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { lecture, course } = await requireLectureAccess(event, id, 'owner')
  const { deckId } = await readValidatedBody(event, validateWith(updateLectureSchema))
  // Showing a deck marks it used for good (no corrected version any more): only in a live lecture.
  if (lecture.status !== 'live') throw apiError(409, 'not_live', 'The lecture is not live')
  const deck = deckId ? await requireDeckOfCourse(deckId, course.id) : null

  const index = await switchLectureDeck(lecture, deck)
  if (deck) await markDeckUsed(deck.id)
  publish(topics.lectureSlides(lecture.id), {
    type: 'deck.changed',
    lectureId: lecture.id,
    deck: deck ? toDeckInfo(deck) : null,
    index,
  })
  return toLectureState({ ...lecture, deckId: deck?.id ?? null, currentSlide: index }, course, true)
})
