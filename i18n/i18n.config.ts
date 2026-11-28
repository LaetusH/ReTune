export default defineI18nConfig(() => ({
  legacy: false,
  fallbackLocale: 'en',
  datetimeFormats: {
    en: {
      short: { year: 'numeric', month: 'short', day: 'numeric' },
      long: { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' },
      time: { hour: '2-digit', minute: '2-digit' },
    },
  },
  numberFormats: {
    en: {
      integer: { maximumFractionDigits: 0 },
      decimal: { minimumFractionDigits: 1, maximumFractionDigits: 1 },
      percent: { style: 'percent', maximumFractionDigits: 0 },
    },
  },
}))
