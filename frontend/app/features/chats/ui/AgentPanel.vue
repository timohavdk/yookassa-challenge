<script setup lang="ts">
import type { AgentSessionView, InvoiceDraftView, InvoiceLineView } from '~/shared/api/invoices'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { ApiError } from '~/shared/api/client'
import { fetchDialog, sendDialogMessage } from '~/shared/api/dialogs'
import {
  addAgentContext,
  confirmInvoice,
  confirmRefund,
  invoiceDraftViewSchema,
  openAgentSession,
  PAYMENT_RECEIVED_TEMPLATE,
  postAgentMessage,
  REFUND_NOTICE_TEMPLATE,
  sendPaymentReceived,
  sendRefundNotice,
  setAgentMode,
  STALE_DRAFT_TEXT,
  syncInvoice,
  updateInvoiceDraft,
  YOOKASSA_CONNECT_PATH,
} from '~/shared/api/invoices'
import { dialogKey, storeInvoices } from '../model/dialog-cache'
import { formatAmount, formatCheckedAt, INVOICE_STATUS_LABELS } from '../model/format'

const props = defineProps<{
  dialogId: string
  selectedMessageIds: string[]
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
const reason = ref('')
const paidTemplate = ref(PAYMENT_RECEIVED_TEMPLATE)
const refundTemplate = ref(REFUND_NOTICE_TEMPLATE)
const discount = ref('0.00')
const description = ref('')
const receiptContact = ref('')
const lines = ref<InvoiceLineView[]>([])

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
  reason.value = next.refund?.reason ?? ''
  applyDraft(next.draft)
}

function applyDraft(draft: InvoiceDraftView | null) {
  if (!draft)
    return
  discount.value = draft.discount
  description.value = draft.description
  receiptContact.value = draft.receiptContact
  lines.value = draft.lines.map(line => ({ ...line }))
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

function draftBody() {
  return {
    lines: lines.value,
    discount: discount.value,
    description: description.value,
    receiptContact: receiptContact.value,
  }
}

async function withBusy(action: () => Promise<void>) {
  busy.value = true
  actionError.value = ''
  try {
    await action()
  }
  catch (error) {
    if (error instanceof ApiError && error.code === 'payment_failed') {
      const parsed = invoiceDraftViewSchema.safeParse(error.details.draft)
      if (parsed.success && session.value) {
        session.value = { ...session.value, draft: parsed.data }
        applyDraft(parsed.data)
      }
    }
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
  })
}

async function choose(mode: 'new' | 'replace') {
  await withBusy(async () => {
    applySession(await setAgentMode(props.dialogId, mode))
  })
}

async function saveDraft() {
  const draft = session.value?.draft
  if (!draft)
    return
  await withBusy(async () => {
    const updated = await updateInvoiceDraft(draft.id, draftBody())
    if (session.value) {
      session.value = {
        ...session.value,
        draft: { ...updated, discountHint: session.value.discountHint },
      }
    }
    applyDraft(updated)
  })
}

async function sendDraft() {
  const draft = session.value?.draft
  if (!draft)
    return
  await withBusy(async () => {
    const updated = await updateInvoiceDraft(draft.id, draftBody())
    const confirmed = await confirmInvoice(updated.id)
    actionError.value = confirmed.alreadyConfirmed
      ? 'Счёт уже создан, повторный платёж не создаётся'
      : confirmed.deliveryFailure
        ? 'Клиент не получил сообщение. Передайте ссылку на оплату другим способом.'
        : ''
    if (session.value) {
      const others = session.value.invoices.filter(invoice => invoice.id !== confirmed.invoice.id)
      session.value = {
        ...session.value,
        draft: null,
        invoices: [...others, confirmed.invoice],
      }
    }
    storeInvoices(queryClient, [confirmed.invoice])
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

async function approveRefund() {
  const refund = session.value?.refund
  if (!refund)
    return
  await withBusy(async () => {
    const confirmed = await confirmRefund(refund.id, reason.value)
    if (session.value) {
      session.value = {
        ...session.value,
        refund: confirmed.refund,
        invoices: session.value.invoices.map(item => item.id === confirmed.invoice.id
          ? confirmed.invoice
          : item),
      }
    }
    storeInvoices(queryClient, [confirmed.invoice])
  })
}

async function useContext() {
  await withBusy(async () => {
    applySession(await addAgentContext(props.dialogId, props.selectedMessageIds))
  })
}

function addManualLine() {
  lines.value.push({
    catalogItemId: null,
    name: '',
    description: '',
    type: 'service',
    quantity: '1',
    price: '',
    vatRate: 'none',
    manual: true,
    amount: '0.00',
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
          <a v-if="invoice.confirmationUrl && invoice.deliveryFailure" :href="invoice.confirmationUrl">Ссылка на оплату</a>
          <p v-if="invoice.doublePaid" role="alert">
            Клиент оплатил заменённый счёт
          </p>
          <button v-if="invoice.status === 'canceled'" type="button" @click="tellAgent('Выставить счёт')">
            Выставить счёт повторно
          </button>
          <button v-if="invoice.doublePaid" type="button" @click="tellAgent('Оформи возврат')">
            Оформить возврат
          </button>
          <button type="button" :disabled="busy" @click="refreshInvoice(invoice.id)">
            Обновить
          </button>
        </li>
      </ul>

      <ol aria-label="Сообщения агента" :class="$style.messages">
        <li v-for="message in session.messages" :key="message.id">
          {{ message.text }}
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

      <div v-if="session.pendingChoice" :class="$style.actions">
        <UButton type="button" :disabled="busy" @click="choose('new')">
          Выставить новый
        </UButton>
        <UButton type="button" color="neutral" variant="outline" :disabled="busy" @click="choose('replace')">
          Заменить
        </UButton>
      </div>

      <form v-if="session.clientQuestion" :class="$style.block" @submit.prevent="sendQuestion">
        <label :class="$style.label">
          Вопрос клиенту
          <textarea v-model="question" aria-label="Вопрос клиенту" :class="$style.field" />
        </label>
        <UButton type="submit" :disabled="busy">
          Отправить клиенту
        </UButton>
      </form>

      <form v-if="session.draft" :class="$style.draft" @submit.prevent="saveDraft">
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
          <li v-for="(line, index) in lines" :key="`${line.catalogItemId ?? 'manual'}-${index}`" :class="line.manual && $style.manual">
            <input v-model="line.name" :aria-label="`Название позиции ${index + 1}`" :readonly="!line.manual" :class="$style.field">
            <span v-if="line.manual">Цена введена вручную</span>
            <input v-model="line.quantity" inputmode="decimal" :aria-label="`Количество: ${line.name || index + 1}`" :class="$style.field">
            <input v-model="line.price" inputmode="decimal" :aria-label="`Цена: ${line.name || index + 1}`" :class="$style.field">
            <span>{{ line.description }}</span>
          </li>
        </ul>
        <label :class="$style.label">
          Скидка, ₽
          <input v-model="discount" aria-label="Скидка" inputmode="decimal" :class="$style.field">
        </label>
        <label :class="$style.label">
          Описание платежа
          <textarea v-model="description" aria-label="Описание платежа" maxlength="128" :class="$style.field" />
        </label>
        <label v-if="session.draft.receiptRequired" :class="$style.label">
          Контакт для чека
          <input v-model="receiptContact" aria-label="Контакт для чека" :class="$style.field">
        </label>
        <p>Итого {{ formatAmount(session.draft.amount) }}</p>
        <div :class="$style.actions">
          <UButton type="submit" color="neutral" variant="outline" :disabled="busy">
            Пересчитать
          </UButton>
          <button type="button" :disabled="busy" @click="addManualLine">
            Добавить позицию вручную
          </button>
          <UButton type="button" :disabled="busy" @click="sendDraft">
            Подтвердить и отправить
          </UButton>
        </div>
      </form>

      <form v-if="session.refund && session.refund.status !== 'confirmed'" :class="$style.block" @submit.prevent="approveRefund">
        <p>Возврат {{ formatAmount(session.refund.amount) }}</p>
        <label :class="$style.label">
          Причина возврата
          <textarea v-model="reason" aria-label="Причина возврата" :class="$style.field" />
        </label>
        <UButton type="submit" :disabled="busy">
          Подтвердить возврат
        </UButton>
      </form>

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
        <UButton type="button" :disabled="busy" @click="tellAgent('Выставить счёт')">
          Выставить счёт
        </UButton>
        <button type="button" :disabled="busy || selectedMessageIds.length === 0" @click="useContext">
          Добавить в контекст
        </button>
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
