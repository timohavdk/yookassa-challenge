<script setup lang="ts">
import { useMutation } from '@tanstack/vue-query'
import { ApiError } from '~/shared/api/client'
import { requestPasswordReset } from '~/shared/api/auth'
import { messages } from '~/shared/lib/messages'
import { emailOnlySchema, toFieldErrors } from '~/shared/lib/validation'

definePageMeta({ layout: 'auth' })
useHead({ title: 'Сброс пароля' })

const state = reactive({ email: '' })
const errors = reactive<Record<string, string>>({})
const formError = ref('')
const success = ref('')
const pending = ref(false)

const mutation = useMutation({
  mutationFn: requestPasswordReset,
})

async function onSubmit() {
  formError.value = ''
  success.value = ''
  errors.email = ''

  const parsed = emailOnlySchema.safeParse(state)
  if (!parsed.success) {
    Object.assign(errors, toFieldErrors(parsed.error))
    return
  }

  pending.value = true
  try {
    await mutation.mutateAsync(parsed.data)
    success.value = messages.resetSent
  }
  catch (error) {
    if (error instanceof ApiError && error.status === 429) {
      formError.value = messages.resetRateLimit
      return
    }
    formError.value = error instanceof ApiError ? error.message : 'Не удалось отправить письмо'
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <AuthFrame
    title="Сброс пароля"
    lead="Укажите email — отправим ссылку для нового пароля."
    @submit="onSubmit"
  >
    <UFormField label="Email" :error="errors.email || undefined">
      <UInput
        v-model="state.email"
        name="email"
        type="email"
        autocomplete="email"
        class="w-full"
      />
    </UFormField>
    <StatusText :message="success" tone="success" />
    <StatusText :message="formError" />
    <UButton type="submit" class="w-full" :loading="pending">
      Отправить ссылку
    </UButton>
    <template #footer>
      <TextLink to="/auth/login">
        Вернуться ко входу
      </TextLink>
    </template>
  </AuthFrame>
</template>
