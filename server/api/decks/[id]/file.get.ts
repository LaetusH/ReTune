import { idParamsSchema } from '#shared/schemas/common'

export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { deck } = await requireDeckAccess(event, id, 'member')
  const stream = await useBlobStorage().getStream(deck.fileKey)
  if (!stream) throw apiError(404, 'not_found', 'Deck file missing')
  setResponseHeaders(event, {
    'content-type': 'application/pdf',
    'content-length': deck.sizeBytes,
    'cache-control': 'private, max-age=3600',
    'content-disposition': `inline; filename="${deck.id}.pdf"`,
  })
  return sendStream(event, stream)
})
