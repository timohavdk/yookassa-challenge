<script setup lang="ts">
import CheckEmail from '~/features/auth/ui/CheckEmail.vue'

definePageMeta({ layout: 'auth' })
useHead({ title: 'Проверьте почту' })
</script>

<template>
  <CheckEmail />
</template>
