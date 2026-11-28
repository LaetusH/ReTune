// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/ui',
    '@nuxtjs/i18n',
    'nuxt-auth-utils',
    '@nuxt/test-utils/module',
  ],

  devtools: { enabled: true },

  css: ['~/assets/css/main.css'],

  runtimeConfig: {
    // Empty defaults: see server/utils/config.ts for the fallbacks.
    databaseUrl: '',
    migrationsDir: '',
    uploadsDir: '',
    maxUploadMb: '',
    openrouterApiKey: '',
    openrouterModel: '',
    openrouterBaseUrl: '',
    wikipediaApiUrl: '',
    session: {
      // One year, in seconds.
      maxAge: 60 * 60 * 24 * 365,
      cookie: {
        // Override with NUXT_SESSION_COOKIE_SECURE=true when served over HTTPS.
        secure: false,
      },
    },
  },

  compatibilityDate: '2025-07-15',

  nitro: {
    // Pre-compressed .br/.gz copies of the JS/CSS (~1 MB → ~260 kB on a phone's first visit).
    compressPublicAssets: { gzip: true, brotli: true },
    experimental: {
      websocket: true,
    },
  },

  vite: {
    server: {
      // Dev only: let Cloudflare quick tunnels (`cloudflared tunnel --url …`) reach `nuxt dev`.
      allowedHosts: ['.trycloudflare.com'],
    },
  },

  typescript: {
    strict: true,
  },

  eslint: {
    config: {
      stylistic: true,
    },
  },

  i18n: {
    defaultLocale: 'en',
    strategy: 'no_prefix',
    detectBrowserLanguage: false,
    langDir: 'locales',
    locales: [{ code: 'en', language: 'en-US', file: 'en.json' }],
    vueI18n: './i18n.config.ts',
  },

  // Icons are served from the app itself (no runtime requests to the Iconify API).
  icon: {
    serverBundle: { collections: ['lucide'] },
    clientBundle: { scan: true },
  },
})
