import { setup } from '@nuxt/test-utils/e2e'
import { e2eBuildDir, e2eOutputDir, rootDir } from './paths'

/** Starts a server from the shared e2e build (built once in globalSetup). */
export async function setupE2e() {
  await setup({
    rootDir,
    server: true,
    build: false,
    buildDir: e2eBuildDir,
    nuxtConfig: { nitro: { output: { dir: e2eOutputDir } } },
  })
}
