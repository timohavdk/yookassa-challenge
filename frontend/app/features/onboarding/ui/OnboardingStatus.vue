<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { fetchOnboardingStatus } from '~/shared/api/onboarding'

const steps = [
  {
    id: 'context',
    label: 'Контекст агента',
    to: '/settings/agent',
    later: false,
  },
  {
    id: 'bot',
    label: 'Чат-бот',
    to: '/connect/telegram',
    later: false,
  },
  {
    id: 'yookassa',
    label: 'Подключение ЮKassa',
    to: '/connect/yookassa',
    later: false,
  },
] as const

const { data, isPending, isError } = useQuery({
  queryKey: ['onboarding-status'],
  queryFn: fetchOnboardingStatus,
})

function stepDone(id: string) {
  return data.value?.steps.find(step => step.id === id)?.done
}
</script>

<template>
  <section>
    <h1 :class="$style.title">
      Онбординг
    </h1>
    <p :class="$style.lead">
      Порядок настройки: контекст агента, чат-бот, ЮKassa. Шаг можно пропустить.
      Без ЮKassa нельзя выставить счёт. Без бота нет диалогов. Без каталога агент не подставляет цены.
    </p>
    <nav aria-label="Шаги онбординга">
      <ul :class="$style.list">
        <li v-for="step in steps" :key="step.id" :class="$style.step">
          <span
            v-if="!step.later && stepDone(step.id) !== undefined"
            :class="stepDone(step.id) ? $style.done : $style.todo"
            aria-hidden="true"
          >
            {{ stepDone(step.id) ? '✓' : '○' }}
          </span>
          <NuxtLink :to="step.to" :class="$style.link">
            {{ step.label }}
          </NuxtLink>
          <span v-if="step.later" :class="$style.later">Будет в дальнейшем</span>
          <span v-else-if="isPending" :class="$style.status">Загрузка…</span>
          <span v-else-if="isError" :class="$style.status">Не удалось загрузить</span>
          <span v-else-if="stepDone(step.id) !== undefined" :class="$style.status">
            {{ stepDone(step.id) ? 'Готово' : 'Не сделано' }}
          </span>
        </li>
      </ul>
    </nav>
  </section>
</template>

<style module>
.title {
  margin: 0 0 8px;
  font-size: 28px;
  color: var(--app-text);
}

.lead {
  margin: 0 0 20px;
  color: var(--app-text-muted);
}

.list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.step {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 14px 16px;
  background: var(--app-bg);
  border: 1px solid rgb(10 37 64 / 10%);
  border-radius: 10px;
}

.link {
  color: var(--app-link);
  text-underline-offset: 2px;
}

.link:hover {
  text-decoration: underline;
}

.done {
  color: #009973;
}

.todo {
  color: var(--app-text-muted);
}

.later,
.status {
  margin-left: auto;
  font-size: 14px;
}

.later {
  color: #ff9500;
}

.status {
  color: var(--app-text-muted);
}
</style>
