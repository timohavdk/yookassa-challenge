/** @type {import('stylelint').Config} */
export default {
  extends: [
    'stylelint-config-standard',
    'stylelint-config-standard-vue',
    '@dreamsicle.io/stylelint-config-tailwindcss',
  ],
  ignoreFiles: [
    '**/.nuxt/**',
    '**/.output/**',
    '**/node_modules/**',
    '**/dist/**',
    '**/playwright-report/**',
    '**/test-results/**',
  ],
  rules: {
    // Nuxt mounts the app on #__nuxt; that id is not ours to rename.
    'selector-id-pattern': '^(__nuxt|[a-z][a-z0-9]*(?:-[a-z0-9]+)*)$',
    'selector-pseudo-class-no-unknown': [
      true,
      {
        ignorePseudoClasses: ['deep', 'global', 'slotted'],
      },
    ],
  },
}
