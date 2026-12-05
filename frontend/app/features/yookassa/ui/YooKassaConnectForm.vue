<script setup lang="ts">
import type { ShopMode, VerifyYooKassaResponse, YooKassaView } from '~/shared/api/yookassa'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { ApiError } from '~/shared/api/client'
import {
  YOOKASSA_INSTRUCTION_URL,
  YOOKASSA_QUERY_KEY,
  fetchYooKassa,
  saveYooKassa,
  verifyYooKassa,
  verifyYooKassaRequestSchema,
} from '~/shared/api/yookassa'

const queryClient = useQueryClient()
const shopId = ref('')
const secretKey = ref('')
const mode = ref<ShopMode>('test')
const verified = ref<VerifyYooKassaResponse | null>(null)
const pending = ref(false)
const formError = ref('')
const showInstructionLink = ref(false)

const { data, isPending, isError } = useQuery({
  queryKey: YOOKASSA_QUERY_KEY,
  queryFn: fetchYooKassa,
})

const modeLabel = computed(() => data.value?.mode === 'live' ? 'Боевой магазин' : 'Тестовый магазин')
const verifyDisabled = computed(() => {
  if (pending.value)
    return true
  if (data.value?.status === 'disconnected')
    return secretKey.value.trim().length === 0
  return shopId.value.trim().length === 0 || secretKey.value.trim().length === 0
})
const saveDisabled = computed(() => pending.value || !verified.value)

watch([shopId, secretKey, mode], () => {
  verified.value = null
})

function publish(view: YooKassaView) {
  queryClient.setQueryData(YOOKASSA_QUERY_KEY, view)
  void queryClient.invalidateQueries({ queryKey: ['onboarding-status'] })
}

function requestBody() {
  if (data.value?.status === 'disconnected' && data.value.shopId && data.value.mode) {
    return {
      shopId: data.value.shopId,
      secretKey: secretKey.value,
      mode: data.value.mode,
    }
  }
  return {
    shopId: shopId.value,
    secretKey: secretKey.value,
    mode: mode.value,
  }
}

function fail(error: unknown) {
  formError.value = error instanceof ApiError
    ? error.message
    : 'Не удалось выполнить запрос'
  showInstructionLink.value = error instanceof ApiError
    && (error.code === 'invalid_key' || error.code === 'mode_mismatch' || error.code === 'shop_disabled')
}

async function onVerify() {
  formError.value = ''
  showInstructionLink.value = false
  const parsed = verifyYooKassaRequestSchema.safeParse(requestBody())
  if (!parsed.success) {
    formError.value = parsed.error.issues[0]?.message ?? 'Укажите shopId магазина'
    return
  }
  pending.value = true
  try {
    verified.value = await verifyYooKassa(parsed.data)
    if (data.value?.status === 'disconnected' || data.value?.status === 'connected')
      publish(await fetchYooKassa())
  }
  catch (error) {
    verified.value = null
    fail(error)
  }
  finally {
    pending.value = false
  }
}

async function onSave() {
  formError.value = ''
  showInstructionLink.value = false
  const parsed = verifyYooKassaRequestSchema.safeParse(requestBody())
  if (!parsed.success) {
    formError.value = parsed.error.issues[0]?.message ?? 'Укажите секретный ключ'
    return
  }
  pending.value = true
  try {
    const view = await saveYooKassa(parsed.data)
    secretKey.value = ''
    verified.value = null
    publish(view)
  }
  catch (error) {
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
        ЮKassa подключена
      </p>
      <p :class="$style.lead">
        {{ data.shopName }} (shopId {{ data.shopId }}, {{ modeLabel }})
      </p>
      <p :class="$style.lead">
        Ключ: {{ data.secretKeyMask }}. Полный ключ не показывается.
      </p>
      <p v-if="data.receiptsEnabled" :class="$style.note">
        Магазин отправляет чеки через ЮKassa. В счетах будут обязательны контакт покупателя и ставки НДС.
      </p>
      <p :class="$style.note">
        Подключение не меняет настройки магазина в ЮKassa, в том числе HTTP-уведомления.
      </p>
    </template>

    <template v-else>
      <p v-if="data?.status === 'disconnected'" :class="$style.note">
        Выставление счетов заблокировано. Введите новый ключ того же магазина
        {{ data.shopName }} (shopId {{ data.shopId }}, {{ modeLabel }}).
      </p>

      <section id="instruction" :class="$style.block">
        <h2 :class="$style.subtitle">
          Где взять shopId и секретный ключ
        </h2>
        <ol :class="$style.steps">
          <li>Откройте личный кабинет ЮKassa.</li>
          <li>
            Перейдите в раздел
            <a :href="YOOKASSA_INSTRUCTION_URL" target="_blank" rel="noopener noreferrer">Ключи API</a>.
          </li>
          <li>Скопируйте shopId магазина.</li>
          <li>Выпустите секретный ключ и скопируйте его. Ключ показывается один раз.</li>
          <li>Выберите тестовый или боевой магазин, вставьте данные и нажмите «Проверить».</li>
        </ol>
        <p :class="$style.note">
          Подключение не меняет настройки магазина в ЮKassa, в том числе HTTP-уведомления. Другие интеграции продолжают работать.
        </p>
      </section>

      <p v-if="formError" :class="$style.error" role="alert">
        {{ formError }}
        <a v-if="showInstructionLink" href="#instruction">инструкция</a>
      </p>

      <form :class="$style.block" @submit.prevent="onVerify">
        <fieldset v-if="data?.status !== 'disconnected'" :class="$style.modes">
          <legend :class="$style.legend">
            Режим магазина
          </legend>
          <label :class="$style.choice">
            <input v-model="mode" type="radio" name="shopMode" value="test">
            Тестовый магазин
          </label>
          <label :class="$style.choice">
            <input v-model="mode" type="radio" name="shopMode" value="live">
            Боевой магазин
          </label>
        </fieldset>
        <label v-if="data?.status !== 'disconnected'" :class="$style.field">
          shopId
          <input
            v-model="shopId"
            :class="$style.input"
            name="shopId"
            inputmode="numeric"
            autocomplete="off"
            spellcheck="false"
          >
        </label>
        <label :class="$style.field">
          Секретный ключ
          <input
            v-model="secretKey"
            :class="$style.input"
            name="secretKey"
            type="password"
            autocomplete="off"
            spellcheck="false"
          >
        </label>
        <UButton type="submit" :disabled="verifyDisabled">
          Проверить
        </UButton>
      </form>

      <form v-if="verified" :class="$style.block" @submit.prevent="onSave">
        <p :class="$style.ok" role="status">
          {{ verified.shopName }}
        </p>
        <p v-if="verified.receiptsNotice" :class="$style.note">
          {{ verified.receiptsNotice }}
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

.subtitle,
.legend {
  margin: 0 0 8px;
  font-size: 18px;
  color: var(--app-text);
}

.legend {
  font-size: 14px;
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

.modes {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0;
  margin: 0 0 16px;
  border: 0;
}

.choice {
  display: flex;
  gap: 8px;
  align-items: center;
  color: var(--app-text);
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
