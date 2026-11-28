import { fetch } from '@nuxt/test-utils/e2e'
import type { Client } from './users'
import { client, createSession, uniqueName } from './users'

/** Multipart deck upload as `owner`. */
export async function upload(owner: Client, courseId: string, data: Uint8Array | string, filename = 'slides.pdf', title?: string) {
  const form = new FormData()
  form.append('file', new Blob([data as BlobPart], { type: 'application/pdf' }), filename)
  if (title !== undefined) form.append('title', title)
  const res = await fetch(`/api/courses/${courseId}/decks`, { method: 'POST', body: form, headers: { cookie: owner.cookie } })
  return { status: res.status, body: await res.json().catch(() => null) }
}

/** Multipart `PUT /api/decks/:id/file` (replace the PDF) as `user`. */
export async function replaceFile(user: Client, deckId: string, data: Uint8Array | string) {
  const form = new FormData()
  form.append('file', new Blob([data as BlobPart], { type: 'application/pdf' }), 'fixed.pdf')
  return user.request('PUT', `/api/decks/${deckId}/file`, undefined, { body: form })
}

/** A lecturer with a course "Graphics" and one enrolled student. */
export async function world() {
  const ownerCookie = await createSession(uniqueName('own'), 'lecturer')
  const owner = client(ownerCookie)
  const studentCookie = await createSession(uniqueName('stu'), 'student')
  const student = client(studentCookie)
  const course = (await owner.post('/api/courses', { title: 'Graphics' })).body
  await student.post('/api/courses/join', { code: course.joinCode })
  return { owner, ownerCookie, student, studentCookie, course }
}
