<script setup lang="ts">
import ForgotPasswordForm from '~/features/auth/ui/ForgotPasswordForm.vue'

definePageMeta({ layout: 'auth' })
useHead({ title: 'Сброс пароля' })
</script>

<template>
  <ForgotPasswordForm />
</template>
