<script setup lang="ts">
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { BOT_QUERY_KEY, fetchBot } from '~/shared/api/bot'
import { fetchDialogs } from '~/shared/api/dialogs'
import { syncInvoices } from '~/shared/api/invoices'
import { DIALOGS_KEY, storeInvoices } from '../model/dialog-cache'
import { useDialogEvents } from '../model/useDialogEvents'
import AgentPanel from './AgentPanel.vue'
import DialogList from './DialogList.vue'
import DialogPanel from './DialogPanel.vue'

const route = useRoute()
const queryClient = useQueryClient()
const openId = computed(() => typeof route.query.dialog === 'string' && route.query.dialog
  ? route.query.dialog
  : null)
const agentOpen = ref(false)
const selectedMessageIds = ref<string[]>([])

watch(openId, () => {
  agentOpen.value = false
  selectedMessageIds.value = []
})

const bot = useQuery({ queryKey: BOT_QUERY_KEY, queryFn: fetchBot })
const dialogs = useQuery({ queryKey: DIALOGS_KEY, queryFn: fetchDialogs })
useDialogEvents()

const loading = computed(() => bot.isPending.value || dialogs.isPending.value)
const failed = computed(() => bot.isError.value || dialogs.isError.value)
const connected = computed(() => bot.data.value?.status === 'connected')
const list = computed(() => dialogs.data.value?.dialogs ?? [])
const botLink = computed(() => bot.data.value?.link ?? '')
const botLinkText = computed(() => bot.data.value?.username
  ? `t.me/${bot.data.value.username}`
  : '')

watch(connected, (value) => {
  if (!value)
    return
  void syncInvoices()
    .then(synced => storeInvoices(queryClient, synced.invoices))
    .catch(() => undefined)
}, { immediate: true })

function toggleMessage(id: string) {
  selectedMessageIds.value = selectedMessageIds.value.includes(id)
    ? selectedMessageIds.value.filter(item => item !== id)
    : [...selectedMessageIds.value, id]
}
</script>

<template>
  <section :class="$style.page">
    <h1 :class="$style.title">
      Чаты
    </h1>

    <p v-if="loading" :class="$style.lead">
      Загрузка…
    </p>
    <p v-else-if="failed" :class="$style.error" role="alert">
      Не удалось загрузить диалоги
    </p>

    <div v-else-if="!connected && list.length === 0" :class="$style.empty">
      <p :class="$style.lead">
        Подключите чат-бота, чтобы клиенты могли вам писать. Диалоги появятся здесь.
      </p>
      <UButton to="/connect/telegram">
        Подключить чат-бота
      </UButton>
    </div>

    <div v-else :class="[$style.workspace, agentOpen && $style['with-agent']]">
      <aside :class="$style.side">
        <p v-if="!connected" :class="$style.warning" role="status">
          Бот отключён, новые сообщения не приходят и ответить нельзя.
          <NuxtLink to="/connect/telegram" :class="$style.link">
            Подключить чат-бота
          </NuxtLink>
        </p>
        <div v-if="list.length === 0" :class="$style.hint">
          <p :class="$style.lead">
            Диалогов пока нет. Диалог начинает клиент: бот не может написать первым.
          </p>
          <p :class="$style.lead">
            Поделитесь ссылкой на бота с клиентами:
            <a :href="botLink" :class="$style.link" target="_blank" rel="noopener noreferrer">{{ botLinkText }}</a>
          </p>
        </div>
        <DialogList v-else :dialogs="list" :open-id="openId" />
      </aside>

      <DialogPanel
        v-if="openId"
        :key="openId"
        :dialog-id="openId"
        :can-reply="connected"
        :agent-open="agentOpen"
        :selected-message-ids="selectedMessageIds"
        @open-agent="agentOpen = true"
        @toggle-message="toggleMessage"
      />
      <AgentPanel
        v-if="openId && agentOpen"
        :dialog-id="openId"
        :selected-message-ids="selectedMessageIds"
        @close="agentOpen = false"
      />
      <div v-else :class="$style.placeholder">
        Выберите диалог слева
      </div>
    </div>
  </section>
</template>

<style module>
.page {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 136px);
  min-height: 480px;
}

.title {
  margin: 0 0 16px;
  font-size: 28px;
  color: var(--app-text);
}

.lead {
  margin: 0 0 12px;
  color: var(--app-text-muted);
}

.empty {
  max-width: 560px;
}

.error {
  color: var(--app-error);
}

.workspace {
  display: grid;
  flex: 1;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 16px;
  min-height: 0;
}

.side {
  overflow-y: auto;
  padding: 8px;
  background: var(--app-bg);
  border: 1px solid rgb(10 37 64 / 10%);
  border-radius: 10px;
}

.hint {
  padding: 8px;
}

.warning {
  padding: 8px;
  margin: 0 0 8px;
  font-size: 14px;
  color: var(--app-text);
  background: var(--app-bg);
  border: 1px solid #ff9500;
  border-radius: 8px;
}

.link {
  color: var(--app-link);
}

.with-agent {
  grid-template-columns: 240px minmax(0, 1fr) minmax(280px, 380px);
}

.placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--app-text-muted);
  background: var(--app-bg);
  border: 1px dashed rgb(10 37 64 / 10%);
  border-radius: 10px;
}

@media (width <= 800px) {
  .page {
    height: auto;
  }

  .workspace {
    grid-template-columns: 1fr;
  }
}
</style>
