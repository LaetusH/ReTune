import { safeRedirect } from '#shared/utils/redirect'

export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn } = useUserSession()
  const isGreeting = to.path === '/'
  const isJoin = to.path.startsWith('/join/')

  if (!loggedIn.value) {
    if (isGreeting || isJoin) return
    return navigateTo({ path: '/', query: { redirect: to.fullPath } })
  }

  if (isGreeting) {
    return navigateTo(safeRedirect(to.query.redirect) ?? '/dashboard')
  }
})
