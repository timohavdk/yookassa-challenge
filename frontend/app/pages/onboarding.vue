<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { fetchOnboardingStatus } from '~/shared/api/onboarding'
import type { OnboardingStepId } from '~/shared/api/types'

useHead({ title: 'Онбординг' })

const stepLabels: Record<OnboardingStepId, string> = {
  context: 'Контекст бизнеса',
  bot: 'Чат-бот',
  yookassa: 'ЮKassa',
}

const { data, isPending, isError } = useQuery({
  queryKey: ['onboarding-status'],
  queryFn: fetchOnboardingStatus,
})

function label(id: string) {
  if (id === 'context' || id === 'bot' || id === 'yookassa') return stepLabels[id]
  return id
}
</script>

<template>
  <section>
    <h1 :class="$style.title">
      Онбординг
    </h1>
    <p :class="$style.lead">
      Чек-лист готовности. Настройка шагов появится отдельно.
    </p>
    <p v-if="isPending" :class="$style.note">
      Загрузка…
    </p>
    <p v-else-if="isError" :class="$style.error">
      Не удалось загрузить шаги
    </p>
    <ul v-else :class="$style.list">
      <li v-for="step in data?.steps ?? []" :key="step.id" :class="$style.step">
        <span :class="step.done ? $style.done : $style.todo" aria-hidden="true">
          {{ step.done ? '✓' : '○' }}
        </span>
        <span>{{ label(step.id) }}</span>
        <span :class="$style.status">{{ step.done ? 'Готово' : 'Не сделано' }}</span>
      </li>
    </ul>
  </section>
</template>

<style module>
.title {
  margin: 0 0 8px;
  font-size: 28px;
  color: var(--app-text);
}

.lead,
.note {
  margin: 0 0 20px;
  color: var(--app-text-muted);
}

.error {
  margin: 0;
  color: var(--app-error);
}

.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.step {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  background: var(--app-bg);
  border: 1px solid rgba(10, 37, 64, 0.1);
  border-radius: 10px;
}

.done {
  color: #009973;
}

.todo {
  color: var(--app-text-muted);
}

.status {
  margin-left: auto;
  color: var(--app-text-muted);
  font-size: 14px;
}
</style>
