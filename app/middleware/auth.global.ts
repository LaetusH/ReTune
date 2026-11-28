import { safeRedirect } from '#shared/utils/redirect'

export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn } = useUserSession()
  const isGreeting = to.path === '/'

  if (!loggedIn.value) {
    // Also for /join/<code> (scanned QR codes): redirecting here, during SSR, sends the
    // name form straight away instead of loading the join page first.
    if (isGreeting) return
    return navigateTo({ path: '/', query: { redirect: to.fullPath } })
  }

  if (isGreeting) {
    return navigateTo(safeRedirect(to.query.redirect) ?? '/dashboard')
  }
})
