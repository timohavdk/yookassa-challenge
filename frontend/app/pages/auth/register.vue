<script setup lang="ts">
import RegisterForm from '~/features/auth/ui/RegisterForm.vue'

definePageMeta({ layout: 'auth' })
useHead({ title: 'Регистрация' })
</script>

<template>
  <RegisterForm />
</template>
