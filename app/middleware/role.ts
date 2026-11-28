import type { Role } from '#shared/types/domain'

declare module '#app' {
  interface PageMeta {
    /** Restricts a page to one role (use together with `middleware: 'role'`). */
    role?: Role
  }
}

export default defineNuxtRouteMiddleware((to) => {
  const { user } = useUserSession()
  const role = to.meta.role
  if (role && user.value?.role !== role) {
    return navigateTo('/dashboard')
  }
})
