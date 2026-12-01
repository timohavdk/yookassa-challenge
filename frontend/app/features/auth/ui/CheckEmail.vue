<script setup lang="ts">
import { resendButtonLabel, useResendVerification } from '~/features/auth/model/useResendVerification'
import { messages } from '~/shared/lib/messages'

const route = useRoute()
const emailFromQuery = computed(() => typeof route.query.email === 'string'
  ? route.query.email
  : '')
const manualEmail = ref('')
const email = computed(() => emailFromQuery.value || manualEmail.value)
const { pending, message, errorMessage, secondsLeft, resend } = useResendVerification()
</script>

<template>
  <AuthMessage :title="messages.checkEmail">
    <p :class="$style.text">
      Мы отправили письмо со ссылкой
      <template v-if="emailFromQuery">
        на {{ emailFromQuery }}
      </template>.
      Перейдите по ней, чтобы открыть кабинет.
    </p>
    <UFormField v-if="!emailFromQuery" label="Email">
      <UInput v-model="manualEmail" name="email" type="email" autocomplete="email" class="w-full" />
    </UFormField>
    <StatusText :message="message" tone="success" />
    <StatusText :message="errorMessage" />
    <UButton
      class="w-full"
      :loading="pending"
      :disabled="secondsLeft > 0"
      @click="resend(email)"
    >
      {{ resendButtonLabel(secondsLeft, 'Отправить ещё раз') }}
    </UButton>
    <TextLink to="/auth/login">
      Перейти ко входу
    </TextLink>
  </AuthMessage>
</template>

<style module>
.text {
  margin: 0;
  color: var(--app-text-muted);
  font-size: 14px;
  line-height: 1.5;
}
</style>
