<script setup lang="ts">
import VerifyEmail from '~/features/auth/ui/VerifyEmail.vue'

definePageMeta({ layout: 'auth' })
useHead({ title: 'Подтверждение почты' })
</script>

<template>
  <VerifyEmail />
</template>
