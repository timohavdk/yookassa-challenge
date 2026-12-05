<script setup lang="ts">
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useDocumentVisibility } from '@vueuse/core'
import { ApiError } from '~/shared/api/client'
import {
  DELIVERY_FAILURE_MESSAGES,
  DIALOG_NOT_FOUND_MESSAGE,
  fetchDialog,
  markDialogRead,
} from '~/shared/api/dialogs'
import { syncDialogInvoices, syncInvoice } from '~/shared/api/invoices'
import { dialogKey, storeInvoices, storeSummary } from '../model/dialog-cache'
import {
  clientTitle,
  deliveryLabel,
  formatAmount,
  formatCheckedAt,
  formatMessageTime,
  INVOICE_STATUS_LABELS,
  invoiceTone,
  mediaPlaceholder,
} from '../model/format'
import ReplyForm from './ReplyForm.vue'

const props = defineProps<{
  dialogId: string
  canReply: boolean
  agentOpen?: boolean
  selectedMessageIds?: string[]
}>()

const emit = defineEmits<{
  openAgent: []
  toggleMessage: [id: string]
}>()

const queryClient = useQueryClient()
const visibility = useDocumentVisibility()
const messagesList = useTemplateRef<HTMLElement>('messagesList')
let reading = false

const { data, isPending, error } = useQuery({
  queryKey: computed(() => dialogKey(props.dialogId)),
  queryFn: () => fetchDialog(props.dialogId),
})

const notFound = computed(() => error.value instanceof ApiError && error.value.status === 404)

async function markRead() {
  if (reading || visibility.value !== 'visible' || !data.value?.dialog.unreadCount)
    return
  reading = true
  try {
    storeSummary(queryClient, await markDialogRead(props.dialogId))
  }
  catch {
    // Счётчик останется и сбросится при следующем открытии диалога.
    return
  }
  finally {
    reading = false
  }
  await markRead()
}

watch([
  () => data.value?.dialog.unreadCount,
  visibility,
], markRead, { immediate: true })

watch(() => props.dialogId, () => {
  void syncDialogInvoices(props.dialogId)
    .then(synced => storeInvoices(queryClient, synced.invoices))
    .catch(() => undefined)
}, { immediate: true })

async function refreshInvoice(invoiceId: string) {
  try {
    storeInvoices(queryClient, [await syncInvoice(invoiceId)])
  }
  catch {
    // Статус останется с прошлой проверки.
  }
}

watch(() => data.value?.messages.length, async () => {
  await nextTick()
  if (messagesList.value)
    messagesList.value.scrollTop = messagesList.value.scrollHeight
}, { immediate: true })
</script>

<template>
  <section aria-label="Открытый диалог" :class="$style.panel">
    <p v-if="isPending" :class="$style.state">
      Загрузка…
    </p>
    <p v-else-if="notFound" :class="[$style.state, $style.error]" role="alert">
      {{ DIALOG_NOT_FOUND_MESSAGE }}
    </p>
    <p v-else-if="!data" :class="[$style.state, $style.error]" role="alert">
      Не удалось загрузить диалог
    </p>
    <template v-else>
      <header :class="$style.header">
        <div :class="$style.client">
          <h2 :class="$style.name">
            {{ clientTitle(data.dialog) }}
          </h2>
          <a
            v-if="data.dialog.clientUsername"
            :class="$style.username"
            :href="`https://t.me/${data.dialog.clientUsername}`"
            target="_blank"
            rel="noopener noreferrer"
          >@{{ data.dialog.clientUsername }}</a>
        </div>
        <UButton type="button" color="neutral" variant="outline" :aria-pressed="agentOpen" @click="emit('openAgent')">
          AI
        </UButton>
      </header>

      <section aria-label="Счета клиента" :class="$style.invoices">
        <h3 :class="$style.subtitle">
          Счета
        </h3>
        <p v-if="data.invoices.length === 0" :class="$style.note">
          Счетов пока нет
        </p>
        <ul v-else :class="$style['invoice-list']">
          <li v-for="invoice in data.invoices" :key="invoice.id" :class="$style.invoice">
            <span>{{ invoice.description }}</span>
            <span>{{ formatAmount(invoice.amount) }}</span>
            <span :class="$style[invoiceTone(invoice.status)]">{{ INVOICE_STATUS_LABELS[invoice.status] }}</span>
            <span v-if="invoice.checkedAt">проверено {{ formatCheckedAt(invoice.checkedAt) }}</span>
            <span v-if="invoice.status === 'pending' && invoice.expiresAt">до {{ formatCheckedAt(invoice.expiresAt) }}</span>
            <a v-if="invoice.confirmationUrl && invoice.deliveryFailure" :href="invoice.confirmationUrl">Ссылка на оплату</a>
            <span v-if="invoice.doublePaid" role="alert">Клиент оплатил заменённый счёт</span>
            <button v-if="invoice.doublePaid" type="button" @click="emit('openAgent')">
              Проверить возврат
            </button>
            <button type="button" @click="refreshInvoice(invoice.id)">
              Обновить
            </button>
          </li>
        </ul>
      </section>

      <ol ref="messagesList" aria-label="Сообщения" :class="$style.messages">
        <li
          v-for="message in data.messages"
          :key="message.id"
          :class="[$style.message, message.direction === 'out' ? $style.out : $style.in]"
        >
          <input
            v-if="agentOpen"
            type="checkbox"
            :aria-label="`В контекст агента: ${message.text || message.id}`"
            :checked="selectedMessageIds?.includes(message.id)"
            @change="emit('toggleMessage', message.id)"
          >
          <span v-if="message.media" :class="$style.media">{{ mediaPlaceholder(message) }}</span>
          <span v-if="message.text" :class="$style.text">{{ message.text }}</span>
          <span :class="$style.meta">
            {{ formatMessageTime(message.createdAt) }}
            <span v-if="deliveryLabel(message.status)" :class="message.status === 'failed' && $style.failed">
              · {{ deliveryLabel(message.status) }}
            </span>
          </span>
          <span v-if="message.failure" :class="$style.failed">{{ DELIVERY_FAILURE_MESSAGES[message.failure] }}</span>
        </li>
      </ol>

      <ReplyForm :dialog-id="dialogId" :disabled="!canReply" />
    </template>
  </section>
</template>

<style module>
.panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--app-bg);
  border: 1px solid rgb(10 37 64 / 10%);
  border-radius: 10px;
}

.header {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid rgb(10 37 64 / 10%);
}

.client {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.name {
  margin: 0;
  font-size: 18px;
  color: var(--app-text);
}

.username {
  font-size: 14px;
  color: var(--app-link);
}

.invoices {
  padding: 10px 16px;
  background: var(--app-bg-muted);
  border-bottom: 1px solid rgb(10 37 64 / 10%);
}

.subtitle {
  margin: 0 0 6px;
  font-size: 14px;
  color: var(--app-text);
}

.invoice-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.invoice {
  display: flex;
  gap: 12px;
  font-size: 14px;
  color: var(--app-text);
}

.ok {
  color: var(--app-success);
}

.wait {
  color: #ff9500;
}

.off {
  color: var(--app-text-muted);
}

.messages {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  margin: 0;
  overflow-y: auto;
  list-style: none;
}

.message {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 75%;
  padding: 8px 12px;
  color: var(--app-text);
  border-radius: 10px;
}

.in {
  align-self: flex-start;
  background: var(--app-bg-muted);
  border: 1px solid rgb(10 37 64 / 10%);
}

.out {
  align-self: flex-end;
  background: #eff6ff;
}

.media {
  font-style: italic;
  color: var(--app-text-muted);
}

.text {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.meta {
  font-size: 12px;
  color: var(--app-text-muted);
}

.failed {
  font-size: 12px;
  color: var(--app-error);
}

.note {
  margin: 0;
  font-size: 14px;
  color: var(--app-text-muted);
}

.state {
  margin: 16px;
  color: var(--app-text-muted);
}

.error {
  color: var(--app-error);
}
</style>
