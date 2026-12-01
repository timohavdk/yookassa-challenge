<script setup lang="ts">
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useAuthForm } from '~/features/auth/model/useAuthForm'
import { registerAccount } from '~/shared/api/auth'
import { ApiError } from '~/shared/api/client'
import { registerSchema } from '~/shared/lib/validation'

const queryClient = useQueryClient()
const state = reactive({
  email: '',
  password: '',
  passwordConfirmation: '',
})
const { errors, formError, pending, submit } = useAuthForm(registerSchema, state)

const mutation = useMutation({
  mutationFn: registerAccount,
})

async function onSubmit() {
  await submit(async (data) => {
    try {
      const result = await mutation.mutateAsync(data)
      queryClient.clear()
      await navigateTo({
        path: '/auth/check-email',
        query: { email: result.email || data.email },
      })
    }
    catch (error) {
      if (!(error instanceof ApiError)) {
        formError.value = 'Не удалось зарегистрироваться'
        return
      }
      if (error.status === 409 || error.code === 'email_taken') {
        errors.email = error.message || 'Email уже зарегистрирован'
        return
      }
      if (error.code === 'email_invalid') {
        errors.email = error.message || 'Некорректный email'
        return
      }
      if (error.status === 422 || error.code === 'password_invalid') {
        errors.password = error.message || 'Пароль не подходит'
        return
      }
      formError.value = error.message || 'Не удалось зарегистрироваться'
    }
  })
}
</script>

<template>
  <AuthFrame
    title="Регистрация"
    lead="Почта и пароль. Дальше придёт письмо для подтверждения."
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
    <UFormField label="Пароль" :error="errors.password || undefined">
      <UInput
        v-model="state.password"
        name="password"
        type="password"
        autocomplete="new-password"
        class="w-full"
      />
    </UFormField>
    <UFormField label="Подтверждение пароля" :error="errors.passwordConfirmation || undefined">
      <UInput
        v-model="state.passwordConfirmation"
        name="passwordConfirmation"
        type="password"
        autocomplete="new-password"
        class="w-full"
      />
    </UFormField>
    <StatusText :message="formError" />
    <UButton type="submit" class="w-full" :loading="pending">
      Зарегистрироваться
    </UButton>
    <template #footer>
      <span>Уже есть аккаунт?</span>
      <TextLink to="/auth/login">
        Войти
      </TextLink>
    </template>
  </AuthFrame>
</template>
