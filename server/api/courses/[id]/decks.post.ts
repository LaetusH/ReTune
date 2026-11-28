import { eq } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'
import type { DeckInfo } from '#shared/types/domain'

/** Room for multipart boundaries and the title field on top of the file itself. */
const MULTIPART_OVERHEAD = 64 * 1024

/** Multipart upload: field `file` (PDF), optional `title`. Analyses the slide topic before answering. */
export default defineEventHandler(async (event): Promise<DeckInfo> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { course } = await requireCourseOwner(event, id)
  const { maxUploadBytes } = serverConfig()

  // Reject early from the header, before reading the body.
  const declared = Number(getRequestHeader(event, 'content-length') ?? 0)
  if (declared > maxUploadBytes + MULTIPART_OVERHEAD) {
    throw apiError(413, 'file_too_large', `Upload exceeds ${maxUploadBytes} bytes`)
  }

  const parts = await readMultipartFormData(event)
  const file = parts?.find(p => p.name === 'file' && p.filename !== undefined)
  if (!file) throw apiError(400, 'invalid_file', 'Missing file field')
  // Check again on the actual buffer.
  if (file.data.length > maxUploadBytes) throw apiError(413, 'file_too_large', `Upload exceeds ${maxUploadBytes} bytes`)

  const pageCount = await pdfPageCount(file.data)
  if (pageCount === null) throw apiError(400, 'invalid_file', 'Not a valid PDF')

  const titlePart = parts?.find(p => p.name === 'title' && p.filename === undefined)
  const title = deckTitle(titlePart?.data.toString('utf8'), file.filename)

  const topic = await analyseDeckTopic(file.data, { courseTitle: course.title, deckTitle: title })

  const deckId = ulid()
  const fileKey = deckFileKey(deckId)
  const storage = useBlobStorage()
  await storage.put(fileKey, file.data)
  try {
    await useDb().insert(schema.decks).values({ id: deckId, courseId: course.id, title, fileKey, pageCount, sizeBytes: file.data.length, ...topic })
  }
  catch (error) {
    await storage.delete(fileKey)
    throw error
  }

  const [deck] = await useDb().select().from(schema.decks).where(eq(schema.decks.id, deckId))
  setResponseStatus(event, 201)
  return toDeckInfo(deck!)
})
