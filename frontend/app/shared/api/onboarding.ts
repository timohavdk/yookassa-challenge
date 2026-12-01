import { apiFetch } from './client'
import type { OnboardingStatus } from './types'

export function fetchOnboardingStatus() {
  return apiFetch<OnboardingStatus>('/onboarding/status')
}
