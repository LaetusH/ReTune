/**
 * Server settings. `runtimeConfig` (NUXT_* env vars) wins; the plain variable names
 * from `.env.example` (DATABASE_URL, UPLOADS_DIR, MAX_UPLOAD_MB, OPENROUTER_*) are the fallback.
 */
export function serverConfig() {
  const config = useRuntimeConfig()
  return {
    databaseUrl: config.databaseUrl || process.env.DATABASE_URL || 'mysql://retune:retune@localhost:3306/retune',
    migrationsDir: config.migrationsDir || process.env.MIGRATIONS_DIR || './server/database/migrations',
    uploadsDir: config.uploadsDir || process.env.UPLOADS_DIR || './.data/uploads',
    maxUploadBytes: Number(config.maxUploadMb || process.env.MAX_UPLOAD_MB || 50) * 1024 * 1024,
    /** Empty: AI features (deck topics, question moderation) are off. */
    openRouterApiKey: config.openrouterApiKey || process.env.OPENROUTER_API_KEY || '',
    openRouterModel: config.openrouterModel || process.env.OPENROUTER_MODEL || 'anthropic/claude-haiku-5.5',
    openRouterBaseUrl: config.openrouterBaseUrl || process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
  }
}
