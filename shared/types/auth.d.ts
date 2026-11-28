import type { Role } from './domain'

declare module '#auth-utils' {
  interface User {
    id: string
    name: string
    role: Role
  }
}

export {}
