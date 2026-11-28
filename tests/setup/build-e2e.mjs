// Builds the app for e2e tests into .nuxt/test/e2e. Run in a child process so
// Nuxt's logger does not take over the test runner's console.
import { loadNuxt, buildNuxt } from '@nuxt/kit'

const [rootDir, buildDir, outputDir] = process.argv.slice(2)
const nuxt = await loadNuxt({
  cwd: rootDir,
  dev: false,
  overrides: { buildDir, nitro: { output: { dir: outputDir } } },
})
await buildNuxt(nuxt)
await nuxt.close()
