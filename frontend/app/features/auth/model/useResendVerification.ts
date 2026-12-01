import { resendVerification } from '~/shared/api/auth'
import { ApiError } from '~/shared/api/client'
import { messages } from '~/shared/lib/messages'
import { useCooldown } from '~/shared/lib/useCooldown'
import { emailOnlySchema } from '~/shared/lib/validation'

export function resendButtonLabel(secondsLeft: number, readyLabel: string) {
  if (secondsLeft > 0)
    return `Повторить через ${secondsLeft} с`
  return readyLabel
}

export function useResendVerification() {
  const pending = ref(false)
  const message = ref('')
  const errorMessage = ref('')
  const { secondsLeft, start } = useCooldown()

  async function resend(email: string) {
    if (secondsLeft.value > 0 || pending.value)
      return
    message.value = ''
    errorMessage.value = ''

    const parsed = emailOnlySchema.safeParse({ email })
    if (!parsed.success) {
      errorMessage.value = parsed.error.issues[0]?.message ?? 'Некорректный email'
      return
    }

    pending.value = true
    try {
      await resendVerification({ email: parsed.data.email })
      message.value = messages.mailSent
    }
    catch (error) {
      if (error instanceof ApiError && error.status === 429) {
        errorMessage.value = error.message || messages.resetRateLimit
        if (error.retryAfterSeconds)
          start(error.retryAfterSeconds)
        return
      }
      errorMessage.value = error instanceof ApiError
        ? error.message
        : 'Не удалось отправить письмо'
    }
    finally {
      pending.value = false
    }
  }

  return {
    pending,
    message,
    errorMessage,
    secondsLeft,
    resend,
  }
}
