import { eq } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'
import type { DeckInfo } from '#shared/types/domain'

/**
 * Multipart upload: field `file` (PDF), optional `title`. Analyses the slide topic before answering;
 * proofreading runs in the background and ends with `deck.updated` on `course:{id}:decks`.
 */
export default defineEventHandler(async (event): Promise<DeckInfo> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { course } = await requireCourseOwner(event, id)
  const file = await readPdfUpload(event)
  const title = deckTitle(file.title, file.filename)

  const topic = await analyseDeckTopic(file.data, { courseTitle: course.title, deckTitle: title })

  const deckId = ulid()
  const fileKey = deckFileKey(deckId)
  const storage = useBlobStorage()
  await storage.put(fileKey, file.data)
  try {
    await useDb().insert(schema.decks).values({ id: deckId, courseId: course.id, title, fileKey, pageCount: file.pageCount, sizeBytes: file.data.length, ...topic })
  }
  catch (error) {
    await storage.delete(fileKey)
    throw error
  }
  await proofreadInBackground(event, deckId)

  const [deck] = await useDb().select().from(schema.decks).where(eq(schema.decks.id, deckId))
  setResponseStatus(event, 201)
  return toDeckInfo(deck!)
})
