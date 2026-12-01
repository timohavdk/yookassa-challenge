<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { ApiError } from '~/shared/api/client'
import { verifyEmail } from '~/shared/api/auth'
import { messages } from '~/shared/lib/messages'
import { useResendVerification } from '~/features/auth/useResendVerification'
import { useSessionStore } from '~/stores/session'

definePageMeta({ layout: 'auth' })
useHead({ title: 'Подтверждение почты' })

const route = useRoute()
const session = useSessionStore()
const queryClient = useQueryClient()
const token = typeof route.query.token === 'string' ? route.query.token : ''
const pending = ref(Boolean(token))
const invalid = ref(!token)
const formError = ref('')
const email = ref('')
const { pending: resendPending, message, errorMessage, secondsLeft, resend } = useResendVerification()

onMounted(async () => {
  if (!token) return
  try {
    const user = await verifyEmail({ token })
    session.setUser(user)
    queryClient.clear()
    await navigateTo('/onboarding')
  }
  catch (error) {
    pending.value = false
    if (error instanceof ApiError && (error.status === 410 || error.code === 'token_invalid')) {
      invalid.value = true
      return
    }
    formError.value = error instanceof ApiError ? error.message : 'Не удалось подтвердить почту'
  }
})
</script>

<template>
  <AuthMessage
    v-if="invalid"
    :title="messages.linkInvalid"
    lead="Запросите новое письмо на свою почту."
  >
    <UFormField label="Email">
      <UInput v-model="email" name="email" type="email" autocomplete="email" class="w-full" />
    </UFormField>
    <StatusText :message="message" tone="success" />
    <StatusText :message="errorMessage" />
    <UButton
      class="w-full"
      :loading="resendPending"
      :disabled="secondsLeft > 0"
      @click="resend(email)"
    >
      {{ secondsLeft > 0 ? `Повторить через ${secondsLeft} с` : 'Отправить письмо' }}
    </UButton>
  </AuthMessage>

  <AuthMessage v-else title="Подтверждение почты" lead="Проверяем ссылку…">
    <StatusText :message="formError" />
    <p v-if="pending" :class="$style.note">
      Подождите немного.
    </p>
  </AuthMessage>
</template>

<style module>
.note {
  margin: 0;
  color: var(--app-text-muted);
  font-size: 14px;
}
</style>
