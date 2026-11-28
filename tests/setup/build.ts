import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { e2eBuildDir, e2eOutputDir, rootDir } from './paths'

/** Builds the app once into `.nuxt/test/e2e` (skipped with E2E_SKIP_BUILD=1 if a build exists). */
export function buildForE2e() {
  if (process.env.E2E_SKIP_BUILD && existsSync(resolve(e2eOutputDir, 'server/index.mjs'))) return
  execFileSync(process.execPath, [resolve(rootDir, 'tests/setup/build-e2e.mjs'), rootDir, e2eBuildDir, e2eOutputDir], {
    cwd: rootDir,
    stdio: ['ignore', 'ignore', 'inherit'],
  })
}
