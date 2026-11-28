import { desc, eq } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'
import type { DeckInfo } from '#shared/types/domain'

export default defineEventHandler(async (event): Promise<DeckInfo[]> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { course } = await requireCourseOwner(event, id)
  const rows = await useDb().select().from(schema.decks)
    .where(eq(schema.decks.courseId, course.id))
    .orderBy(desc(schema.decks.createdAt), desc(schema.decks.id))
  return rows.map(toDeckInfo)
})
