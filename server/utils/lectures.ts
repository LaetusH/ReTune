import { and, eq, isNull } from 'drizzle-orm'
import type { LectureState } from '../../shared/types/domain'
import { topics } from '../../shared/types/realtime'
import type { CourseRow, DeckRow, LectureRow } from '../database/schema'

export async function toLectureState(lecture: LectureRow, course: Pick<CourseRow, 'id' | 'title' | 'joinCode'>, isOwner: boolean): Promise<LectureState> {
  const [deck] = lecture.deckId
    ? await useDb().select().from(schema.decks).where(eq(schema.decks.id, lecture.deckId)).limit(1)
    : []
  return {
    id: lecture.id,
    title: lecture.title,
    status: lecture.status,
    currentSlide: lecture.currentSlide,
    startedAt: lecture.startedAt.toISOString(),
    endedAt: lecture.endedAt?.toISOString() ?? null,
    course: { id: course.id, title: course.title, ...(isOwner ? { joinCode: course.joinCode } : {}) },
    deck: deck ? toDeckInfo(deck) : null,
    isOwner,
  }
}

/** Throws 404 unless the deck exists and belongs to the course. */
export async function requireDeckOfCourse(deckId: string, courseId: string) {
  const [deck] = await useDb().select().from(schema.decks)
    .where(and(eq(schema.decks.id, deckId), eq(schema.decks.courseId, courseId))).limit(1)
  if (!deck) throw apiError(404, 'not_found', 'Deck not found in this course')
  return deck
}

/**
 * Marks a deck as used by a lecture (once): from then on its file cannot be replaced, because
 * feedback refers to its slides. Publishes `deck.updated` to the owner when it changes.
 */
export async function markDeckUsed(deckId: string) {
  const db = useDb()
  const [result] = await db.update(schema.decks).set({ usedAt: new Date() })
    .where(and(eq(schema.decks.id, deckId), isNull(schema.decks.usedAt)))
  if (!result.affectedRows) return
  const [deck] = await db.select().from(schema.decks).where(eq(schema.decks.id, deckId))
  if (deck) publish(topics.courseDecks(deck.courseId), { type: 'deck.updated', courseId: deck.courseId, deck: toDeckInfo(deck) })
}

/**
 * Shows `deck` (or none) in a live lecture and returns the slide to show: the slide the lecture was
 * last on in that deck (it remembers the slide it leaves for the outgoing deck), otherwise 0.
 */
export async function switchLectureDeck(lecture: Pick<LectureRow, 'id'>, deck: Pick<DeckRow, 'id' | 'pageCount'> | null) {
  const { lectures, lectureDeckSlides } = schema
  return retryTransaction(async (tx) => {
    // Locked and read again: a slide change may have landed since the access check.
    const [current] = await tx.select({ deckId: lectures.deckId, currentSlide: lectures.currentSlide })
      .from(lectures).where(eq(lectures.id, lecture.id)).for('update')
    if (current?.deckId) {
      await tx.insert(lectureDeckSlides).values({ lectureId: lecture.id, deckId: current.deckId, slideIndex: current.currentSlide })
        .onDuplicateKeyUpdate({ set: { slideIndex: current.currentSlide } })
    }
    const [resumed] = deck
      ? await tx.select({ slideIndex: lectureDeckSlides.slideIndex }).from(lectureDeckSlides)
          .where(and(eq(lectureDeckSlides.lectureId, lecture.id), eq(lectureDeckSlides.deckId, deck.id))).limit(1)
      : []
    const index = deck && resumed ? clampSlide(resumed.slideIndex, deck.pageCount) : 0
    await tx.update(lectures).set({ deckId: deck?.id ?? null, currentSlide: index }).where(eq(lectures.id, lecture.id))
    return index
  })
}

/**
 * Starts a live lecture. "At most one live lecture per course" is enforced by
 * locking the course row (`SELECT … FOR UPDATE`) inside a transaction.
 */
export async function startLecture(courseId: string, input: { title?: string, deckId?: string }) {
  if (input.deckId) await requireDeckOfCourse(input.deckId, courseId)
  const id = ulid()
  await retryTransaction(async (tx) => {
    await tx.select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.id, courseId)).for('update')
    const [live] = await tx.select({ id: schema.lectures.id }).from(schema.lectures)
      .where(and(eq(schema.lectures.courseId, courseId), eq(schema.lectures.status, 'live'))).limit(1)
    if (live) throw apiError(409, 'already_live', 'A lecture of this course is already live')
    await tx.insert(schema.lectures).values({
      id,
      courseId,
      title: input.title ?? null,
      deckId: input.deckId ?? null,
      status: 'live',
      currentSlide: 0,
      // App clock, not the DB clock: the presenter timer runs on server-aligned time.
      startedAt: new Date(),
    })
  })
  if (input.deckId) await markDeckUsed(input.deckId)
  const [lecture] = await useDb().select().from(schema.lectures).where(eq(schema.lectures.id, id))
  publish(topics.course(courseId), { type: 'lecture.started', courseId, lectureId: id })
  return lecture!
}

/** Ends a live lecture (idempotent) and notifies course and slides subscribers. */
export async function endLecture(lecture: LectureRow) {
  if (lecture.status === 'ended') return lecture
  const endedAt = new Date()
  await useDb().update(schema.lectures)
    .set({ status: 'ended', endedAt })
    .where(eq(schema.lectures.id, lecture.id))
  const message = { type: 'lecture.ended', courseId: lecture.courseId, lectureId: lecture.id } as const
  publish(topics.course(lecture.courseId), message)
  publish(topics.lectureSlides(lecture.id), message)
  return { ...lecture, status: 'ended' as const, endedAt }
}
