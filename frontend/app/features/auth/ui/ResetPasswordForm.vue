<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { useSessionStore } from '~/entities/session'
import { useAuthForm } from '~/features/auth/model/useAuthForm'
import { confirmPasswordReset, fetchMe } from '~/shared/api/auth'
import { ApiError } from '~/shared/api/client'
import { messages } from '~/shared/lib/messages'
import { consumeAppPath } from '~/shared/lib/navigation'
import { newPasswordSchema } from '~/shared/lib/validation'

const route = useRoute()
const session = useSessionStore()
const queryClient = useQueryClient()
const token = typeof route.query.token === 'string'
  ? route.query.token
  : ''
const linkInvalid = ref(token.length === 0)
const state = reactive({ password: '', passwordConfirmation: '' })
const { errors, formError, pending, submit } = useAuthForm(newPasswordSchema, state)

async function onSubmit() {
  await submit(async (data) => {
    try {
      await confirmPasswordReset({ token, ...data })
      const user = await fetchMe()
      session.setUser(user)
      queryClient.clear()
      await navigateTo(consumeAppPath(user))
    }
    catch (error) {
      if (!(error instanceof ApiError)) {
        formError.value = 'Не удалось сохранить пароль'
        return
      }
      if (error.status === 410 || error.code === 'token_invalid') {
        linkInvalid.value = true
        return
      }
      if (error.status === 422) {
        errors.password = error.message || 'Пароль не подходит'
        return
      }
      formError.value = error.message
    }
  })
}
</script>

<template>
  <AuthMessage
    v-if="linkInvalid"
    :title="messages.linkInvalid"
    lead="Срок ссылки истёк или она уже использована."
  >
    <TextLink to="/auth/forgot">
      Запросить новую ссылку
    </TextLink>
  </AuthMessage>

  <AuthFrame v-else title="Новый пароль" lead="Придумайте пароль для входа." @submit="onSubmit">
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
      Сохранить пароль
    </UButton>
  </AuthFrame>
</template>
