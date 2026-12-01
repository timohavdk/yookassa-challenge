<script setup lang="ts">
import { useMutation } from '@tanstack/vue-query'
import { useAuthForm } from '~/features/auth/model/useAuthForm'
import { requestPasswordReset } from '~/shared/api/auth'
import { ApiError } from '~/shared/api/client'
import { messages } from '~/shared/lib/messages'
import { emailOnlySchema } from '~/shared/lib/validation'

const state = reactive({ email: '' })
const success = ref('')
const { errors, formError, pending, submit } = useAuthForm(emailOnlySchema, state)

const mutation = useMutation({
  mutationFn: requestPasswordReset,
})

async function onSubmit() {
  success.value = ''
  await submit(async (data) => {
    try {
      await mutation.mutateAsync(data)
      success.value = messages.resetSent
    }
    catch (error) {
      if (error instanceof ApiError && error.status === 429) {
        formError.value = messages.resetRateLimit
        return
      }
      formError.value = error instanceof ApiError
        ? error.message
        : 'Не удалось отправить письмо'
    }
  })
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
