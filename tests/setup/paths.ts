import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

export const rootDir = fileURLToPath(new URL('../..', import.meta.url))
/** One shared production build for all e2e test files. */
export const e2eBuildDir = resolve(rootDir, '.nuxt', 'test', 'e2e')
export const e2eOutputDir = resolve(e2eBuildDir, 'output')
