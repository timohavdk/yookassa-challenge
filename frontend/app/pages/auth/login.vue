<script setup lang="ts">
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { ApiError } from '~/shared/api/client'
import { login } from '~/shared/api/auth'
import { messages } from '~/shared/lib/messages'
import { consumeAppPath } from '~/shared/lib/navigation'
import { loginSchema, toFieldErrors } from '~/shared/lib/validation'
import { useSessionStore } from '~/stores/session'

definePageMeta({ layout: 'auth' })
useHead({ title: 'Вход' })

const session = useSessionStore()
const queryClient = useQueryClient()
const state = reactive({ email: '', password: '' })
const errors = reactive<Record<string, string>>({})
const formError = ref('')
const pending = ref(false)

const mutation = useMutation({
  mutationFn: login,
})

async function onSubmit() {
  formError.value = ''
  errors.email = ''
  errors.password = ''

  const parsed = loginSchema.safeParse(state)
  if (!parsed.success) {
    Object.assign(errors, toFieldErrors(parsed.error))
    return
  }

  pending.value = true
  try {
    const user = await mutation.mutateAsync(parsed.data)
    session.setUser(user)
    queryClient.clear()
    await navigateTo(consumeAppPath(user))
  }
  catch (error) {
    if (!(error instanceof ApiError)) {
      formError.value = 'Не удалось войти'
      return
    }
    if (error.status === 403 || error.code === 'email_not_verified') {
      await navigateTo({ path: '/auth/check-email', query: { email: parsed.data.email } })
      return
    }
    if (error.status === 429) {
      formError.value = messages.loginRateLimit
      return
    }
    if (error.status === 401 || error.code === 'invalid_credentials') {
      formError.value = messages.invalidCredentials
      return
    }
    formError.value = error.message || 'Не удалось войти'
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <AuthFrame title="Вход" lead="Почта и пароль от кабинета." @submit="onSubmit">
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
        autocomplete="current-password"
        class="w-full"
      />
    </UFormField>
    <StatusText :message="formError" />
    <UButton type="submit" class="w-full" :loading="pending">
      Войти
    </UButton>
    <template #footer>
      <TextLink to="/auth/forgot">
        Забыли пароль?
      </TextLink>
      <TextLink to="/auth/register">
        Регистрация
      </TextLink>
    </template>
  </AuthFrame>
</template>
