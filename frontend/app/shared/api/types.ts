export type SessionUser = {
  email: string
  onboardingCompleted: boolean
}

export type OnboardingStepId = 'context' | 'bot' | 'yookassa'

export type OnboardingStep = {
  id: OnboardingStepId
  done: boolean
}

export type OnboardingStatus = {
  completed: boolean
  steps: OnboardingStep[]
}

export type ApiErrorBody = {
  code: string
  message: string
  retryAfterSeconds?: number
}
