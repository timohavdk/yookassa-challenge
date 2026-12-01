import { z } from 'zod'

const passwordSchema = z.string().superRefine((value, ctx) => {
  if (value.length < 8) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Минимум 8 символов' })
    return
  }
  if (!/\p{L}/u.test(value)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Добавьте хотя бы одну букву' })
  }
  if (!/\d/.test(value)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Добавьте хотя бы одну цифру' })
  }
})

const emailSchema = z.string().trim().min(1, 'Укажите email').email('Некорректный email')

function matchPasswords(
  value: { password: string, passwordConfirmation: string },
  ctx: z.RefinementCtx,
) {
  if (value.password !== value.passwordConfirmation) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['passwordConfirmation'],
      message: 'Пароли не совпадают',
    })
  }
}

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  passwordConfirmation: z.string(),
}).superRefine(matchPasswords)

export const newPasswordSchema = z.object({
  password: passwordSchema,
  passwordConfirmation: z.string(),
}).superRefine(matchPasswords)

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Укажите пароль'),
})

export const emailOnlySchema = z.object({
  email: emailSchema,
})

export function toFieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? '')
    if (key && !errors[key])
      errors[key] = issue.message
  }
  return errors
}
