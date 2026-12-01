<script setup lang="ts">
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { ApiError } from '~/shared/api/client'
import { registerAccount } from '~/shared/api/auth'
import { registerSchema, toFieldErrors } from '~/shared/lib/validation'

definePageMeta({ layout: 'auth' })
useHead({ title: 'Регистрация' })

const queryClient = useQueryClient()
const state = reactive({
  email: '',
  password: '',
  passwordConfirmation: '',
})
const errors = reactive<Record<string, string>>({})
const formError = ref('')
const pending = ref(false)

const mutation = useMutation({
  mutationFn: registerAccount,
})

async function onSubmit() {
  formError.value = ''
  errors.email = ''
  errors.password = ''
  errors.passwordConfirmation = ''

  const parsed = registerSchema.safeParse(state)
  if (!parsed.success) {
    Object.assign(errors, toFieldErrors(parsed.error))
    return
  }

  pending.value = true
  try {
    const result = await mutation.mutateAsync(parsed.data)
    queryClient.clear()
    await navigateTo({
      path: '/auth/check-email',
      query: { email: result.email || parsed.data.email },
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
  finally {
    pending.value = false
  }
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
