<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { ApiError } from '~/shared/api/client'
import { confirmPasswordReset, fetchMe } from '~/shared/api/auth'
import { messages } from '~/shared/lib/messages'
import { consumeAppPath } from '~/shared/lib/navigation'
import { newPasswordSchema, toFieldErrors } from '~/shared/lib/validation'
import { useSessionStore } from '~/stores/session'

definePageMeta({ layout: 'auth' })
useHead({ title: 'Новый пароль' })

const route = useRoute()
const session = useSessionStore()
const queryClient = useQueryClient()
const token = typeof route.query.token === 'string' ? route.query.token : ''
const linkInvalid = ref(token.length === 0)
const pending = ref(false)
const formError = ref('')
const state = reactive({ password: '', passwordConfirmation: '' })
const errors = reactive<Record<string, string>>({})

async function onSubmit() {
  formError.value = ''
  errors.password = ''
  errors.passwordConfirmation = ''

  const parsed = newPasswordSchema.safeParse(state)
  if (!parsed.success) {
    Object.assign(errors, toFieldErrors(parsed.error))
    return
  }

  pending.value = true
  try {
    await confirmPasswordReset({ token, ...parsed.data })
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
  finally {
    pending.value = false
  }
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
