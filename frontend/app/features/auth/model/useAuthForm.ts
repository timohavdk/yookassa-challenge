import type { z } from 'zod'
import { toFieldErrors } from '~/shared/lib/validation'

export function useAuthForm<Schema extends z.ZodTypeAny>(schema: Schema, state: object) {
  const errors = reactive<Record<string, string>>({})
  const formError = ref('')
  const pending = ref(false)

  async function submit(action: (data: z.infer<Schema>) => Promise<void>) {
    formError.value = ''
    for (const key of Object.keys(state))
      errors[key] = ''

    const parsed = schema.safeParse(state)
    if (!parsed.success) {
      Object.assign(errors, toFieldErrors(parsed.error))
      return
    }

    pending.value = true
    try {
      await action(parsed.data)
    }
    finally {
      pending.value = false
    }
  }

  return { errors, formError, pending, submit }
}
