export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  ssr: false,
  devtools: { enabled: false },
  modules: [
    '@nuxt/ui',
    '@pinia/nuxt',
    '@vueuse/nuxt',
    '@nuxt/eslint',
  ],
  css: ['~/assets/css/main.css'],
  devServer: {
    host: '127.0.0.1',
    port: 3000,
  },
  colorMode: {
    preference: 'light',
    fallback: 'light',
  },
  eslint: {
    config: {
      standalone: false,
    },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'ru' },
      title: 'Кабинет',
    },
  },
})
