import type { OnboardingStatus } from './types'
import { apiFetch } from './client'

export function fetchOnboardingStatus() {
  return apiFetch<OnboardingStatus>('/onboarding/status')
}
