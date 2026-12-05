export interface SessionUser {
  email: string
  onboardingCompleted: boolean
}

export type OnboardingStepId = 'context' | 'bot' | 'yookassa'

export interface OnboardingStep {
  id: OnboardingStepId
  done: boolean
}

export interface OnboardingStatus {
  completed: boolean
  steps: OnboardingStep[]
}

export interface ApiErrorBody {
  code: string
  message: string
  retryAfterSeconds?: number
  templateUrl?: string
  instructionUrl?: string
  connectPath?: string
  details?: Record<string, unknown>
}
