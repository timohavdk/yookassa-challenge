<script setup lang="ts">
import LoginForm from '~/features/auth/ui/LoginForm.vue'

definePageMeta({ layout: 'auth' })
useHead({ title: 'Вход' })
</script>

<template>
  <LoginForm />
</template>
