<script setup lang="ts">
import type { AgentSessionView } from '~/shared/api/invoices'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { ApiError } from '~/shared/api/client'
import { fetchDialog, sendDialogMessage } from '~/shared/api/dialogs'
import {
  openAgentSession,
  PAYMENT_RECEIVED_TEMPLATE,
  postAgentMessage,
  REFUND_NOTICE_TEMPLATE,
  sendPaymentReceived,
  sendRefundNotice,
  STALE_DRAFT_TEXT,
  syncInvoice,
  YOOKASSA_CONNECT_PATH,
} from '~/shared/api/invoices'
import { dialogKey, storeInvoices } from '../model/dialog-cache'
import { formatAmount, formatCheckedAt, INVOICE_STATUS_LABELS } from '../model/format'

const props = defineProps<{
  dialogId: string
}>()

const emit = defineEmits<{
  close: []
}>()

const queryClient = useQueryClient()
const session = ref<AgentSessionView | null>(null)
const loadError = ref<ApiError | null>(null)
const actionError = ref('')
const loading = ref(true)
const busy = ref(false)
const text = ref('')
const question = ref('')
const paidTemplate = ref(PAYMENT_RECEIVED_TEMPLATE)
const refundTemplate = ref(REFUND_NOTICE_TEMPLATE)

const dialog = useQuery({
  queryKey: computed(() => dialogKey(props.dialogId)),
  queryFn: () => fetchDialog(props.dialogId),
})

watch(() => dialog.data.value?.invoices, (invoices) => {
  const draft = session.value?.draft
  if (!draft || !invoices)
    return
  if (invoices.some(invoice => invoice.id === draft.id && invoice.stale))
    draft.stale = true
})

const yookassaRequired = computed(() => loadError.value?.code === 'yookassa_required')
const connectPath = computed(() => loadError.value?.connectPath || YOOKASSA_CONNECT_PATH)
const paidInvoice = computed(() => session.value?.invoices.find(invoice => invoice.status === 'paid' || invoice.status === 'partially_refunded' || invoice.doublePaid))
const refundedInvoice = computed(() => session.value?.invoices.find(invoice => invoice.status === 'refunded' || invoice.status === 'partially_refunded'))

function applySession(next: AgentSessionView) {
  session.value = next
  question.value = next.clientQuestion ?? ''
}

async function load() {
  loading.value = true
  loadError.value = null
  actionError.value = ''
  try {
    applySession(await openAgentSession(props.dialogId))
  }
  catch (error) {
    loadError.value = error instanceof ApiError
      ? error
      : new ApiError(0, { code: 'network', message: 'Нет связи с сервером' })
  }
  finally {
    loading.value = false
  }
}

watch(() => props.dialogId, () => {
  session.value = null
  void load()
}, { immediate: true })

async function withBusy(action: () => Promise<void>) {
  busy.value = true
  actionError.value = ''
  try {
    await action()
  }
  catch (error) {
    actionError.value = error instanceof ApiError
      ? error.message
      : 'Не удалось выполнить действие'
  }
  finally {
    busy.value = false
  }
}

async function tellAgent(message = text.value) {
  const value = message.trim()
  if (!value)
    return
  await withBusy(async () => {
    applySession(await postAgentMessage(props.dialogId, value))
    text.value = ''
    await queryClient.invalidateQueries({
      queryKey: dialogKey(props.dialogId),
    })
  })
}

async function sendQuestion() {
  const value = question.value.trim()
  if (!value)
    return
  await withBusy(async () => {
    await sendDialogMessage(props.dialogId, { text: value })
    await queryClient.invalidateQueries({
      queryKey: dialogKey(props.dialogId),
    })
  })
}

async function refreshInvoice(invoiceId: string) {
  await withBusy(async () => {
    const invoice = await syncInvoice(invoiceId)
    storeInvoices(queryClient, [invoice])
    if (!session.value)
      return
    session.value = {
      ...session.value,
      invoices: session.value.invoices.map(item => item.id === invoice.id
        ? invoice
        : item),
    }
  })
}

async function sendPaid() {
  await withBusy(async () => {
    await sendPaymentReceived(props.dialogId, paidTemplate.value)
    await queryClient.invalidateQueries({
      queryKey: dialogKey(props.dialogId),
    })
  })
}

async function sendRefunded() {
  await withBusy(async () => {
    await sendRefundNotice(props.dialogId, refundTemplate.value)
    await queryClient.invalidateQueries({
      queryKey: dialogKey(props.dialogId),
    })
  })
}
</script>

<template>
  <section aria-label="Панель агента" :class="$style.panel">
    <header :class="$style.header">
      <h2 :class="$style.title">
        Агент
      </h2>
      <UButton type="button" color="neutral" variant="outline" @click="emit('close')">
        Закрыть
      </UButton>
    </header>

    <p v-if="loading" :class="$style.note">
      Загрузка…
    </p>
    <div v-else-if="yookassaRequired" :class="$style.block">
      <p role="alert" :class="$style.error">
        {{ loadError?.message }}
      </p>
      <UButton :to="connectPath">
        Подключить ЮKassa
      </UButton>
    </div>
    <p v-else-if="loadError" role="alert" :class="$style.error">
      {{ loadError.message }}
    </p>

    <template v-else-if="session">
      <p v-for="notice in session.notices" :key="notice" :class="$style.note">
        {{ notice }}
      </p>
      <p v-if="actionError" role="alert" :class="$style.error">
        {{ actionError }}
      </p>

      <ul aria-label="Счета в панели агента" :class="$style.list">
        <li v-for="invoice in session.invoices" :key="invoice.id" :class="$style.invoice">
          <span>{{ invoice.description }}</span>
          <span>{{ formatAmount(invoice.amount) }}</span>
          <span>{{ INVOICE_STATUS_LABELS[invoice.status] }}</span>
          <span v-if="invoice.checkedAt">проверено {{ formatCheckedAt(invoice.checkedAt) }}</span>
          <span v-if="invoice.status === 'pending' && invoice.expiresAt">до {{ formatCheckedAt(invoice.expiresAt) }}</span>
          <a v-if="invoice.confirmationUrl" :href="invoice.confirmationUrl">Ссылка на оплату</a>
          <p v-if="invoice.doublePaid" role="alert">
            Клиент оплатил заменённый счёт
          </p>
          <button v-if="invoice.status === 'canceled'" type="button" @click="tellAgent('Выставить счёт')">
            Выставить счёт повторно
          </button>
          <button v-if="invoice.doublePaid" type="button" @click="tellAgent('Проверь возврат')">
            Проверить возврат
          </button>
          <button type="button" :disabled="busy" @click="refreshInvoice(invoice.id)">
            Обновить
          </button>
        </li>
      </ul>

      <ol aria-label="Переписка с агентом" :class="$style.messages">
        <li
          v-for="message in session.messages"
          :key="message.id"
          :class="[$style.bubble, message.role === 'agent' ? $style.agent : $style.mine]"
        >
          <span :class="$style.who">{{ message.role === 'agent' ? 'Агент' : 'Вы' }}</span>
          <span :class="$style['bubble-text']">{{ message.text }}</span>
        </li>
      </ol>

      <ul v-if="session.matches.length" aria-label="Найденные позиции" :class="$style.list">
        <li v-for="match in session.matches" :key="match.id">
          {{ match.name }} — {{ formatAmount(match.price) }}. {{ match.description }}
        </li>
      </ul>

      <p v-if="session.discountHint" :class="$style.note">
        {{ session.discountHint }}
      </p>

      <form v-if="session.clientQuestion" :class="$style.block" @submit.prevent="sendQuestion">
        <label :class="$style.label">
          Вопрос клиенту
          <textarea v-model="question" aria-label="Вопрос клиенту" :class="$style.field" />
        </label>
        <UButton type="submit" :disabled="busy">
          Отправить клиенту
        </UButton>
      </form>

      <section v-if="session.draft" aria-label="Черновик счёта" :class="$style.draft">
        <p v-if="session.draft.stale" role="status" :class="$style.warn">
          {{ STALE_DRAFT_TEXT }}
        </p>
        <button v-if="session.draft.stale" type="button" :disabled="busy" @click="tellAgent('Пересобери счёт')">
          Пересобрать
        </button>
        <p v-if="session.draft.paymentError" role="alert" :class="$style.error">
          {{ session.draft.paymentError }}
        </p>
        <p :class="$style.note">
          {{ session.draft.linkTtlNotice }}
        </p>
        <ul :class="$style.list">
          <li v-for="(line, index) in session.draft.lines" :key="`${line.catalogItemId ?? 'manual'}-${index}`" :class="line.manual && $style.manual">
            <span>{{ line.name }}</span>
            <span v-if="line.manual">Цена введена вручную</span>
            <span>{{ line.quantity }} × {{ formatAmount(line.price) }}</span>
            <span>{{ line.description }}</span>
          </li>
        </ul>
        <p v-if="session.draft.discount !== '0.00'">
          Скидка {{ formatAmount(session.draft.discount) }}
        </p>
        <p>{{ session.draft.description }}</p>
        <p>Итого {{ formatAmount(session.draft.amount) }}</p>
      </section>

      <form v-if="paidInvoice" :class="$style.block" @submit.prevent="sendPaid">
        <label :class="$style.label">
          Текст «Оплата получена»
          <textarea v-model="paidTemplate" aria-label="Текст «Оплата получена»" :class="$style.field" />
        </label>
        <UButton type="submit" color="neutral" variant="outline" :disabled="busy">
          Отправить «Оплата получена»
        </UButton>
      </form>

      <form v-if="refundedInvoice" :class="$style.block" @submit.prevent="sendRefunded">
        <label :class="$style.label">
          Текст уведомления о возврате
          <textarea v-model="refundTemplate" aria-label="Текст уведомления о возврате" :class="$style.field" />
        </label>
        <UButton type="submit" color="neutral" variant="outline" :disabled="busy">
          Отправить уведомление о возврате
        </UButton>
      </form>

      <div :class="$style.composer">
        <UButton type="button" color="neutral" variant="outline" :disabled="busy" @click="tellAgent('Собери счёт')">
          Собрать счёт
        </UButton>
        <UButton type="button" :disabled="busy" @click="tellAgent('Выставить счёт')">
          Выставить счёт
        </UButton>
        <label :class="$style.label">
          Сообщение агенту
          <textarea v-model="text" aria-label="Сообщение агенту" :class="$style.field" @keydown.enter.exact.prevent="tellAgent()" />
        </label>
        <UButton type="button" :disabled="busy" @click="tellAgent()">
          Спросить
        </UButton>
      </div>
    </template>
  </section>
</template>

<style module>
.panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  min-height: 0;
  padding: 12px;
  overflow-y: auto;
  background: var(--app-bg);
  border: 1px solid rgb(10 37 64 / 10%);
  border-radius: 10px;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.title {
  margin: 0;
  font-size: 18px;
  color: var(--app-text);
}

.note {
  margin: 0;
  font-size: 14px;
  color: var(--app-text-muted);
}

.error {
  margin: 0;
  color: var(--app-error);
}

.warn {
  margin: 0;
  color: #ff9500;
}

.block,
.draft,
.composer {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.list,
.messages {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.bubble {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-width: 85%;
  padding: 8px 10px;
  border-radius: 10px;
}

.agent {
  align-self: flex-start;
  background: var(--app-bg-muted);
  border: 1px solid rgb(10 37 64 / 10%);
}

.mine {
  align-self: flex-end;
  background: #eff6ff;
}

.who {
  font-size: 12px;
  font-weight: 600;
  color: var(--app-text-muted);
}

.bubble-text {
  color: var(--app-text);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.invoice {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 14px;
  color: var(--app-text);
}

.manual {
  padding: 8px;
  background: #f7fafc;
  border: 1px solid #ff9500;
  border-radius: 8px;
}

.label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 14px;
  color: var(--app-text);
}

.field {
  width: 100%;
  padding: 8px;
  color: var(--app-text);
  background: var(--app-bg);
  border: 1px solid #7bb2ea;
  border-radius: 8px;
}
</style>
