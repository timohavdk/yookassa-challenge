<script setup lang="ts">
import ResetPasswordForm from '~/features/auth/ui/ResetPasswordForm.vue'

definePageMeta({ layout: 'auth' })
useHead({ title: 'Новый пароль' })
</script>

<template>
  <ResetPasswordForm />
</template>
