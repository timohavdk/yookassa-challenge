<script setup lang="ts">
import type { VerifyYooKassaResponse, YooKassaView } from '~/shared/api/yookassa'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { ApiError } from '~/shared/api/client'
import {
  fetchYooKassa,
  saveYooKassa,
  verifyYooKassa,
  verifyYooKassaRequestSchema,
  YOOKASSA_CONNECTED_MESSAGE,
  YOOKASSA_INSTRUCTION_URL,
  YOOKASSA_QUERY_KEY,
} from '~/shared/api/yookassa'

const queryClient = useQueryClient()
const mcpToken = ref('')
const verified = ref<VerifyYooKassaResponse | null>(null)
const pending = ref(false)
const formError = ref('')
const showInstructionLink = ref(false)

const { data, isPending, isError } = useQuery({
  queryKey: YOOKASSA_QUERY_KEY,
  queryFn: fetchYooKassa,
})

const verifyDisabled = computed(() => pending.value || mcpToken.value.trim().length === 0)
const saveDisabled = computed(() => pending.value || !verified.value)

watch(mcpToken, () => {
  verified.value = null
})

function publish(view: YooKassaView) {
  queryClient.setQueryData(YOOKASSA_QUERY_KEY, view)
  void queryClient.invalidateQueries({
    queryKey: ['onboarding-status'],
  })
}

function fail(error: unknown) {
  formError.value = error instanceof ApiError
    ? error.message
    : 'Не удалось выполнить запрос'
  showInstructionLink.value = error instanceof ApiError
    && (error.code === 'invalid_token' || error.code === 'mcp_tools_missing')
}

async function submit(action: 'verify' | 'save') {
  formError.value = ''
  showInstructionLink.value = false
  const parsed = verifyYooKassaRequestSchema.safeParse({ mcpToken: mcpToken.value })
  if (!parsed.success) {
    formError.value = parsed.error.issues[0]?.message ?? 'Укажите токен MCP'
    return
  }
  pending.value = true
  try {
    if (action === 'verify') {
      verified.value = await verifyYooKassa(parsed.data)
      if (data.value?.status === 'disconnected' || data.value?.status === 'connected')
        publish(await fetchYooKassa())
      return
    }
    const view = await saveYooKassa(parsed.data)
    mcpToken.value = ''
    verified.value = null
    publish(view)
  }
  catch (error) {
    if (action === 'verify')
      verified.value = null
    fail(error)
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <section>
    <h1 :class="$style.title">
      Платежи
    </h1>

    <p v-if="isPending" :class="$style.lead">
      Загрузка…
    </p>
    <p v-else-if="isError" :class="$style.error" role="alert">
      Не удалось загрузить ЮKassa
    </p>

    <template v-else-if="data?.status === 'connected'">
      <p :class="$style.ok" role="status">
        {{ YOOKASSA_CONNECTED_MESSAGE }}
      </p>
      <p :class="$style.lead">
        Токен MCP: {{ data.tokenMask }}. Полный токен не показывается.
      </p>
      <p :class="$style.note">
        Подключение не меняет настройки магазина в ЮKassa, в том числе HTTP-уведомления.
      </p>
    </template>

    <template v-else>
      <p v-if="data?.status === 'disconnected'" :class="$style.note">
        Выставление счетов заблокировано. Введите новый токен MCP.
      </p>

      <section id="instruction" :class="$style.block">
        <h2 :class="$style.subtitle">
          Где взять токен MCP
        </h2>
        <ol :class="$style.steps">
          <li>Откройте личный кабинет ЮKassa.</li>
          <li>Перейдите в раздел «Интеграция → Доступы к магазину → Токены для MCP-сервера».</li>
          <li>
            Выпустите токен и сразу скопируйте его. Кабинет показывает токен один раз.
            Инструкция:
            <a :href="YOOKASSA_INSTRUCTION_URL" target="_blank" rel="noopener noreferrer">Быстрый старт MCP</a>.
          </li>
          <li>Вставьте токен и нажмите «Проверить». Система вызовет MCP tools/list.</li>
        </ol>
        <p :class="$style.note">
          Подключение не меняет настройки магазина в ЮKassa, в том числе HTTP-уведомления. Другие интеграции продолжают работать.
          Данные чека через MCP передать нельзя.
        </p>
      </section>

      <p v-if="formError" :class="$style.error" role="alert">
        {{ formError }}
        <a v-if="showInstructionLink" href="#instruction">инструкция</a>
      </p>

      <form :class="$style.block" @submit.prevent="submit('verify')">
        <label :class="$style.field">
          Токен MCP
          <input
            v-model="mcpToken"
            :class="$style.input"
            name="mcpToken"
            type="password"
            autocomplete="off"
            spellcheck="false"
          >
        </label>
        <UButton type="submit" :disabled="verifyDisabled">
          Проверить
        </UButton>
      </form>

      <form v-if="verified" :class="$style.block" @submit.prevent="submit('save')">
        <p :class="$style.ok" role="status">
          Токен принят. Доступны {{ verified.tools.join(', ') }}.
        </p>
        <p :class="$style.lead">
          Маска: {{ verified.tokenMask }}
        </p>
        <UButton type="submit" :disabled="saveDisabled">
          Сохранить
        </UButton>
      </form>
    </template>
  </section>
</template>

<style module>
.title {
  margin: 0 0 8px;
  font-size: 28px;
  color: var(--app-text);
}

.subtitle {
  margin: 0 0 8px;
  font-size: 18px;
  color: var(--app-text);
}

.lead,
.note,
.steps {
  margin: 0 0 16px;
  color: var(--app-text-muted);
}

.steps {
  padding-left: 20px;
}

.block {
  margin-bottom: 24px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
  font-size: 14px;
  color: var(--app-text);
}

.input {
  width: 100%;
  padding: 8px 10px;
  color: var(--app-text);
  background: var(--app-bg);
  border: 1px solid #7bb2ea;
  border-radius: 8px;
}

.input:hover {
  border-color: #bdd9f5;
}

.ok {
  margin: 0 0 12px;
  color: #009973;
}

.error {
  margin: 0 0 12px;
  color: var(--app-error);
}

.error a,
.steps a {
  color: var(--app-link);
}
</style>
