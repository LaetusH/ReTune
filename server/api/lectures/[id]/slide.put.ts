import { eq } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'
import { slideIndexSchema } from '#shared/schemas/lecture'
import { topics } from '#shared/types/realtime'

/** The server is the single source of truth for the current slide. */
export default defineEventHandler(async (event): Promise<{ index: number }> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { lecture } = await requireLectureAccess(event, id, 'owner')
  const { index: requested } = await readValidatedBody(event, validateWith(slideIndexSchema))

  const [deck] = lecture.deckId
    ? await useDb().select({ pageCount: schema.decks.pageCount }).from(schema.decks).where(eq(schema.decks.id, lecture.deckId))
    : []
  const index = clampSlide(requested, deck?.pageCount ?? 0)

  await useDb().update(schema.lectures).set({ currentSlide: index }).where(eq(schema.lectures.id, lecture.id))
  publish(topics.lectureSlides(lecture.id), { type: 'slide.changed', lectureId: lecture.id, index })
  return { index }
})
